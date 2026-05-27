import asyncio
import re

import jwt
from fastapi import APIRouter, Depends, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, field_validator

from ...core.lp_formatter import clean_plate, format_plate
from ...db.crud import (
    create_owner,
    delete_owner,
    find_owner,
    get_all_history,
    get_all_owners,
    get_history,
    get_owner_by_id,
    update_owner,
)
from ...db.database import get_pool
from ...services.auth import verify_token
from ...services.vector_search import delete_owner_vector, search_similar_owners, upsert_owner_vector

router = APIRouter()

_bearer = HTTPBearer(auto_error=False)


async def require_admin(credentials: HTTPAuthorizationCredentials = Security(_bearer)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Yêu cầu đăng nhập admin")
    try:
        verify_token(credentials.credentials)
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token không hợp lệ hoặc đã hết hạn")


class OwnerCreate(BaseModel):
    full_name: str
    license_plate: str
    phone: str = ""
    address: str = ""
    vehicle_type: str = "car"

    @field_validator("license_plate")
    @classmethod
    def validate_plate(cls, v):
        clean = clean_plate(v)
        # Định dạng biển số VN sau khi chuẩn hóa: 
        # 2 chữ số tỉnh + 1 chữ cái + 0 đến 2 chữ cái/chữ số sê-ri + 4 đến 5 chữ số đăng ký
        if not re.match(r"^[0-9]{2}[A-Z][0-9A-Z]{0,2}[0-9]{4,5}$", clean):
            raise ValueError(
                "Biển số không đúng định dạng Việt Nam hợp lệ. "
                "VD hợp lệ: 30D-666.66, 60B6-8888, 29AG-777.77, 29Y3-036.58"
            )
        return clean


class OwnerUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    address: str | None = None
    vehicle_type: str | None = None


@router.get("/owners", summary="Lấy danh sách tất cả chủ xe")
async def list_owners():
    pool = get_pool()
    owners = await get_all_owners(pool)
    for owner in owners:
        owner["license_plate"] = format_plate(owner["license_plate"], owner.get("vehicle_type"))
    return {"total": len(owners), "owners": owners}


@router.get("/owners/{plate}", summary="Tra cứu chủ xe theo biển số")
async def get_owner(plate: str):
    pool = get_pool()
    normalized_plate = clean_plate(plate)
    owner = await find_owner(pool, normalized_plate)

    if not owner:
        suggestions = await asyncio.to_thread(search_similar_owners, normalized_plate)
        for sugg in suggestions:
            sugg["license_plate"] = format_plate(sugg["license_plate"], sugg.get("vehicle_type"))
        return {
            "found": False,
            "license_plate": format_plate(normalized_plate),
            "owner": None,
            "recent_history": [],
            "suggestions": suggestions,
        }

    owner["license_plate"] = format_plate(owner["license_plate"], owner.get("vehicle_type"))
    history = await get_history(pool, normalized_plate, limit=5)
    for h in history:
        h["license_plate"] = format_plate(h["license_plate"], h.get("vehicle_type"))

    return {
        "found": True,
        "license_plate": owner["license_plate"],
        "owner": owner,
        "recent_history": history,
        "suggestions": [],
    }


@router.post("/owners", summary="Thêm chủ xe mới", dependencies=[Depends(require_admin)])
async def add_owner(data: OwnerCreate):
    pool = get_pool()
    existing = await find_owner(pool, data.license_plate)
    if existing:
        raise HTTPException(status_code=409, detail=f"Biển số {format_plate(data.license_plate)} đã tồn tại trong hệ thống")

    owner_id = await create_owner(
        pool,
        full_name=data.full_name,
        license_plate=data.license_plate,
        phone=data.phone,
        address=data.address,
        vehicle_type=data.vehicle_type,
    )
    await asyncio.to_thread(
        upsert_owner_vector,
        {
            "id": owner_id,
            "full_name": data.full_name,
            "license_plate": data.license_plate,
            "phone": data.phone,
            "address": data.address,
            "vehicle_type": data.vehicle_type,
        },
    )
    return {"id": owner_id, "message": "Thêm chủ xe thành công"}


@router.put("/owners/{owner_id}", summary="Cập nhật thông tin chủ xe", dependencies=[Depends(require_admin)])
async def edit_owner(owner_id: int, data: OwnerUpdate):
    pool = get_pool()
    updated = await update_owner(pool, owner_id, data.model_dump(exclude_none=True))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ xe")
    owner = await get_owner_by_id(pool, owner_id)
    if owner:
        await asyncio.to_thread(upsert_owner_vector, owner)
    return {"message": "Cập nhật thành công"}


@router.delete("/owners/{owner_id}", summary="Xóa chủ xe", dependencies=[Depends(require_admin)])
async def remove_owner(owner_id: int):
    pool = get_pool()
    deleted = await delete_owner(pool, owner_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ xe")
    await asyncio.to_thread(delete_owner_vector, owner_id)
    return {"message": "Xóa thành công"}


@router.get("/history", summary="Xem toàn bộ lịch sử nhận diện gần đây")
async def list_history(limit: int = 50):
    if limit > 200:
        raise HTTPException(status_code=400, detail="limit tối đa là 200")
    pool = get_pool()
    rows = await get_all_history(pool, limit=limit)
    for row in rows:
        row["license_plate"] = format_plate(row["license_plate"], row.get("vehicle_type"))
    return {"total": len(rows), "history": rows}


@router.get("/history/{plate}", summary="Xem lịch sử nhận diện của một biển số")
async def get_plate_history(plate: str, limit: int = 20):
    pool = get_pool()
    normalized_plate = clean_plate(plate)
    rows = await get_history(pool, normalized_plate, limit=limit)
    for row in rows:
        row["license_plate"] = format_plate(row["license_plate"], row.get("vehicle_type"))
    return {"license_plate": format_plate(normalized_plate), "total": len(rows), "history": rows}
