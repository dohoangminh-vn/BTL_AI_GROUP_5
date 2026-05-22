"""
Frame Tracker – Theo dõi biển số qua các frame liên tiếp.

Sử dụng logic "Exit-based cooldown":
  - Biển số chỉ trigger khi confidence > threshold VÀ xuất hiện ≥ min_frames liên tiếp.
  - Sau khi trigger, biển số sẽ KHÔNG trigger lại cho đến khi nó biến mất
    hoàn toàn khỏi khung hình trong ít nhất `exit_seconds` giây (xe đã đi qua hẳn).
  - Nếu xe đỗ trước camera lâu → không bị trùng lặp.
"""

import math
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
    bbox: list[int] | None = None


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
        self._next_id = 0
        self._lock = threading.Lock()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def update(self, bbox: list[int] | None, confidence: float) -> bool:
        """Cập nhật tracker với kết quả detect mới nhất.

        Args:
            bbox: Bounding box của biển số phát hiện được ([x, y, w, h], None nếu không detect được).
            confidence: Độ tin cậy (0-1).

        Returns:
            True nếu nên kích hoạt (trigger) cho biển số này.
        """
        now = time.time()

        with self._lock:
            if bbox is None or confidence < self.confidence_threshold:
                # Không detect được hoặc độ tự tin thấp → đánh dấu exit cho các track
                self._mark_exits(None, now)
                return False

            # Tìm track khớp nhất với bbox hiện tại
            best_match_key = None
            best_iou = 0.0
            min_dist = float("inf")

            for key, state in self._plates.items():
                # Bỏ qua các track đã exit hoặc đã quá lâu không cập nhật
                if state.exited or (now - state.last_seen >= self.exit_seconds):
                    continue
                if state.bbox is None:
                    continue

                iou = self._calculate_iou(bbox, state.bbox)
                dist = self._calculate_centroid_distance(bbox, state.bbox)

                # Tiêu chí khớp: Ưu tiên IoU trùng lặp > 0.1, 
                # hoặc nếu không trùng lặp thì khoảng cách tâm < 150 pixel
                if iou > 0.1:
                    if iou > best_iou:
                        best_iou = iou
                        best_match_key = key
                elif best_iou == 0.0 and dist < 150:
                    if dist < min_dist:
                        min_dist = dist
                        best_match_key = key

            if best_match_key is not None:
                state = self._plates[best_match_key]
                state.bbox = bbox
                state.consecutive_count += 1
                state.last_seen = now
                matching_key = best_match_key
            else:
                self._next_id += 1
                matching_key = f"track_{self._next_id}"
                state = _PlateState(
                    bbox=bbox,
                    consecutive_count=1,
                    last_seen=now,
                    triggered=False,
                    exited=False
                )
                self._plates[matching_key] = state

            # Đánh dấu "exit" cho các track khác
            self._mark_exits(matching_key, now)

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
            self._next_id = 0

    # ------------------------------------------------------------------
    # Internal
    # ------------------------------------------------------------------

    def _calculate_iou(self, boxA: list[int], boxB: list[int]) -> float:
        """Tính Intersection over Union (IoU) của hai bounding box."""
        xA = max(boxA[0], boxB[0])
        yA = max(boxA[1], boxB[1])
        xB = min(boxA[0] + boxA[2], boxB[0] + boxB[2])
        yB = min(boxA[1] + boxA[3], boxB[1] + boxB[3])

        interArea = max(0, xB - xA) * max(0, yB - yA)
        boxAArea = boxA[2] * boxA[3]
        boxBArea = boxB[2] * boxB[3]

        iou = interArea / float(boxAArea + boxBArea - interArea) if (boxAArea + boxBArea - interArea) > 0 else 0.0
        return iou

    def _calculate_centroid_distance(self, boxA: list[int], boxB: list[int]) -> float:
        """Tính khoảng cách Euclid giữa tâm của hai bounding box."""
        cA_x = boxA[0] + boxA[2] / 2
        cA_y = boxA[1] + boxA[3] / 2
        cB_x = boxB[0] + boxB[2] / 2
        cB_y = boxB[1] + boxB[3] / 2
        return math.sqrt((cA_x - cB_x) ** 2 + (cA_y - cB_y) ** 2)

    def _mark_exits(self, current_key: str | None, now: float):
        """Đánh dấu các biển số đã rời khỏi khung hình."""
        to_remove = []
        for key, state in self._plates.items():
            if key == current_key:
                continue  # vẫn đang trong khung hình

            elapsed = now - state.last_seen
            if state.triggered and elapsed >= self.exit_seconds:
                state.exited = True

            # Xóa tracking cho biển số đã exit và quá lâu không thấy
            if elapsed > self.exit_seconds * 5:
                to_remove.append(key)

            # Reset counter cho biển số chưa trigger nhưng mất tín hiệu
            if not state.triggered and elapsed > 1.0:
                state.consecutive_count = 0

        for key in to_remove:
            del self._plates[key]
