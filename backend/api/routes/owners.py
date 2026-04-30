from fastapi import APIRouter, HTTPException

from backend.db.crud import find_owner, get_all_history, get_history
from backend.db.database import get_pool

router = APIRouter()


@router.get("/owners/{plate}", summary="Tra cứu chủ xe theo biển số")
async def get_owner(plate: str):
    pool = get_pool()
    owner = await find_owner(pool, plate)

    if not owner:
        return {
            "found": False,
            "license_plate": plate,
            "owner": None,
            "recent_history": [],
        }

    history = await get_history(pool, plate, limit=5)

    return {
        "found": True,
        "license_plate": plate,
        "owner": owner,
        "recent_history": history,
    }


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
    rows = await get_history(pool, plate, limit=limit)
    return {"license_plate": plate, "total": len(rows), "history": rows}
