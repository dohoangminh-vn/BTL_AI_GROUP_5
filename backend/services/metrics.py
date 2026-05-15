from prometheus_client import Counter, Gauge, Histogram

DETECTION_JOBS_TOTAL = Counter(
    "license_plate_detection_jobs_total",
    "Total license plate detection jobs handled by the system.",
    ["mode", "result"],
)

DETECTION_LATENCY_SECONDS = Histogram(
    "license_plate_detection_latency_seconds",
    "Time spent running license plate detection.",
    ["mode"],
    buckets=(0.25, 0.5, 1, 2, 5, 10, 20, 60, 120),
)

DETECTION_CONFIDENCE = Histogram(
    "license_plate_detection_confidence",
    "Confidence score returned by the plate detector.",
    ["status"],
    buckets=(0.1, 0.25, 0.5, 0.7, 0.85, 0.95, 1.0),
)

DETECTION_QUEUE_DEPTH = Gauge(
    "license_plate_detection_queue_depth",
    "Current number of queued Redis/RQ detection jobs.",
)


def record_detection(mode: str, found: bool, status: str, confidence: float, latency_seconds: float) -> None:
    result = "found" if found else "not_found"
    DETECTION_JOBS_TOTAL.labels(mode=mode, result=result).inc()
    DETECTION_LATENCY_SECONDS.labels(mode=mode).observe(max(latency_seconds, 0.0))
    if found:
        DETECTION_CONFIDENCE.labels(status=status).observe(max(0.0, min(confidence, 1.0)))


def set_queue_depth(depth: int) -> None:
    DETECTION_QUEUE_DEPTH.set(max(depth, 0))
