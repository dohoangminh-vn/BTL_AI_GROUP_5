"""
Stream API – Real-time frame processing & ESP32-Cam backend pull.

Two modes:
1. Webcam (Frontend push): POST /api/stream/frame receives JPEG frames from browser.
2. IP Camera (Backend pull): POST /api/stream/start-ipcam starts OpenCV background task
   that reads MJPEG stream from ESP32-Cam and processes frames automatically.
"""

import asyncio
import base64
import json
import logging
import os
import threading
import time

import cv2
import numpy as np
from fastapi import APIRouter, HTTPException, UploadFile, File
from pydantic import BaseModel
from redis import Redis
from rq import Queue

from ...core.frame_tracker import FrameTracker
from ...core.lp_detector import detect_only
from ...worker import process_stream_detection_job

logger = logging.getLogger("stream")

router = APIRouter()

# ── Singleton instances ────────────────────────────────────────────────
_tracker = FrameTracker(
    confidence_threshold=float(os.getenv("STREAM_CONFIDENCE_THRESHOLD", "0.80")),
    min_consecutive_frames=int(os.getenv("STREAM_MIN_FRAMES", "3")),
    exit_seconds=float(os.getenv("STREAM_EXIT_SECONDS", "2.0")),
)

_ipcam_thread: threading.Thread | None = None
_ipcam_stop_event = threading.Event()
_ipcam_latest_frame: bytes | None = None
_ipcam_lock = threading.Lock()
_ipcam_url: str | None = None


def _get_redis() -> Redis:
    return Redis(
        host=os.getenv("REDIS_HOST", "localhost"),
        port=int(os.getenv("REDIS_PORT", 6379)),
    )


def _get_queue() -> Queue:
    return Queue("detect", connection=_get_redis())


# ── Pydantic models ───────────────────────────────────────────────────
class StreamConfigUpdate(BaseModel):
    confidence_threshold: float | None = None
    min_consecutive_frames: int | None = None
    exit_seconds: float | None = None


class IpCamStart(BaseModel):
    url: str  # e.g. http://192.168.1.100/stream


# ── Frame endpoint (Webcam – FE pushes frames) ────────────────────────
@router.post(
    "/stream/frame",
    summary="Nhận frame từ webcam (Frontend push)",
    description="Frontend gửi frame JPEG, backend detect nhanh (không OCR) và kiểm tra trigger.",
)
async def process_frame(file: UploadFile = File(...)):
    image_bytes = await file.read()
    if len(image_bytes) == 0:
        raise HTTPException(status_code=400, detail="Frame rỗng")

    result = await asyncio.to_thread(_process_single_frame, image_bytes)
    return result


def _process_single_frame(image_bytes: bytes) -> dict:
    """Process a single frame: detect (NO OCR) → track → maybe trigger.

    OCR is deferred to the background worker to keep this path fast (~100ms).
    We use a simple bbox-region hash as the tracking key instead of plate text.
    """
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return {"detections": [], "triggered": False}

    plates = detect_only(img)

    best = None
    for p in plates:
        if best is None or p["confidence"] > best["confidence"]:
            best = p

    if not best:
        # No plate detected → update tracker with None
        _tracker.update(None, 0.0)
        return {"detections": [], "triggered": False}

    # Use bbox-based tracking (no OCR needed here)
    triggered = _tracker.update(best["bbox"], best["confidence"])

    if triggered:
        # Enqueue background job: worker will do OCR + MinIO + DB
        try:
            _get_queue().enqueue(
                process_stream_detection_job,
                image_bytes,
                best["crop_bytes"],
                "",  # plate_text empty — worker will OCR
                best["confidence"],
                best["bbox"],
                job_timeout=120,
            )
        except Exception as exc:
            logger.error("Failed to enqueue detection job: %s", exc)

    # Build response (exclude raw crop bytes)
    detection_info = {
        "bbox": best["bbox"],
        "confidence": round(best["confidence"], 4),
        "plate_text": None,  # not available yet, will come via WebSocket
        "image_size": best["image_size"],
    }

    return {
        "detections": [detection_info],
        "triggered": triggered,
        "plate_text": None,
    }


