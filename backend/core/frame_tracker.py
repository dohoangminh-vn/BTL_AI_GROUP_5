"""
Frame Tracker – Theo dõi biển số qua các frame liên tiếp.

Sử dụng logic "Exit-based cooldown":
  - Biển số chỉ trigger khi confidence > threshold VÀ xuất hiện ≥ min_frames liên tiếp.
  - Sau khi trigger, biển số sẽ KHÔNG trigger lại cho đến khi nó biến mất
    hoàn toàn khỏi khung hình trong ít nhất `exit_seconds` giây (xe đã đi qua hẳn).
  - Nếu xe đỗ trước camera lâu → không bị trùng lặp.
"""

import threading
import time
from dataclasses import dataclass, field


@dataclass
class _PlateState:
    """Trạng thái theo dõi của một biển số."""

    consecutive_count: int = 0
    last_seen: float = 0.0
    triggered: bool = False
    exited: bool = False  # đã rời khỏi khung hình sau khi trigger


class FrameTracker:
    """Thread-safe tracker cho nhiều biển số đồng thời."""

    def __init__(
        self,
        confidence_threshold: float = 0.80,
        min_consecutive_frames: int = 3,
        exit_seconds: float = 2.0,
    ):
        self.confidence_threshold = confidence_threshold
        self.min_consecutive_frames = min_consecutive_frames
        self.exit_seconds = exit_seconds

        self._plates: dict[str, _PlateState] = {}
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def update(self, plate: str | None, confidence: float) -> bool:
        """Cập nhật tracker với kết quả detect mới nhất.

        Args:
            plate: Biển số phát hiện được (None nếu không detect được).
            confidence: Độ tin cậy (0-1).

        Returns:
            True nếu nên kích hoạt (trigger) cho biển số này.
        """
        now = time.time()

        with self._lock:
            # Bước 1: Đánh dấu "exit" cho các biển số không còn xuất hiện
            self._mark_exits(plate, now)

            if plate is None or confidence < self.confidence_threshold:
                return False

            state = self._plates.setdefault(plate, _PlateState())
            state.consecutive_count += 1
            state.last_seen = now

            # Bước 2: Kiểm tra điều kiện trigger
            if state.triggered and not state.exited:
                # Biển số này đã trigger và xe vẫn còn trong khung hình → bỏ qua
                return False

            if state.exited:
                # Xe đã rời đi rồi quay lại → reset để trigger lại
                state.triggered = False
                state.exited = False
                state.consecutive_count = 1
                return False

            if state.consecutive_count >= self.min_consecutive_frames:
                state.triggered = True
                return True

            return False

    def get_config(self) -> dict:
        """Trả cấu hình hiện tại."""
        return {
            "confidence_threshold": self.confidence_threshold,
            "min_consecutive_frames": self.min_consecutive_frames,
            "exit_seconds": self.exit_seconds,
        }

    def update_config(
        self,
        confidence_threshold: float | None = None,
        min_consecutive_frames: int | None = None,
        exit_seconds: float | None = None,
    ):
        """Cập nhật cấu hình runtime."""
        with self._lock:
            if confidence_threshold is not None:
                self.confidence_threshold = confidence_threshold
            if min_consecutive_frames is not None:
                self.min_consecutive_frames = min_consecutive_frames
            if exit_seconds is not None:
                self.exit_seconds = exit_seconds

    def reset(self):
        """Xóa toàn bộ tracking state."""
        with self._lock:
            self._plates.clear()

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _mark_exits(self, current_plate: str | None, now: float):
        """Đánh dấu các biển số đã rời khỏi khung hình."""
        to_remove = []
        for plate, state in self._plates.items():
            if plate == current_plate:
                continue  # vẫn đang trong khung hình

            elapsed = now - state.last_seen
            if state.triggered and elapsed >= self.exit_seconds:
                state.exited = True

            # Xóa tracking cho biển số đã exit và quá lâu không thấy
            if elapsed > self.exit_seconds * 5:
                to_remove.append(plate)

            # Reset counter cho biển số chưa trigger nhưng mất tín hiệu
            if not state.triggered and elapsed > 1.0:
                state.consecutive_count = 0

        for plate in to_remove:
            del self._plates[plate]
