import cv2
import torch
import numpy as np
import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '..'))

from function.utils_rotate import deskew
from function.helper import read_plate

BASE_DIR = os.path.join(os.path.dirname(__file__), '..', '..')

_detector_model = None
_ocr_model = None


def _load_models():
    global _detector_model, _ocr_model
    if _detector_model is None:
        yolov5_path = os.path.join(BASE_DIR, 'yolov5')
        detector_path = os.path.join(BASE_DIR, 'model', 'LP_detector.pt')
        ocr_path = os.path.join(BASE_DIR, 'model', 'LP_ocr.pt')
        _detector_model = torch.hub.load(yolov5_path, 'custom', path=detector_path,
                                         force_reload=False, source='local')
        _ocr_model = torch.hub.load(yolov5_path, 'custom', path=ocr_path,
                                    force_reload=False, source='local')
        _ocr_model.conf = 0.60


def detect_from_image(image: np.ndarray) -> dict:
    """
    Nhận numpy array (BGR), trả về dict:
    {
        "license_plate": str hoặc None,
        "confidence": float,
        "bbox": [x, y, w, h] hoặc None,
        "annotated_image": np.ndarray
    }
    """
    _load_models()
    img = image.copy()

    # Resize large images for faster processing
    max_dim = 1280
    h_orig, w_orig = img.shape[:2]
    if max(h_orig, w_orig) > max_dim:
        scale = max_dim / max(h_orig, w_orig)
        img = cv2.resize(img, (int(w_orig * scale), int(h_orig * scale)))

    plates = _detector_model(img, size=640)
    list_plates = plates.pandas().xyxy[0].values.tolist()

    result_plate = None
    result_bbox = None
    result_conf = 0.0

    if len(list_plates) == 0:
        lp = read_plate(_ocr_model, img)
        if lp != "unknown":
            result_plate = lp
            cv2.putText(img, lp, (7, 70), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
    else:
        for plate in list_plates:
            x = int(plate[0])
            y = int(plate[1])
            w = int(plate[2] - plate[0])
            h = int(plate[3] - plate[1])
            conf = float(plate[4])
            crop_img = img[y:y + h, x:x + w]

            cv2.rectangle(img, (x, y), (x + w, y + h), (0, 0, 225), 2)

            # Try without deskew first (fastest path)
            lp = read_plate(_ocr_model, crop_img)
            if lp != "unknown":
                result_plate = lp
                result_bbox = [x, y, w, h]
                result_conf = conf
                cv2.putText(img, lp, (x, y - 10),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
                break

            # Fallback: try deskew combinations (only if direct read failed)
            found = False
            for cc in range(0, 2):
                for ct in range(0, 2):
                    lp = read_plate(_ocr_model, deskew(crop_img, cc, ct))
                    if lp != "unknown":
                        result_plate = lp
                        result_bbox = [x, y, w, h]
                        result_conf = conf
                        cv2.putText(img, lp, (x, y - 10),
                                    cv2.FONT_HERSHEY_SIMPLEX, 0.9, (36, 255, 12), 2)
                        found = True
                        break
                if found:
                    break
            if found:
                break

    return {
        "license_plate": result_plate,
        "confidence": result_conf,
        "bbox": result_bbox,
        "annotated_image": img,
    }


def detect_from_bytes(image_bytes: bytes) -> dict:
    """Nhận bytes ảnh (từ upload API), gọi detect_from_image."""
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    return detect_from_image(img)
