from contextlib import asynccontextmanager
import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator

from .api.routes import auth, detect, owners, stream, websocket
from .api.routes.websocket import start_broadcaster, stop_broadcaster
from .db.crud import get_all_owners
from .db.database import close_pool, init_pool
from .services.vector_search import sync_owner_vectors


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    try:
        from .db.database import get_pool

        owner_rows = await get_all_owners(get_pool())
        await asyncio.to_thread(sync_owner_vectors, owner_rows)
    except Exception as exc:
        print(f"Warning: Could not sync Qdrant owner vectors: {exc}")
    start_broadcaster()
    yield
    stop_broadcaster()
    await close_pool()


app = FastAPI(
    title="License Plate Recognition API",
    version="1.0.0",
    description="Nhận diện biển số xe và tra cứu thông tin chủ xe",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api", tags=["Xác thực"])
app.include_router(detect.router, prefix="/api", tags=["Nhận diện"])
app.include_router(owners.router, prefix="/api", tags=["Tra cứu chủ xe"])
app.include_router(stream.router, prefix="/api", tags=["Stream thời gian thực"])
app.include_router(websocket.router, prefix="/api", tags=["WebSocket"])

Instrumentator().instrument(app).expose(app)


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok"}
