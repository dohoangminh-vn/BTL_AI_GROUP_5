from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from prometheus_fastapi_instrumentator import Instrumentator
from qdrant_client import QdrantClient
import os

from backend.api.routes import detect, owners
from backend.db.database import close_pool, init_pool


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_pool()
    # Preload AI models at startup for faster first detection
    print("Preloading YOLOv5 models...")
    from backend.core.lp_detector import _load_models
    _load_models()
    print("Models loaded successfully!")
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

# Initialize Prometheus Instrumentator
Instrumentator().instrument(app).expose(app)

# Initialize Qdrant Client (for Vector DB requirement)
# Connect to Qdrant using the environment variable from Docker, or fallback to local
QDRANT_HOST = os.getenv("QDRANT_HOST", "localhost")
try:
    qdrant = QdrantClient(host=QDRANT_HOST, port=6333)
    # This will be used later for license plate fuzzy searching/embeddings
except Exception as e:
    print(f"Warning: Could not connect to Qdrant: {e}")


@app.get("/health", tags=["System"])
def health_check():
    return {"status": "ok"}
