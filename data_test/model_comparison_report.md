# Báo cáo so sánh tối ưu hóa mô hình nhận diện biển số xe

Ngày thực hiện so sánh: 2026-05-26 22:36:22

Báo cáo này so sánh hiệu năng giữa cấu hình **Mô hình Nano (YOLOv5n)** và **Mô hình Tiêu chuẩn (STANDARD - YOLOv5s/m)** về dung lượng, độ chính xác nhận diện biển số (Cleaned Accuracy) và thời gian trễ xử lý (Latency) trên CPU.

## 1. So sánh tổng quan hiệu năng

| Chỉ số | Mô hình NANO | Mô hình STANDARD | Mức độ thay đổi |
| --- | --- | --- | --- |
| **Kích thước Detector** | 3.59 MB | 40.13 MB | Tăng 11.2x dung lượng |
| **Kích thước OCR** | 3.81 MB | 40.51 MB | Tăng 10.6x dung lượng |
| **Tổng kích thước file** | 7.40 MB | 80.64 MB | Tăng 10.9x |
| **Tỷ lệ phát hiện (Recall)** | 99.15% | 99.36% | +0.21% |
| **Độ chính xác chuẩn hóa** | 88.11% | 94.69% | +6.58% |
| **Tỷ lệ lỗi ký tự (Mean CER)** | 2.60% | 1.35% | -1.25% |
| **Trễ trung bình (Mean Latency)** | 161.2 ms | 455.4 ms | Tăng 2.8x trễ |
| **Trễ trung vị (Median Latency)** | 117.5 ms | 482.7 ms | Tăng 4.1x trễ |
| **Trễ phân vị 95 (P95 Latency)** | 313.5 ms | 544.2 ms | Tăng 1.7x trễ |


## 2. So sánh chi tiết theo loại phương tiện

### Đối với Car (Ô tô):

| Chỉ số | NANO | STANDARD | Thay đổi |
| --- | --- | --- | --- |
| Tỷ lệ phát hiện | 97.39% | 98.69% | +1.31% |
| Độ chính xác chuẩn hóa | 83.66% | 86.93% | +3.27% |
| Tỷ lệ lỗi ký tự (CER) | 5.05% | 3.14% | -1.91% |


### Đối với Motorbike (Xe máy):

| Chỉ số | NANO | STANDARD | Thay đổi |
| --- | --- | --- | --- |
| Tỷ lệ phát hiện | 100.00% | 99.69% | -0.31% |
| Độ chính xác chuẩn hóa | 90.25% | 98.43% | +8.18% |
| Tỷ lệ lỗi ký tự (CER) | 1.42% | 0.49% | -0.93% |


## 3. Đánh giá & Khuyến nghị lựa chọn tối ưu

> [!IMPORTANT]

> **Nhận xét chính:**

> - **Về độ chính xác:** Mô hình STANDARD cải thiện độ chính xác tổng thể thêm **+6.58%** (đạt **94.69%** so với **88.11%** của NANO) và giảm tỷ lệ lỗi ký tự trung bình xuống còn **1.35%**.

> - **Về tốc độ (Thời gian trễ):** Mô hình NANO chạy nhanh hơn khoảng **2.8 lần** trên CPU (chỉ mất **161.2 ms** so với **455.4 ms** của STANDARD).

> - **Về kích thước bộ nhớ:** Mô hình NANO cực kỳ nhẹ (**7.76 MB** tổng dung lượng), trong khi STANDARD lớn gấp hơn 10 lần (**84.56 MB**).


### Khuyến nghị cấu hình dựa trên mục tiêu ứng dụng:

1. **Ưu tiên Tốc độ xử lý / Tiết kiệm tài nguyên (Real-time Video Streaming):**

   - Nên chọn **Mô hình NANO**. Với độ trễ trung vị chỉ **117 ms** trên CPU và độ chính xác lên tới **88.11%** (trong đó xe máy đạt **90.25%**), mô hình này hoàn toàn đáp ứng khả năng giám sát video luồng trực tuyến (live stream) ổn định, tiết kiệm băng thông và tài nguyên CPU/RAM trong docker container.

2. **Ưu tiên Độ chính xác tuyệt đối (Bãi đỗ xe thông minh / Trạm thu phí tự động):**

   - Nên chọn **Mô hình STANDARD**. Sự cải thiện độ chính xác thêm **6.58%** là rất đáng giá đối với các ứng dụng thanh toán, an ninh bảo mật nơi sai lệch biển số phải được hạn chế tối đa, đổi lại thời gian xử lý khoảng **200ms - 400ms** là hoàn toàn chấp nhận được khi chụp ảnh tĩnh.
