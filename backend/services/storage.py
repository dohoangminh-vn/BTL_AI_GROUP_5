import io
import json
import os
import uuid
from datetime import datetime

import cv2
import numpy as np
from minio import Minio

BUCKET = "license-plates"

_client = None


def get_client() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            os.getenv("MINIO_ENDPOINT", f"localhost:{os.getenv('MINIO_PORT', '9000')}"),
            access_key=os.getenv("MINIO_ROOT_USER", "admin"),
            secret_key=os.getenv("MINIO_ROOT_PASSWORD", "admin123"),
            secure=False,
        )
        if not _client.bucket_exists(BUCKET):
            _client.make_bucket(BUCKET)

        # Set bucket policy to allow public read (so browser can load images)
        policy = {
            "Version": "2012-10-17",
            "Statement": [
                {
                    "Effect": "Allow",
                    "Principal": {"AWS": ["*"]},
                    "Action": ["s3:GetObject"],
                    "Resource": [f"arn:aws:s3:::{BUCKET}/*"],
                }
            ],
        }
        _client.set_bucket_policy(BUCKET, json.dumps(policy))

    return _client


def add_watermark(image_bytes: bytes) -> bytes:
    custom_text = os.getenv("CAMERA_OVERLAY_TEXT", "7omai")
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return image_bytes

    h, w = img.shape[:2]

    # Calculate font scale and thickness dynamically based on image height
    font_scale = max(0.5, h / 800.0)
    thickness = max(1, int(h / 400))
    line_spacing = int(32 * font_scale)

    timestamp_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Margin from bottom-left corner
    margin_x = int(w * 0.03)
    margin_y = int(h * 0.04)

    # Position for the lines
    pos_line2 = (margin_x, h - margin_y)
    pos_line1 = (margin_x, h - margin_y - line_spacing)

    font = cv2.FONT_HERSHEY_SIMPLEX

    # Draw shadow first (black) then text (white)
    # Line 1 (Custom text)
    cv2.putText(img, custom_text, (pos_line1[0] + thickness, pos_line1[1] + thickness), font, font_scale, (0, 0, 0), thickness + 1, cv2.LINE_AA)
    cv2.putText(img, custom_text, pos_line1, font, font_scale, (255, 255, 255), thickness, cv2.LINE_AA)

    # Line 2 (Timestamp)
    cv2.putText(img, timestamp_str, (pos_line2[0] + thickness, pos_line2[1] + thickness), font, font_scale, (0, 0, 0), thickness + 1, cv2.LINE_AA)
    cv2.putText(img, timestamp_str, pos_line2, font, font_scale, (255, 255, 255), thickness, cv2.LINE_AA)

    _, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    return buf.tobytes()


def upload_image(image_bytes: bytes, original_filename: str) -> str:
    client = get_client()
    ext = original_filename.rsplit(".", 1)[-1] if "." in original_filename else "jpg"
    object_name = f"{datetime.now().strftime('%Y%m%d')}/{uuid.uuid4().hex}.{ext}"

    # Draw timestamp and custom text overlay on image
    try:
        image_bytes = add_watermark(image_bytes)
    except Exception:
        pass

    client.put_object(
        BUCKET,
        object_name,
        io.BytesIO(image_bytes),
        length=len(image_bytes),
        content_type=f"image/{ext}",
    )

    # Return URL accessible from the browser via Nginx proxy
    return f"/minio/{BUCKET}/{object_name}", object_name


def upload_ndarray(img: np.ndarray, object_name: str) -> str:
    """Encode a numpy image array as JPEG and upload to MinIO."""
    client = get_client()
    _, buf = cv2.imencode(".jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 90])
    img_bytes = buf.tobytes()
    client.put_object(
        BUCKET,
        object_name,
        io.BytesIO(img_bytes),
        length=len(img_bytes),
        content_type="image/jpeg",
    )
    return f"/minio/{BUCKET}/{object_name}"
