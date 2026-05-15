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


def upload_image(image_bytes: bytes, original_filename: str) -> str:
    client = get_client()
    ext = original_filename.rsplit(".", 1)[-1] if "." in original_filename else "jpg"
    object_name = f"{datetime.now().strftime('%Y%m%d')}/{uuid.uuid4().hex}.{ext}"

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
