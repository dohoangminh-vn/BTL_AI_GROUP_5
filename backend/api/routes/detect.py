import asyncio
import os

from fastapi import APIRouter, File, HTTPException, UploadFile
from redis import Redis
from rq import Queue
from rq.job import Job, NoSuchJobError

from backend.core.lp_detector import detect_from_bytes
from backend.db.crud import find_owner, save_history
from backend.db.database import get_pool
from backend.services.storage import upload_image
from backend.worker import process_detection_job

router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg", "image/webp"}


def _get_redis() -> Redis:
    return Redis(host=os.getenv("REDIS_HOST", "localhost"), port=int(os.getenv("REDIS_PORT", 6379)))


def _get_queue() -> Queue:
    return Queue("detect", connection=_get_redis())


@router.post(
    "/detect",
    summary="Tải ảnh lên, nhận ngay kết quả",
    description="Tải lên ảnh chụp xe, hệ thống tự động đọc biển số và trả về thông tin chủ xe ngay lập tức.",
)
async def detect_license_plate(file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe (jpg/png)")):
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Chỉ chấp nhận ảnh jpg/png. Nhận được: {file.content_type}",
        )

    image_bytes = await file.read()
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="File ảnh rỗng")

    result = await asyncio.to_thread(detect_from_bytes, image_bytes)

    license_plate = result["license_plate"]
    confidence = round(result["confidence"], 4)

    image_url = None
    owner = None
    status = "unknown"
    history_id = None

    if license_plate:
        image_url = await asyncio.to_thread(upload_image, image_bytes, file.filename)

        pool = get_pool()
        owner = await find_owner(pool, license_plate)
        status = "known" if owner else "stranger"

        history_id = await save_history(
            pool,
            license_plate=license_plate,
            image_url=image_url,
            confidence=confidence,
            status=status,
            owner_id=owner["id"] if owner else None,
        )

    return {
        "history_id": history_id,
        "filename": file.filename,
        "license_plate": license_plate,
        "confidence": confidence,
        "bbox": result["bbox"],
        "found": license_plate is not None,
        "status": status,
        "owner": owner,
        "image_url": image_url,
    }


@router.post(
    "/detect/async",
    summary="Tải nhiều ảnh, nhận mã theo dõi, xem kết quả sau",
    description="Tải lên ảnh xe và nhận mã theo dõi ngay, không cần chờ. Dùng mã này để xem kết quả sau khi hệ thống xử lý xong.",
)
async def detect_license_plate_async(file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe (jpg/png)")):
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Chỉ chấp nhận ảnh jpg/png. Nhận được: {file.content_type}",
        )

    image_bytes = await file.read()
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="File ảnh rỗng")

    job = _get_queue().enqueue(
        process_detection_job,
        image_bytes,
        file.filename,
        job_timeout=120,
    )

    return {"job_id": job.id, "status": "queued"}


@router.get(
    "/detect/status/{job_id}",
    summary="Kiểm tra quá trình xử lý xe",
    description="Nhập mã theo dõi để xem tiến trình xử lý. Trạng thái: 'queued' (đang chờ), 'processing' (đang xử lý), 'done' (có kết quả), 'failed' (thất bại).",
)
def detect_status(job_id: str):
    try:
        job = Job.fetch(job_id, connection=_get_redis())
    except NoSuchJobError:
        raise HTTPException(status_code=404, detail="Không tìm thấy job")

    if job.is_finished:
        return {"job_id": job_id, "status": "done", "result": job.result}
    if job.is_failed:
        return {"job_id": job_id, "status": "failed", "error": str(job.exc_info)}
    return {"job_id": job_id, "status": "processing"}
