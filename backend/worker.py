import asyncio

from .core.lp_detector import detect_from_bytes
from .db.crud import find_owner, save_history
from .db.database import close_pool, get_pool, init_pool
from .services.storage import upload_image


def process_detection_job(image_bytes: bytes, filename: str) -> dict:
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
            try:
                pool = get_pool()
                found_owner = await find_owner(pool, license_plate)
                found_status = "known" if found_owner else "stranger"
                found_history_id = await save_history(
                    pool,
                    license_plate=license_plate,
                    image_url=image_url,
                    confidence=confidence,
                    status=found_status,
                    owner_id=found_owner["id"] if found_owner else None,
                )
                return found_owner, found_status, found_history_id
            finally:
                await close_pool()

        owner, status, history_id = asyncio.run(_db_ops())

    return {
        "history_id": history_id,
        "filename": filename,
        "license_plate": license_plate,
        "confidence": confidence,
        "bbox": result["bbox"],
        "image_size": result["image_size"],
        "found": license_plate is not None,
        "status": status,
        "owner": dict(owner) if owner else None,
        "image_url": image_url,
    }
