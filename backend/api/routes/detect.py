import asyncio
import os

from fastapi import APIRouter, File, HTTPException, UploadFile
from redis import Redis
from rq import Queue
from rq.job import Job, NoSuchJobError

from ...core.lp_detector import detect_from_bytes
from ...db.crud import find_owner, save_history
from ...db.database import get_pool
from ...services.storage import upload_image
from ...worker import process_detection_job

router = APIRouter()

ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/jpg", "image/webp"}


def _get_redis() -> Redis:
    return Redis(host=os.getenv("REDIS_HOST", "localhost"), port=int(os.getenv("REDIS_PORT", 6379)))


def _get_queue() -> Queue:
    return Queue("detect", connection=_get_redis())


def _validate_upload(file: UploadFile, image_bytes: bytes):
    if file.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Chỉ chấp nhận ảnh jpg/png/webp. Nhận được: {file.content_type}",
        )
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="File ảnh rỗng")


@router.post(
    "/detect",
    summary="Tải ảnh lên, nhận ngay kết quả",
    description="Tải lên ảnh chụp xe, hệ thống tự động đọc biển số và trả về thông tin chủ xe ngay lập tức.",
)
async def detect_license_plate(file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe")):
    image_bytes = await file.read()
    _validate_upload(file, image_bytes)

    try:
        result = await asyncio.to_thread(detect_from_bytes, image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    license_plate = result["license_plate"]
    confidence = round(result["confidence"], 4)

    image_url = None
    owner = None
    status = "unknown"
    history_id = None

    if license_plate:
        image_url = await asyncio.to_thread(upload_image, image_bytes, file.filename or "upload.jpg")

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
        "image_size": result["image_size"],
        "found": license_plate is not None,
        "status": status,
        "owner": owner,
        "image_url": image_url,
    }


@router.post(
    "/detect/async",
    summary="Tải ảnh, nhận mã theo dõi, xem kết quả sau",
    description="Tải lên ảnh xe và nhận mã theo dõi ngay, không cần chờ xử lý đồng bộ.",
)
async def detect_license_plate_async(file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe")):
    image_bytes = await file.read()
    _validate_upload(file, image_bytes)

    job = _get_queue().enqueue(
        process_detection_job,
        image_bytes,
        file.filename or "upload.jpg",
        job_timeout=120,
    )

    return {"job_id": job.id, "status": "queued"}


@router.get(
    "/detect/status/{job_id}",
    summary="Kiểm tra quá trình xử lý xe",
    description="Nhập mã theo dõi để xem tiến trình xử lý.",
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
    if job.is_queued:
        return {"job_id": job_id, "status": "queued"}
    return {"job_id": job_id, "status": "processing"}
