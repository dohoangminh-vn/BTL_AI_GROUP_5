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
            "SELECT id, full_name, phone, address, vehicle_type FROM owners WHERE license_plate = $1",
            license_plate,
        )
        return dict(row) if row else None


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
