import io
import os
import uuid
from datetime import datetime

from minio import Minio

BUCKET = "license-plates"

_client = None


def get_client() -> Minio:
    global _client
    if _client is None:
        _client = Minio(
            f"localhost:{os.getenv('MINIO_PORT', '9000')}",
            access_key=os.getenv("MINIO_ROOT_USER", "minioadmin"),
            secret_key=os.getenv("MINIO_ROOT_PASSWORD", "minioadmin123"),
            secure=False,
        )
        if not _client.bucket_exists(BUCKET):
            _client.make_bucket(BUCKET)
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

    port = os.getenv("MINIO_PORT", "9000")
    return f"http://localhost:{port}/{BUCKET}/{object_name}"
