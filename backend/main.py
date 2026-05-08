from contextlib import asynccontextmanager
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator
from qdrant_client import QdrantClient

from .api.routes import detect, owners
from .db.database import close_pool, init_pool


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    yield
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

app.include_router(detect.router, prefix="/api", tags=["Nhận diện"])
app.include_router(owners.router, prefix="/api", tags=["Tra cứu chủ xe"])

Instrumentator().instrument(app).expose(app)

QDRANT_HOST = os.getenv("QDRANT_HOST", "localhost")
try:
    qdrant = QdrantClient(host=QDRANT_HOST, port=6333)
except Exception as e:
    print(f"Warning: Could not connect to Qdrant: {e}")


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok"}
