# Báo cáo đánh giá hiệu năng mô hình (License Plate Evaluation Report)

Ngày đánh giá: 2026-05-26 22:25:06

## 1. Kết quả tổng quan

| Chỉ số | Giá trị |
| --- | --- |
| **Tổng số mẫu ảnh kiểm thử** | 471 |
| **Tỷ lệ phát hiện biển số (Recall)** | 99.15% (467/471) |
| **Độ chính xác chuẩn hóa (Cleaned Accuracy)** | 88.11% (415/471) |
| **Độ chính xác tuyệt đối (Strict Accuracy)** | 0.00% (0/471) |
| **Tỷ lệ lỗi ký tự trung bình (Mean CER)** | 2.60% |
| **Thời gian xử lý trung bình** | 161.2 ms |
| **Thời gian xử lý trung vị (Median)** | 117.5 ms |
| **Thời gian xử lý phân vị 95 (P95)** | 313.5 ms |


## 2. Kết quả theo loại phương tiện

| Loại xe | Số lượng | Tỷ lệ phát hiện | Độ chính xác chuẩn hóa | Độ chính xác tuyệt đối | Mean CER | Trễ trung bình |
| --- | --- | --- | --- | --- | --- | --- |
| car | 153 | 97.39% | 83.66% | 0.00% | 5.05% | 199.8 ms |
| motorbike | 318 | 100.00% | 90.25% | 0.00% | 1.42% | 142.6 ms |


## 3. Phân tích các trường hợp lỗi (Tổng số: 56 lỗi nhận diện)

Dưới đây là các trường hợp nhận diện không khớp (hoặc phát hiện sai) để tiện theo dõi và tinh chỉnh:

