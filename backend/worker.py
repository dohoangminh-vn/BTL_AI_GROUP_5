import asyncio
from time import perf_counter

from .core.lp_detector import detect_from_bytes
from .db.crud import find_owner, save_history
from .db.database import close_pool, get_pool, init_pool
from .services.storage import upload_image, upload_ndarray
from .services.vector_search import search_similar_owners


def process_detection_job(image_bytes: bytes, filename: str) -> dict:
    started_at = perf_counter()
    result = detect_from_bytes(image_bytes)

    license_plate = result["license_plate"]
    confidence = round(result["confidence"], 4) if result["confidence"] is not None else None

    image_url = None
    owner = None
    suggestions = []
    status = "unknown"
    history_id = None

    if license_plate:
        image_url, base_name = upload_image(image_bytes, filename)
        base = base_name.rsplit(".", 1)[0]
        if result.get("annotated_image") is not None:
            upload_ndarray(result["annotated_image"], f"{base}_annotated.jpg")
        if result.get("crop_image") is not None:
            upload_ndarray(result["crop_image"], f"{base}_crop.jpg")

        async def _db_ops():
            await init_pool()
            try:
                pool = get_pool()
                found_owner = await find_owner(pool, license_plate)
                found_status = "known" if found_owner else "stranger"
                found_suggestions = [] if found_owner else search_similar_owners(license_plate)
                found_history_id = await save_history(
                    pool,
                    license_plate=license_plate,
                    image_url=image_url,
                    confidence=confidence,
                    status=found_status,
                    owner_id=found_owner["id"] if found_owner else None,
                )
                return found_owner, found_status, found_history_id, found_suggestions
            finally:
                await close_pool()

        owner, status, history_id, suggestions = asyncio.run(_db_ops())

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
        "suggestions": suggestions,
        "image_url": image_url,
        "all_plates": result.get("all_plates", []),
        "processing_seconds": round(perf_counter() - started_at, 4),
    }
