import os
import re
from functools import lru_cache

from qdrant_client import QdrantClient
from qdrant_client.http import models

COLLECTION_NAME = "license_plate_owners"
ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
MAX_PLATE_LENGTH = 12
VECTOR_SIZE = MAX_PLATE_LENGTH * len(ALPHABET) + 3


def normalize_plate_key(license_plate: str) -> str:
    return re.sub(r"[^0-9A-Z]", "", license_plate.upper())


def plate_to_vector(license_plate: str) -> list[float]:
    key = normalize_plate_key(license_plate)[:MAX_PLATE_LENGTH]
    vector = [0.0] * VECTOR_SIZE

    for pos, char in enumerate(key):
        char_index = ALPHABET.find(char)
        if char_index >= 0:
            vector[pos * len(ALPHABET) + char_index] = 1.0

    vector[-3] = min(len(key), MAX_PLATE_LENGTH) / MAX_PLATE_LENGTH
    vector[-2] = sum(ch.isdigit() for ch in key) / MAX_PLATE_LENGTH
    vector[-1] = sum(ch.isalpha() for ch in key) / MAX_PLATE_LENGTH
    return vector


@lru_cache(maxsize=1)
def get_qdrant_client() -> QdrantClient:
    return QdrantClient(host=os.getenv("QDRANT_HOST", "localhost"), port=6333)


def ensure_collection() -> None:
    client = get_qdrant_client()
    collections = client.get_collections().collections
    if any(collection.name == COLLECTION_NAME for collection in collections):
        return

    client.create_collection(
        collection_name=COLLECTION_NAME,
        vectors_config=models.VectorParams(size=VECTOR_SIZE, distance=models.Distance.COSINE),
    )


def upsert_owner_vector(owner: dict) -> None:
    ensure_collection()
    client = get_qdrant_client()
    client.upsert(
        collection_name=COLLECTION_NAME,
        points=[
            models.PointStruct(
                id=int(owner["id"]),
                vector=plate_to_vector(owner["license_plate"]),
                payload={
                    "owner_id": owner["id"],
                    "full_name": owner["full_name"],
                    "license_plate": owner["license_plate"],
                    "phone": owner.get("phone") or "",
                    "address": owner.get("address") or "",
                    "vehicle_type": owner.get("vehicle_type") or "car",
                    "plate_key": normalize_plate_key(owner["license_plate"]),
                },
            )
        ],
    )


def delete_owner_vector(owner_id: int) -> None:
    ensure_collection()
    get_qdrant_client().delete(
        collection_name=COLLECTION_NAME,
        points_selector=models.PointIdsList(points=[int(owner_id)]),
    )


def sync_owner_vectors(owners: list[dict]) -> None:
    ensure_collection()
    for owner in owners:
        upsert_owner_vector(owner)


def search_similar_owners(license_plate: str, limit: int = 3, min_score: float = 0.72) -> list[dict]:
    if not license_plate:
        return []

    ensure_collection()
    hits = get_qdrant_client().search(
        collection_name=COLLECTION_NAME,
        query_vector=plate_to_vector(license_plate),
        limit=limit,
        with_payload=True,
    )

    suggestions = []
    query_key = normalize_plate_key(license_plate)
    for hit in hits:
        if hit.score < min_score:
            continue
        payload = dict(hit.payload or {})
        payload["score"] = round(float(hit.score), 4)
        payload["plate_distance"] = levenshtein_distance(query_key, payload.get("plate_key", ""))
        suggestions.append(payload)

    return suggestions


def levenshtein_distance(left: str, right: str) -> int:
    if left == right:
        return 0
    if not left:
        return len(right)
    if not right:
        return len(left)

    previous = list(range(len(right) + 1))
    for i, left_char in enumerate(left, start=1):
        current = [i]
        for j, right_char in enumerate(right, start=1):
            insert_cost = current[j - 1] + 1
            delete_cost = previous[j] + 1
            replace_cost = previous[j - 1] + (left_char != right_char)
            current.append(min(insert_cost, delete_cost, replace_cost))
        previous = current
    return previous[-1]