# ── IP Camera background task (Backend pulls MJPEG) ───────────────────
def _ipcam_worker(url: str, stop_event: threading.Event):
    """Background thread that reads MJPEG stream from IP camera."""
    global _ipcam_latest_frame, _ipcam_url

    logger.info("IP Camera worker started: %s", url)
    cap = cv2.VideoCapture(url)

    if not cap.isOpened():
        logger.error("Cannot open IP Camera stream: %s", url)
        return

    fps_target = float(os.getenv("STREAM_FPS", "5"))
    frame_interval = 1.0 / fps_target

    # Determine skip count based on video frame rate to match real-time speed
    fps_video = cap.get(cv2.CAP_PROP_FPS)
    skip_count = max(1, int(round(fps_video / fps_target))) if (fps_video and fps_video > 0) else 1

    no_client_since = None

    try:
        while not stop_event.is_set():
            t0 = time.time()

            # Auto-stop local video files if no clients are listening to save resources
            from .websocket import _clients
            is_local_video = url.endswith((".mp4", ".avi", ".mkv", ".mov")) or "/app/video/" in url
            if is_local_video and len(_clients) == 0:
                if no_client_since is None:
                    no_client_since = time.time()
                elif time.time() - no_client_since > 15:
                    logger.info("No active WebSocket clients connected. Automatically stopping local video stream to save resources.")
                    break
            else:
                no_client_since = None
            
            # Grab and skip frames to maintain real-time speed
            for _ in range(skip_count - 1):
                if not cap.grab():
                    break

            ret, frame = cap.read()
            if not ret:
                logger.warning("IP Camera read failed or video finished, retrying in 1s...")
                time.sleep(1)
                cap.release()
                cap = cv2.VideoCapture(url)
                fps_video = cap.get(cv2.CAP_PROP_FPS)
                skip_count = max(1, int(round(fps_video / fps_target))) if (fps_video and fps_video > 0) else 1
                continue

            # Process frame
            # Encode raw frame as JPEG for processing
            _, buf = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            frame_bytes = buf.tobytes()
            result = _process_single_frame(frame_bytes)

            # Draw bounding boxes on frame for frontend preview if detections exist
            preview_frame = frame.copy()
            for d in result.get("detections", []):
                if d.get("bbox"):
                    x, y, w, h = d["bbox"]
                    img_w, img_h = d["image_size"]
                    orig_h, orig_w = frame.shape[:2]
                    scale_x = orig_w / img_w
                    scale_y = orig_h / img_h
                    bx, by, bw, bh = int(x * scale_x), int(y * scale_y), int(w * scale_x), int(h * scale_y)
                    
                    triggered = result.get("triggered", False)
                    color = (11, 158, 245) if triggered else (212, 182, 0) # Orange (#f59e0b) or Cyan (#06b6d4) in BGR
                    cv2.rectangle(preview_frame, (bx, by), (bx + bw, by + bh), color, 3)
                    
                    # Draw text background
                    label = f"LPR {d['confidence']*100:.0f}%"
                    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
                    cv2.rectangle(preview_frame, (bx, by - th - 10), (bx + tw + 10, by), color, -1)
                    cv2.putText(preview_frame, label, (bx + 5, by - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 2)

            # Encode annotated frame as JPEG for preview
            _, preview_buf = cv2.imencode(".jpg", preview_frame, [cv2.IMWRITE_JPEG_QUALITY, 80])
            preview_bytes = preview_buf.tobytes()

            # Store latest frame for frontend preview
            with _ipcam_lock:
                _ipcam_latest_frame = preview_bytes

            # If triggered, the job is already enqueued in _process_single_frame
            if result.get("triggered"):
                logger.info(
                    "IP Camera triggered: plate=%s conf=%.2f",
                    result.get("plate_text"),
                    result["detections"][0]["confidence"] if result["detections"] else 0,
                )

            elapsed = time.time() - t0
            sleep_time = max(0, frame_interval - elapsed)
            if sleep_time > 0:
                stop_event.wait(sleep_time)  # interruptible sleep
    finally:
        cap.release()
        logger.info("IP Camera worker stopped")
        _ipcam_url = None
        with _ipcam_lock:
            _ipcam_latest_frame = None


@router.post(
    "/stream/start-ipcam",
    summary="Bắt đầu kéo stream từ IP Camera (ESP32-Cam)",
    description="Backend sẽ mở luồng MJPEG từ URL và xử lý tự động.",
)
async def start_ipcam(data: IpCamStart):
    global _ipcam_thread, _ipcam_url

    if _ipcam_thread and _ipcam_thread.is_alive():
        raise HTTPException(status_code=409, detail="IP Camera stream đang chạy. Dừng trước khi bắt đầu mới.")

    _ipcam_stop_event.clear()
    _ipcam_url = data.url
    _ipcam_thread = threading.Thread(
        target=_ipcam_worker,
        args=(data.url, _ipcam_stop_event),
        daemon=True,
        name="ipcam-worker",
    )
    _ipcam_thread.start()

    return {"status": "started", "url": data.url}


@router.post(
    "/stream/stop-ipcam",
    summary="Dừng stream IP Camera",
)
async def stop_ipcam():
    global _ipcam_thread, _ipcam_latest_frame, _ipcam_url

    if not _ipcam_thread or not _ipcam_thread.is_alive():
        return {"status": "not_running"}

    _ipcam_stop_event.set()
    _ipcam_thread.join(timeout=5)
    _ipcam_thread = None
    _ipcam_url = None

    with _ipcam_lock:
        _ipcam_latest_frame = None

    return {"status": "stopped"}


@router.get(
    "/stream/ipcam-status",
    summary="Trạng thái IP Camera stream",
)
async def ipcam_status():
    running = _ipcam_thread is not None and _ipcam_thread.is_alive()
    return {
        "running": running,
        "url": _ipcam_url if running else None,
    }


@router.get(
    "/stream/ipcam-frame",
    summary="Lấy frame mới nhất từ IP Camera (base64 JPEG)",
)
async def ipcam_latest_frame():
    with _ipcam_lock:
        frame = _ipcam_latest_frame

    if frame is None:
        raise HTTPException(status_code=404, detail="Không có frame. IP Camera chưa bắt đầu.")

    b64 = base64.b64encode(frame).decode("ascii")
    return {"frame": b64}


# ── Stream config ─────────────────────────────────────────────────────
@router.get(
    "/stream/config",
    summary="Lấy cấu hình stream",
)
async def get_stream_config():
    config = _tracker.get_config()
    config["fps"] = float(os.getenv("STREAM_FPS", "5"))
    config["ipcam_running"] = _ipcam_thread is not None and _ipcam_thread.is_alive()
    config["ipcam_url"] = _ipcam_url
    return config


@router.put(
    "/stream/config",
    summary="Cập nhật cấu hình stream runtime",
)
async def update_stream_config(data: StreamConfigUpdate):
    _tracker.update_config(
        confidence_threshold=data.confidence_threshold,
        min_consecutive_frames=data.min_consecutive_frames,
        exit_seconds=data.exit_seconds,
    )
    return _tracker.get_config()


@router.post(
    "/stream/reset-tracker",
    summary="Reset tracker state",
)
async def reset_tracker():
    _tracker.reset()
    return {"status": "reset"}
