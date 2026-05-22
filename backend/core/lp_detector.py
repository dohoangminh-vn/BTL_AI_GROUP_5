import os
import sys

import cv2
import numpy as np
import torch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", ".."))

from function.helper import read_plate
from function.utils_rotate import deskew

BASE_DIR = os.path.join(os.path.dirname(__file__), "..", "..")

_detector_model = None
_ocr_model = None


def _load_models():
    global _detector_model, _ocr_model
    if _detector_model is None or _ocr_model is None:
        yolov5_path = os.path.join(BASE_DIR, "yolov5")
        detector_path = os.path.join(BASE_DIR, "model", "LP_detector_nano_61.pt")
        ocr_path = os.path.join(BASE_DIR, "model", "LP_ocr_nano_62.pt")
        _detector_model = torch.hub.load(
            yolov5_path,
            "custom",
            path=detector_path,
            force_reload=False,
            source="local",
        )
        _ocr_model = torch.hub.load(
            yolov5_path,
            "custom",
            path=ocr_path,
            force_reload=False,
            source="local",
        )
        _ocr_model.conf = 0.60


def detect_from_image(image: np.ndarray) -> dict:
    if image is None:
        raise ValueError("Không đọc được dữ liệu ảnh")

    _load_models()
    img = image.copy()

    max_dim = 1280
    h_orig, w_orig = img.shape[:2]
    if max(h_orig, w_orig) > max_dim:
        scale = max_dim / max(h_orig, w_orig)
        img = cv2.resize(img, (int(w_orig * scale), int(h_orig * scale)))

    plates = _detector_model(img, size=640)
    list_plates = plates.pandas().xyxy[0].values.tolist()

    all_plates = []  # list of {license_plate, confidence, bbox}

    if len(list_plates) == 0:
        lp = read_plate(_ocr_model, img)
        if lp != "unknown":
            all_plates.append({"license_plate": lp, "confidence": None, "bbox": None})
            cv2.putText(img, lp, (7, 70), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
    else:
        for plate in list_plates:
            x = int(plate[0])
            y = int(plate[1])
            w = int(plate[2] - plate[0])
            h = int(plate[3] - plate[1])
            conf = float(plate[4])
            crop_img = img[y : y + h, x : x + w]

            cv2.rectangle(img, (x, y), (x + w, y + h), (0, 0, 225), 2)

            lp = read_plate(_ocr_model, crop_img)
            if lp != "unknown":
                all_plates.append({"license_plate": lp, "confidence": conf, "bbox": [x, y, w, h]})
                cv2.putText(img, lp, (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
                continue

            plate_found = False
            for cc in range(0, 2):
                for ct in range(0, 2):
                    lp = read_plate(_ocr_model, deskew(crop_img, cc, ct))
                    if lp != "unknown":
                        all_plates.append({"license_plate": lp, "confidence": conf, "bbox": [x, y, w, h]})
                        cv2.putText(img, lp, (x, y - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
                        plate_found = True
                        break
                if plate_found:
                    break

    # Sort by confidence descending (None = fallback OCR → xếp cuối)
    all_plates.sort(key=lambda p: p["confidence"] if p["confidence"] is not None else -1, reverse=True)

    primary = all_plates[0] if all_plates else None
    result_crop = None
    if primary and primary["bbox"]:
        bx, by, bw, bh = primary["bbox"]
        result_crop = img[by : by + bh, bx : bx + bw]

    return {
        "license_plate": primary["license_plate"] if primary else None,
        "confidence": primary["confidence"] if primary else None,
        "bbox": primary["bbox"] if primary else None,
        "image_size": [img.shape[1], img.shape[0]],
        "annotated_image": img,
        "crop_image": result_crop,
        "all_plates": all_plates,
    }


def detect_from_bytes(image_bytes: bytes) -> dict:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    return detect_from_image(img)


def detect_only(image: np.ndarray) -> list[dict]:
    """Detect license plate regions WITHOUT OCR (fast path for stream).

    Returns a list of dicts, each with bbox, confidence, image_size, and
    crop_bytes (JPEG-encoded crop of the plate region).
    """
    if image is None:
        return []

    _load_models()
    img = image.copy()

    max_dim = 1280
    h_orig, w_orig = img.shape[:2]
    if max(h_orig, w_orig) > max_dim:
        scale = max_dim / max(h_orig, w_orig)
        img = cv2.resize(img, (int(w_orig * scale), int(h_orig * scale)))

    plates = _detector_model(img, size=640)
    list_plates = plates.pandas().xyxy[0].values.tolist()

    results = []
    for plate in list_plates:
        x = int(plate[0])
        y = int(plate[1])
        w = int(plate[2] - plate[0])
        h = int(plate[3] - plate[1])
        conf = float(plate[4])
        crop_img = img[y : y + h, x : x + w]
        _, crop_buf = cv2.imencode(".jpg", crop_img, [cv2.IMWRITE_JPEG_QUALITY, 90])
        results.append(
            {
                "bbox": [x, y, w, h],
                "confidence": conf,
                "image_size": [img.shape[1], img.shape[0]],
                "crop_bytes": crop_buf.tobytes(),
            }
        )
    return results
