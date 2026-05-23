import asyncio
import json
import os
from time import perf_counter

import cv2
import numpy as np
from redis import Redis

from .core.lp_detector import detect_from_bytes
from .db.crud import find_owner, save_history
from .db.database import close_pool, get_pool, init_pool
from .services.storage import upload_image, upload_ndarray
from .services.vector_search import search_similar_owners


_worker_loop = None

def run_async(coro):
    global _worker_loop
    if _worker_loop is None or _worker_loop.is_closed():
        _worker_loop = asyncio.new_event_loop()
    return _worker_loop.run_until_complete(coro)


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

        owner, status, history_id, suggestions = run_async(_db_ops())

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


def process_stream_detection_job(
    frame_bytes: bytes,
    crop_bytes: bytes,
    plate_text: str,
    confidence: float,
    bbox: list,
) -> dict:
    """Process a stream detection: OCR on crop, save to DB, publish via Redis Pub/Sub."""
    import sys

    sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
    from function.helper import read_plate
    from function.utils_rotate import deskew

    started_at = perf_counter()

    # OCR the crop if plate_text is not provided
    license_plate = plate_text if plate_text else None
    if not license_plate:
        arr = np.frombuffer(crop_bytes, np.uint8)
        crop_img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if crop_img is not None:
            from .core import lp_detector

            lp_detector._load_models()
            lp = read_plate(lp_detector._ocr_model, crop_img)
            if lp == "unknown":
                for cc in range(2):
                    for ct in range(2):
                        lp = read_plate(lp_detector._ocr_model, deskew(crop_img, cc, ct))
                        if lp != "unknown":
                            break
                    if lp != "unknown":
                        break
            license_plate = lp if lp != "unknown" else None

    status = "unknown"
    owner = None
    image_url = None
    history_id = None

    if license_plate:
        image_url, _ = upload_image(frame_bytes, "stream_capture.jpg")

        async def _db():
            await init_pool()
            pool = get_pool()
            found_owner = await find_owner(pool, license_plate)
            found_status = "known" if found_owner else "stranger"
            hid = await save_history(
                pool,
                license_plate=license_plate,
                image_url=image_url,
                confidence=confidence,
                status=found_status,
                owner_id=found_owner["id"] if found_owner else None,
            )
            return found_owner, found_status, hid

        owner, status, history_id = run_async(_db())

    result = {
        "type": "stream_detection",
        "history_id": history_id,
        "license_plate": license_plate,
        "confidence": confidence,
        "bbox": bbox,
        "found": license_plate is not None,
        "status": status,
        "owner": dict(owner) if owner else None,
        "image_url": image_url,
        "processing_seconds": round(perf_counter() - started_at, 4),
    }

    # Publish to Redis for WebSocket broadcast
    try:
        r = Redis(
            host=os.getenv("REDIS_HOST", "localhost"),
            port=int(os.getenv("REDIS_PORT", 6379)),
        )
        r.publish("detection_results", json.dumps(result, default=str))
    except Exception:
        pass

    return result


# ── Preload AI models and database connection pool on worker startup ──
try:
    print("[Worker] Preloading AI models...")
    from .core import lp_detector
    lp_detector._load_models()
    print("[Worker] AI models preloaded successfully.")
except Exception as exc:
    print(f"[Worker] Warning: Failed to preload AI models on startup: {exc}")


