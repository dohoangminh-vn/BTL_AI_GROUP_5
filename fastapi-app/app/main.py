from fastapi import FastAPI, File, UploadFile
from fastapi.responses import JSONResponse
import cv2
import torch
import numpy as np
import os
from function import helper  # Assuming helper functions are defined in utils.py

app = FastAPI()

# Load YOLO models
yolo_LP_detect = torch.hub.load('yolov5', 'custom', path='model/LP_detector_nano_61.pt', force_reload=True, source='local')
yolo_license_plate = torch.hub.load('yolov5', 'custom', path='model/LP_ocr_nano_62.pt', force_reload=True, source='local')
yolo_license_plate.conf = 0.60

@app.post("/upload/")
async def upload_image(file: UploadFile = File(...)):
    try:
        # Read the image file
        contents = await file.read()
        np_array = np.frombuffer(contents, np.uint8)
        img = cv2.imdecode(np_array, cv2.IMREAD_COLOR)

        # Detect license plates
        plates = yolo_LP_detect(img, size=640)
        list_plates = plates.pandas().xyxy[0].values.tolist()
        list_read_plates = set()

        if len(list_plates) == 0:
            lp = helper.read_plate(yolo_license_plate, img)
            if lp != "unknown":
                list_read_plates.add(lp)
        else:
            for plate in list_plates:
                x = int(plate[0])  # xmin
                y = int(plate[1])  # ymin
                w = int(plate[2] - plate[0])  # xmax - xmin
                h = int(plate[3] - plate[1])  # ymax - ymin
                crop_img = img[y:y+h, x:x+w]
                lp = helper.read_plate(yolo_license_plate, crop_img)
                if lp != "unknown":
                    list_read_plates.add(lp)

        return JSONResponse(content={"license_plates": list(list_read_plates)})

    except Exception as e:
        return JSONResponse(content={"error": str(e)}, status_code=500)