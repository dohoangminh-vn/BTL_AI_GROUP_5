# Vietnamese License Plate Recognition

This repository provides you with a detailed guide on how to training and build a Vietnamese License Plate detection and recognition system. This system can work on 2 types of license plate in Vietnam, 1 line plates and 2 lines plates.

## Installation

```bash
  git clone https://github.com/dom587316/BTL_AI_GROUP_5.git
```
- Tải python 3.10 để tạo môi trường ảo, tải bằng chrome rồi cài đặt python 3.10
```bash
https://www.python.org/ftp/python/3.10.0/python-3.10.0-amd64.exe
```

- Cài môi trường ảo | Install virtual environment
```bash
  # Tạo môi trường ảo tên là 'venv'
  C:\Users\Thinkpad\AppData\Local\Programs\Python\Python310\python.exe -m venv venv

  # Kích hoạt môi trường ảo
  .\venv\Scripts\activate

  # Hiện lên (venv) là thành công
```
- Cài đặt thư viện
```bash
  # install dependencies using pip 
  pip install -r ./requirements.txt

  # khả năng sẽ bị thiếu nên chạy thêm dòng sau
  pip install Pillow opencv-python numpy ipython pandas requests PyYAML tqdm matplotlib seaborn
```


## Run License Plate Recognition

```bash
  # run inference on webcam (15-20fps if there is 1 license plate in scene)
  python webcam.py 

  # run inference on image
  python lp_image.py -i test_image/3.jpg

  # run LP_recognition.ipynb if you want to know how model work in each step
```

## Result
![Demo 1](result/image.jpg)

![Vid](result/video_1.gif)

## Vietnamese Plate Dataset

This repo uses 2 sets of data for 2 stage of license plate recognition problem:

- [License Plate Detection Dataset](https://drive.google.com/file/d/1xchPXf7a1r466ngow_W_9bittRqQEf_T/view?usp=sharing)
- [Character Detection Dataset](https://drive.google.com/file/d/1bPux9J0e1mz-_Jssx4XX1-wPGamaS8mI/view?usp=sharing)

Thanks [Mì Ai](https://www.miai.vn/thu-vien-mi-ai/) and [winter2897](https://github.com/winter2897/Real-time-Auto-License-Plate-Recognition-with-Jetson-Nano/blob/main/doc/dataset.md) for sharing a part in this dataset.

## Training

**Training code for Yolov5:**

Use code in ./training folder
```bash
  training/Plate_detection.ipynb     #for LP_Detection
  training/Letter_detection.ipynb    #for Letter_detection
```
