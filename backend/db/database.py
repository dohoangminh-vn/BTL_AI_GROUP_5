import asyncio
import os
import asyncpg

_pool = None
_pool_pid = None
_pool_loop = None


async def init_pool():
    global _pool, _pool_pid, _pool_loop
    current_pid = os.getpid()
    try:
        current_loop = asyncio.get_running_loop()
    except RuntimeError:
        current_loop = None

    if _pool is not None and _pool_pid == current_pid and _pool_loop == current_loop:
        return
    _pool = await asyncpg.create_pool(
        host=os.getenv("POSTGRES_HOST", "localhost"),
        port=int(os.getenv("POSTGRES_PORT", 5432)),
        user=os.getenv("POSTGRES_USER", "admin"),
        password=os.getenv("POSTGRES_PASSWORD", "admin123"),
        database=os.getenv("POSTGRES_DB", "btl_db"),
        min_size=2,
        max_size=10,
    )
    _pool_pid = current_pid
    _pool_loop = current_loop


async def close_pool():
    global _pool
    if _pool:
        await _pool.close()


def get_pool() -> asyncpg.Pool:
    return _pool
