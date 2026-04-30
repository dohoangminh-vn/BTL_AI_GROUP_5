import asyncio

from backend.core.lp_detector import detect_from_bytes
from backend.db.crud import find_owner, save_history
from backend.db.database import get_pool, init_pool
from backend.services.storage import upload_image


def process_detection_job(image_bytes: bytes, filename: str) -> dict:
    """Hàm này được RQ worker chạy nền."""
    result = detect_from_bytes(image_bytes)

    license_plate = result["license_plate"]
    confidence = round(result["confidence"], 4)

    image_url = None
    owner = None
    status = "unknown"
    history_id = None

    if license_plate:
        image_url = upload_image(image_bytes, filename)

        async def _db_ops():
            await init_pool()
            pool = get_pool()
            _owner = await find_owner(pool, license_plate)
            _status = "known" if _owner else "stranger"
            _history_id = await save_history(
                pool,
                license_plate=license_plate,
                image_url=image_url,
                confidence=confidence,
                status=_status,
                owner_id=_owner["id"] if _owner else None,
            )
            return _owner, _status, _history_id

        owner, status, history_id = asyncio.run(_db_ops())

    return {
        "history_id": history_id,
        "filename": filename,
        "license_plate": license_plate,
        "confidence": confidence,
        "bbox": result["bbox"],
        "found": license_plate is not None,
        "status": status,
        "owner": dict(owner) if owner else None,
        "image_url": image_url,
    }
