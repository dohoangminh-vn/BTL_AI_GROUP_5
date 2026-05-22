"""
WebSocket endpoint – Broadcast kết quả detection real-time tới tất cả frontend clients.

Sử dụng Redis Pub/Sub channel "detection_results" để nhận kết quả từ RQ worker
và push tới các WebSocket connections.
"""

import asyncio
import json
import logging
import os
from typing import Set

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from redis.asyncio import Redis as AsyncRedis

logger = logging.getLogger("websocket")

router = APIRouter()

# ── Connected clients ─────────────────────────────────────────────────
_clients: Set[WebSocket] = set()
_broadcast_task: asyncio.Task | None = None


async def _get_async_redis() -> AsyncRedis:
    return AsyncRedis(
        host=os.getenv("REDIS_HOST", "localhost"),
        port=int(os.getenv("REDIS_PORT", 6379)),
        decode_responses=True,
    )


async def broadcast_message(message: dict):
    """Send a message to all connected WebSocket clients."""
    if not _clients:
        return

    data = json.dumps(message, ensure_ascii=False, default=str)
    disconnected = set()

    for ws in _clients.copy():
        try:
            await ws.send_text(data)
        except Exception:
            disconnected.add(ws)

    for ws in disconnected:
        _clients.discard(ws)


async def _redis_subscriber():
    """Background task: subscribe to Redis Pub/Sub and broadcast to WebSocket clients."""
    while True:
        try:
            redis = await _get_async_redis()
            pubsub = redis.pubsub()
            await pubsub.subscribe("detection_results")
            logger.info("WebSocket broadcaster subscribed to Redis channel 'detection_results'")

            async for message in pubsub.listen():
                if message["type"] == "message":
                    try:
                        data = json.loads(message["data"])
                        await broadcast_message(data)
                    except json.JSONDecodeError:
                        logger.warning("Invalid JSON from Redis channel")

        except asyncio.CancelledError:
            logger.info("WebSocket broadcaster cancelled")
            break
        except Exception as exc:
            logger.error("Redis subscriber error: %s. Reconnecting in 2s...", exc)
            await asyncio.sleep(2)


def start_broadcaster():
    """Start the Redis subscriber background task. Called during app startup."""
    global _broadcast_task
    if _broadcast_task is None or _broadcast_task.done():
        _broadcast_task = asyncio.create_task(_redis_subscriber())
        logger.info("WebSocket broadcaster started")


def stop_broadcaster():
    """Stop the Redis subscriber background task. Called during app shutdown."""
    global _broadcast_task
    if _broadcast_task and not _broadcast_task.done():
        _broadcast_task.cancel()
        _broadcast_task = None
        logger.info("WebSocket broadcaster stopped")


# ── WebSocket endpoint ────────────────────────────────────────────────
@router.websocket("/ws/detections")
async def websocket_detections(websocket: WebSocket):
    """WebSocket endpoint for real-time detection results.

    Frontend connects here and receives JSON messages whenever a new
    license plate detection is completed by the background worker.
    """
    await websocket.accept()
    _clients.add(websocket)
    logger.info("WebSocket client connected. Total: %d", len(_clients))

    try:
        # Send welcome message
        await websocket.send_json({
            "type": "connected",
            "message": "Kết nối WebSocket thành công",
            "clients": len(_clients),
        })

        # Keep connection alive – listen for pings or client messages
        while True:
            try:
                data = await asyncio.wait_for(websocket.receive_text(), timeout=30)
                # Handle client messages (e.g. ping)
                if data == "ping":
                    await websocket.send_json({"type": "pong"})
            except asyncio.TimeoutError:
                # Send heartbeat to keep connection alive
                try:
                    await websocket.send_json({"type": "heartbeat"})
                except Exception:
                    break

    except WebSocketDisconnect:
        pass
    except Exception as exc:
        logger.error("WebSocket error: %s", exc)
    finally:
        _clients.discard(websocket)
        logger.info("WebSocket client disconnected. Total: %d", len(_clients))
