import asyncpg


async def get_history(pool: asyncpg.Pool, license_plate: str, limit: int = 10) -> list[dict]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """SELECT id, license_plate, image_path, confidence, status, detected_at
               FROM history
               WHERE license_plate = $1
               ORDER BY detected_at DESC
               LIMIT $2""",
            license_plate,
            limit,
        )
        return [dict(r) for r in rows]


async def get_all_history(pool: asyncpg.Pool, limit: int = 50) -> list[dict]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """SELECT id, license_plate, image_path, confidence, status, detected_at
               FROM history
               ORDER BY detected_at DESC
               LIMIT $1""",
            limit,
        )
        return [dict(r) for r in rows]


async def find_owner(pool: asyncpg.Pool, license_plate: str) -> dict | None:
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, full_name, license_plate, phone, address, vehicle_type FROM owners WHERE license_plate = $1",
            license_plate,
        )
        return dict(row) if row else None


async def get_all_owners(pool: asyncpg.Pool) -> list[dict]:
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            "SELECT id, full_name, license_plate, phone, address, vehicle_type, created_at FROM owners ORDER BY id DESC"
        )
        return [dict(r) for r in rows]


async def get_owner_by_id(pool: asyncpg.Pool, owner_id: int) -> dict | None:
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            "SELECT id, full_name, license_plate, phone, address, vehicle_type FROM owners WHERE id = $1",
            owner_id,
        )
        return dict(row) if row else None


async def create_owner(
    pool: asyncpg.Pool,
    full_name: str,
    license_plate: str,
    phone: str = "",
    address: str = "",
    vehicle_type: str = "car",
) -> int:
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """INSERT INTO owners (full_name, license_plate, phone, address, vehicle_type)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id""",
            full_name,
            license_plate,
            phone,
            address,
            vehicle_type,
        )
        return row["id"]


async def update_owner(pool: asyncpg.Pool, owner_id: int, data: dict) -> bool:
    if not data:
        return True
    set_parts = []
    values = []
    for i, (key, val) in enumerate(data.items(), start=1):
        set_parts.append(f"{key} = ${i}")
        values.append(val)
    values.append(owner_id)
    query = f"UPDATE owners SET {', '.join(set_parts)}, updated_at = CURRENT_TIMESTAMP WHERE id = ${len(values)}"
    async with pool.acquire() as conn:
        result = await conn.execute(query, *values)
        return result != "UPDATE 0"


async def delete_owner(pool: asyncpg.Pool, owner_id: int) -> bool:
    async with pool.acquire() as conn:
        result = await conn.execute("DELETE FROM owners WHERE id = $1", owner_id)
        return result != "DELETE 0"


async def save_history(
    pool: asyncpg.Pool,
    license_plate: str,
    image_url: str,
    confidence: float,
    status: str,
    owner_id: int | None = None,
) -> int:
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """INSERT INTO history (license_plate, owner_id, image_path, confidence, status)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id""",
            license_plate,
            owner_id,
            image_url,
            confidence,
            status,
        )
        return row["id"]