| Ảnh | Loại xe | Thực tế (GT) | Dự đoán (Pred) | Khoảng cách CER | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| `CarLongPlateGen27.jpg` | car | `51F7 3420` | `N/A` | 100.0% | Không phát hiện biển |
| `CarLongPlateGen3638.jpg` | car | `51A 9641` | `N/A` | 100.0% | Không phát hiện biển |
| `CarLongPlateGen2979.jpg` | car | `48A 0522` | `N/A` | 100.0% | Không phát hiện biển |
| `CarLongPlateGen958.jpg` | car | `51G5 1337` | `N/A` | 100.0% | Không phát hiện biển |
| `xemayBigPlate125.jpg` | motorbike | `65P1 3348` | `65H7-1833` | 62.5% | Sai ký tự |
| `CarLongPlate715.jpg` | car | `29A5 1796` | `2996-A517` | 50.0% | Sai ký tự |
| `CarLongPlateGen293.jpg` | car | `51C5 0553 ` | `51GE0E53` | 37.5% | Sai ký tự |
| `CarLongPlateGen3612.jpg` | car | `51F 0293` | `51F07973` | 28.6% | Sai ký tự |
| `CarLongPlateGen473.jpg` | car | `51F2 2029` | `51F7202` | 25.0% | Sai ký tự |
| `CarLongPlateGen115.jpg` | car | `51F3 2488` | `51F324BB` | 25.0% | Sai ký tự |
| `xemay2180.jpg` | motorbike | `72K1 8179` | `771-8179` | 25.0% | Sai ký tự |
| `xemay1899.jpg` | motorbike | `59P1 63138` | `59P1-638` | 22.2% | Sai ký tự |
| `xemay2098.jpg` | motorbike | `62N1 37146` | `62M1-37746` | 22.2% | Sai ký tự |
| `xemay2314.jpg` | motorbike | `71B2 89837` | `71B2-897` | 22.2% | Sai ký tự |
| `CarLongPlateGen3101.jpg` | car | `51F 2054 ` | `51F20754` | 14.3% | Sai ký tự |
| `CarLongPlateGen3801.jpg` | car | `51F 9866` | `51F98466` | 14.3% | Sai ký tự |
| `CarLongPlateGen3640.jpg` | car | `29A 5196` | `29A51796` | 14.3% | Sai ký tự |
| `CarLongPlateGen3486.jpg` | car | `51F 0793` | `51F07973` | 14.3% | Sai ký tự |
| `CarLongPlateGen2978.jpg` | car | `51F 6112` | `51F61712` | 14.3% | Sai ký tự |
| `CarLongPlateGen3793.jpg` | car | `29A 3950` | `29A23950` | 14.3% | Sai ký tự |
| `CarLongPlateGen131.jpg` | car | `51A7 2078` | `51A720798` | 12.5% | Sai ký tự |
| `CarLongPlateGen134.jpg` | car | `51G2 9034` | `51G20034` | 12.5% | Sai ký tự |
| `CarLongPlateGen881.jpg` | car | `51F6 9259 ` | `51F9259` | 12.5% | Sai ký tự |
| `CarLongPlateGen22.jpg` | car | `51G2 2807` | `51G22007` | 12.5% | Sai ký tự |
| `xemay1988.jpg` | motorbike | `59V2 4354` | `59V2-43654` | 12.5% | Sai ký tự |
| `xemay2322.jpg` | motorbike | `54N5 6409` | `545-6409` | 12.5% | Sai ký tự |
| `CarLongPlateGen3203.jpg` | car | `51G5 1292 ` | `5151292` | 12.5% | Sai ký tự |
| `CarLongPlateGen3596.jpg` | car | `51G2 1670` | `51G2160` | 12.5% | Sai ký tự |
| `CarLongPlateGen3041.jpg` | car | `51A0 5227` | `51A05222` | 12.5% | Sai ký tự |
| `xemay1737.jpg` | motorbike | `78N2 5941` | `78M2-5941` | 12.5% | Sai ký tự |
| `xemay2328.jpg` | motorbike | `59T1 6153` | `59T1-66153` | 12.5% | Sai ký tự |
| `xemay868.jpg` | motorbike | `53V3 5614` | `533-5614` | 12.5% | Sai ký tự |
| `CarLongPlateGen3799.jpg` | car | `51F7 27836` | `51F77836` | 11.1% | Sai ký tự |
| `CarLongPlateGen828.jpg` | car | `51A0 57227 ` | `51A05727` | 11.1% | Sai ký tự |
| `CarLongPlateGen3879.jpg` | car | `51F7 78904` | `51F78904` | 11.1% | Sai ký tự |
| `xemay35.jpg` | motorbike | `59N1 69575` | `591-69575` | 11.1% | Sai ký tự |
| `xemay393.jpg` | motorbike | `59N1 00018` | `591-00018` | 11.1% | Sai ký tự |
| `xemay493.jpg` | motorbike | `70G1 13509` | `7DG1-13509` | 11.1% | Sai ký tự |
| `xemay292.jpg` | motorbike | `86B6 08797` | `6B6-08797` | 11.1% | Sai ký tự |
| `xemay382.jpg` | motorbike | `79N1 60529` | `79M1-60529` | 11.1% | Sai ký tự |
| `xemay1800.jpg` | motorbike | `59H1 87515` | `59M1-87515` | 11.1% | Sai ký tự |
| `xemay1680.jpg` | motorbike | `79N1 25990` | `79M1-25990` | 11.1% | Sai ký tự |
| `xemay1501.jpg` | motorbike | `62N1 36934` | `621-36934` | 11.1% | Sai ký tự |
| `xemay776.jpg` | motorbike | `59F1 31316` | `59F1-3316` | 11.1% | Sai ký tự |
| `xemay567.jpg` | motorbike | `59N1 76654` | `591-76654` | 11.1% | Sai ký tự |
| `xemay712.jpg` | motorbike | `82B1 26169` | `82B1-2669` | 11.1% | Sai ký tự |
| `xemay501.jpg` | motorbike | `59N1 25521` | `591-25521` | 11.1% | Sai ký tự |
| `xemay543.jpg` | motorbike | `59N1 47102` | `59M1-47102` | 11.1% | Sai ký tự |
| `xemay2214.jpg` | motorbike | `59L1 36261` | `59L1-36761` | 11.1% | Sai ký tự |
| `xemay2158.jpg` | motorbike | `60B2 23567` | `60DB2-23567` | 11.1% | Sai ký tự |
| `xemay1900.jpg` | motorbike | `59Z1 27275` | `59Z1-77275` | 11.1% | Sai ký tự |
| `xemay2028.jpg` | motorbike | `59N1 18063` | `59M1-18063` | 11.1% | Sai ký tự |
| `xemay2220.jpg` | motorbike | `50N1 07428` | `50M1-07428` | 11.1% | Sai ký tự |
| `xemay2428.jpg` | motorbike | `59B1 31489` | `59DB1-31489` | 11.1% | Sai ký tự |
| `xemay2477.jpg` | motorbike | `59V2 16023` | `59V2-15023` | 11.1% | Sai ký tự |
| `xemayBigPlate40.jpg` | motorbike | `66N1 07110` | `66M1-07110` | 11.1% | Sai ký tự |