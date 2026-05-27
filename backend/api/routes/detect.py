import asyncio
import os
from time import perf_counter

from fastapi import APIRouter, BackgroundTasks, File, HTTPException, UploadFile
from redis import Redis
from rq import Queue
from rq.job import Job, NoSuchJobError

from ...core.lp_detector import detect_from_bytes
from ...db.crud import find_owner, save_history
from ...db.database import get_pool
from ...services.metrics import record_detection, set_queue_depth
from ...services.storage import upload_image, upload_ndarray
from ...services.vector_search import search_similar_owners
from ...worker import process_detection_job

from ...core.lp_formatter import clean_plate, format_plate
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
async def detect_license_plate(
    file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe"),
    check_duplicate: int = 0,
    background_tasks: BackgroundTasks = None,
):
    image_bytes = await file.read()
    _validate_upload(file, image_bytes)

    started_at = perf_counter()
    try:
        result = await asyncio.to_thread(detect_from_bytes, image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    raw_lp = result["license_plate"]
    clean_lp = clean_plate(raw_lp) if raw_lp else None
    confidence = round(result["confidence"], 4) if result["confidence"] is not None else None

    image_url = None
    owner = None
    suggestions = []
    status = "unknown"
    history_id = None

    is_duplicate = False
    if clean_lp and check_duplicate > 0:
        pool = get_pool()
        async with pool.acquire() as conn:
            last_time = await conn.fetchval(
                "SELECT detected_at FROM history WHERE license_plate = $1 ORDER BY detected_at DESC LIMIT 1",
                clean_lp,
            )
        if last_time:
            from datetime import datetime
            if last_time.tzinfo is not None:
                elapsed = (datetime.now(last_time.tzinfo) - last_time).total_seconds()
            else:
                elapsed = (datetime.now() - last_time).total_seconds()
            if elapsed < check_duplicate:
                is_duplicate = True

    inferred_vtype = None
    bbox = result.get("bbox")
    if bbox and len(bbox) == 4:
        bx, by, bw, bh = bbox
        if bh > 0 and (bw / bh) > 2.0:
            inferred_vtype = "car"
        else:
            inferred_vtype = "motorbike"

    if clean_lp:
        pool = get_pool()
        owner = await find_owner(pool, clean_lp)
        status = "known" if owner else "stranger"
        vtype_to_save = owner["vehicle_type"] if owner else inferred_vtype

        if not is_duplicate:
            image_url, base_name = await asyncio.to_thread(upload_image, image_bytes, file.filename or "upload.jpg")
            base = base_name.rsplit(".", 1)[0]

            if background_tasks is not None:
                if result.get("annotated_image") is not None:
                    background_tasks.add_task(upload_ndarray, result["annotated_image"], f"{base}_annotated.jpg")
                if result.get("crop_image") is not None:
                    background_tasks.add_task(upload_ndarray, result["crop_image"], f"{base}_crop.jpg")

            if not owner:
                suggestions = await asyncio.to_thread(search_similar_owners, clean_lp)

            history_id = await save_history(
                pool,
                license_plate=clean_lp,
                image_url=image_url,
                confidence=confidence,
                status=status,
                owner_id=owner["id"] if owner else None,
                vehicle_type=vtype_to_save,
            )
        else:
            if not owner:
                suggestions = await asyncio.to_thread(search_similar_owners, clean_lp)
            
            # Fetch last history_id and image_url to return to client
            async with pool.acquire() as conn:
                last_row = await conn.fetchrow(
                    "SELECT id, image_path FROM history WHERE license_plate = $1 ORDER BY detected_at DESC LIMIT 1",
                    clean_lp
                )
                if last_row:
                    history_id = last_row["id"]
                    image_url = last_row["image_path"]

    record_detection(
        mode="sync",
        found=clean_lp is not None,
        status=status,
        confidence=confidence,
        latency_seconds=perf_counter() - started_at,
    )

    # Định dạng lại biển số của suggestions và owner trước khi trả về
    for sugg in suggestions:
        sugg["license_plate"] = format_plate(sugg["license_plate"], sugg.get("vehicle_type"))
    if owner:
        owner["license_plate"] = format_plate(owner["license_plate"], owner.get("vehicle_type"))

    return {
        "history_id": history_id,
        "filename": file.filename,
        "license_plate": format_plate(raw_lp, owner.get("vehicle_type") if owner else inferred_vtype) if raw_lp else None,
        "confidence": confidence,
        "bbox": result["bbox"],
        "image_size": result["image_size"],
        "found": clean_lp is not None,
        "status": status,
        "owner": owner,
        "suggestions": suggestions,
        "image_url": image_url,
        "all_plates": [
            {
                **p,
                "license_plate": format_plate(
                    p["license_plate"],
                    "car" if (p.get("bbox") and len(p["bbox"]) == 4 and p["bbox"][3] > 0 and (p["bbox"][2] / p["bbox"][3]) > 2.0) else None
                )
            }
            for p in result.get("all_plates", [])
        ],
    }


@router.post(
    "/detect/async",
    summary="Tải ảnh, nhận mã theo dõi, xem kết quả sau",
    description="Tải lên ảnh xe và nhận mã theo dõi ngay, không cần chờ xử lý đồng bộ.",
)
async def detect_license_plate_async(file: UploadFile = File(..., description="Ảnh chụp mặt trước hoặc sau xe")):
    image_bytes = await file.read()
    _validate_upload(file, image_bytes)

    queue = _get_queue()
    job = queue.enqueue(
        process_detection_job,
        image_bytes,
        file.filename or "upload.jpg",
        job_timeout=120,
    )
    set_queue_depth(queue.count)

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
        set_queue_depth(_get_queue().count)
        if not job.meta.get("metrics_recorded"):
            result = job.result or {}
            record_detection(
                mode="async_worker",
                found=bool(result.get("found")),
                status=result.get("status", "unknown"),
                confidence=float(result.get("confidence") or 0.0),
                latency_seconds=float(result.get("processing_seconds") or 0.0),
            )
            job.meta["metrics_recorded"] = True
            job.save_meta()
        return {"job_id": job_id, "status": "done", "result": job.result}
    if job.is_failed:
        set_queue_depth(_get_queue().count)
        return {"job_id": job_id, "status": "failed", "error": str(job.exc_info)}
    if job.is_queued:
        set_queue_depth(_get_queue().count)
        return {"job_id": job_id, "status": "queued"}
    set_queue_depth(_get_queue().count)
    return {"job_id": job_id, "status": "processing"}
