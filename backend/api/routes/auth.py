import os

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ...services.auth import create_token

router = APIRouter()


class LoginRequest(BaseModel):
    username: str
    password: str


@router.post("/auth/login", summary="Đăng nhập admin")
def login(data: LoginRequest):
    admin_user = os.getenv("ADMIN_USERNAME", "admin")
    admin_pass = os.getenv("ADMIN_PASSWORD", "admin123")
    if data.username != admin_user or data.password != admin_pass:
        raise HTTPException(status_code=401, detail="Sai tên đăng nhập hoặc mật khẩu")
    return {"token": create_token(data.username), "username": data.username}
