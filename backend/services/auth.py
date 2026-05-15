import os
import time

import jwt

_SECRET = os.getenv("ADMIN_SECRET_KEY", "vn-plateai-secret-key")
_ALGORITHM = "HS256"
_EXPIRE_SECONDS = 8 * 3600


def create_token(username: str) -> str:
    payload = {"sub": username, "exp": int(time.time()) + _EXPIRE_SECONDS}
    return jwt.encode(payload, _SECRET, algorithm=_ALGORITHM)


def verify_token(token: str) -> str:
    """Return username if token is valid, raise jwt.InvalidTokenError otherwise."""
    payload = jwt.decode(token, _SECRET, algorithms=[_ALGORITHM])
    return payload["sub"]
