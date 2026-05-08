import re

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, field_validator

from ...db.crud import (
    create_owner,
    delete_owner,
    find_owner,
    get_all_history,
    get_all_owners,
    get_history,
    update_owner,
)
from ...db.database import get_pool

router = APIRouter()


class OwnerCreate(BaseModel):
    full_name: str
    license_plate: str
    phone: str = ""
    address: str = ""
    vehicle_type: str = "car"

    @field_validator("license_plate")
    @classmethod
    def validate_plate(cls, v):
        v = v.strip().upper()
        if "-" not in v:
            raise ValueError("Biển số phải chứa dấu '-' (VD: 30A-12345)")
        if not re.match(r"^[0-9]{2}[A-Z]{1,2}-[0-9\.]{3,6}$", v):
            raise ValueError("Biển số không đúng định dạng (VD: 30A-12345 hoặc 51A-123.45)")
        return v


class OwnerUpdate(BaseModel):
    full_name: str | None = None
    phone: str | None = None
    address: str | None = None
    vehicle_type: str | None = None


@router.get("/owners", summary="Lấy danh sách tất cả chủ xe")
async def list_owners():
    pool = get_pool()
    owners = await get_all_owners(pool)
    return {"total": len(owners), "owners": owners}


@router.get("/owners/{plate}", summary="Tra cứu chủ xe theo biển số")
async def get_owner(plate: str):
    pool = get_pool()
    normalized_plate = plate.strip().upper()
    owner = await find_owner(pool, normalized_plate)

    if not owner:
        return {
            "found": False,
            "license_plate": normalized_plate,
            "owner": None,
            "recent_history": [],
        }

    history = await get_history(pool, normalized_plate, limit=5)

    return {
        "found": True,
        "license_plate": normalized_plate,
        "owner": owner,
        "recent_history": history,
    }


@router.post("/owners", summary="Thêm chủ xe mới")
async def add_owner(data: OwnerCreate):
    pool = get_pool()
    existing = await find_owner(pool, data.license_plate)
    if existing:
        raise HTTPException(status_code=409, detail=f"Biển số {data.license_plate} đã tồn tại trong hệ thống")

    owner_id = await create_owner(
        pool,
        full_name=data.full_name,
        license_plate=data.license_plate,
        phone=data.phone,
        address=data.address,
        vehicle_type=data.vehicle_type,
    )
    return {"id": owner_id, "message": "Thêm chủ xe thành công"}


@router.put("/owners/{owner_id}", summary="Cập nhật thông tin chủ xe")
async def edit_owner(owner_id: int, data: OwnerUpdate):
    pool = get_pool()
    updated = await update_owner(pool, owner_id, data.model_dump(exclude_none=True))
    if not updated:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ xe")
    return {"message": "Cập nhật thành công"}


@router.delete("/owners/{owner_id}", summary="Xóa chủ xe")
async def remove_owner(owner_id: int):
    pool = get_pool()
    deleted = await delete_owner(pool, owner_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Không tìm thấy chủ xe")
    return {"message": "Xóa thành công"}


@router.get("/history", summary="Xem toàn bộ lịch sử nhận diện gần đây")
async def list_history(limit: int = 50):
    if limit > 200:
        raise HTTPException(status_code=400, detail="limit tối đa là 200")
    pool = get_pool()
    rows = await get_all_history(pool, limit=limit)
    return {"total": len(rows), "history": rows}


@router.get("/history/{plate}", summary="Xem lịch sử nhận diện của một biển số")
async def get_plate_history(plate: str, limit: int = 20):
    pool = get_pool()
    normalized_plate = plate.strip().upper()
    rows = await get_history(pool, normalized_plate, limit=limit)
    return {"license_plate": normalized_plate, "total": len(rows), "history": rows}
