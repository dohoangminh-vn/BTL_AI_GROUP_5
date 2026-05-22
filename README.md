# VN PlateAI — Hệ thống nhận diện biển số xe Việt Nam

Hệ thống nhận diện biển số xe Việt Nam và tra cứu thông tin chủ xe. Dự án được đóng gói bằng Docker Compose để có thể khởi động toàn bộ hệ thống chỉ bằng một lệnh.

## Trường hợp sử dụng

Hệ thống hỗ trợ kiểm soát xe ra vào tại cổng chung cư, công ty hoặc bãi xe:

- Nhân viên trực cổng tải ảnh hoặc dùng camera để nhận diện biển số.
- Backend chạy YOLOv5 để phát hiện vùng biển số và OCR ký tự.
- Hệ thống tra cứu PostgreSQL để xác định chủ xe đã đăng ký hay người lạ.
- Ảnh bằng chứng được lưu vào MinIO.
- Redis/RQ xử lý nhận diện nền để giao diện không bị treo khi nhiều yêu cầu.
- Qdrant gợi ý biển số gần đúng khi OCR đọc sai nhẹ.
- Prometheus/Grafana theo dõi lượng yêu cầu, độ trễ, độ tin cậy và độ sâu hàng đợi.

## Kiến trúc hệ thống

```text
Trình duyệt
  |
  v
Nginx :80
  |-- /              -> React Frontend (Nhận diện ảnh/camera/batch)
  |-- /live          -> React Frontend (Giám sát real-time)
  |-- /admin         -> React Frontend (Quản trị)
  |-- /api/*         -> FastAPI Backend
  |-- /api/ws/*      -> WebSocket (kết quả real-time)
  |-- /metrics       -> Metrics backend
  |-- /minio/*       -> Proxy ảnh MinIO

FastAPI Backend
  |-- YOLOv5 LP_detector (phát hiện vùng biển số)
  |-- YOLOv5 LP_ocr      (nhận dạng ký tự biển số)
  |-- PostgreSQL: chủ xe, lịch sử nhận diện
  |-- MinIO: lưu ảnh xe gốc, annotated, crop
  |-- Redis/RQ: hàng đợi nhận diện bất đồng bộ + Pub/Sub
  |-- Qdrant: tìm kiếm chủ xe theo vector biển số

RQ Worker: xử lý detect/OCR nền → lưu DB → publish Redis
Prometheus -> thu thập metrics từ backend
Grafana    -> dashboard giám sát được cấu hình sẵn
```

## Các dịch vụ

| Dịch vụ | Mục đích | URL |
| --- | --- | --- |
| Nginx | Reverse proxy / cân bằng tải | http://localhost |
| Frontend | Giao diện người dùng và quản trị | http://localhost |
| Backend | API FastAPI | http://localhost:8000/docs |
| PostgreSQL | Cơ sở dữ liệu chủ xe và lịch sử | localhost:5432 |
| MinIO | Lưu trữ ảnh | http://localhost:9001 |
| Redis | Hàng đợi xử lý nhận diện | localhost:6379 |
| Qdrant | Vector DB tìm kiếm biển số tương tự | http://localhost:6333/dashboard |
| Prometheus | Thu thập metrics | http://localhost:9090 |
| Grafana | Dashboard giám sát | http://localhost:3000 |

## Giao diện

### Nhận diện từ ảnh tải lên
![Upload ảnh](docs/screenshots/z7833195425622_ca3e740db8f4fc5cbd4b6be276a7fb1a.jpg)
*Chọn ảnh xe và nhận kết quả biển số ngay lập tức*

![Kết quả nhận diện](docs/screenshots/z7833195484284_4e67fd2d315bee0a2621e15b618fbd68.jpg)
*Kết quả nhận diện biển số kèm độ tin cậy và tra cứu thông tin chủ xe*

### Camera trực tiếp
![Camera trực tiếp](docs/screenshots/z7833195252992_bd4a7663aa6032015fd8d1f42267c5ce.jpg)
*Nhận diện qua camera trực tiếp, hỗ trợ chế độ tự động quét mỗi 2 giây*

### Nhận diện hàng loạt
![Chọn ảnh hàng loạt](docs/screenshots/z7833195309966_7feeb5eab6a246c0b827ead589c2f68b.jpg)
*Chọn nhiều ảnh cùng lúc (tối đa 20 ảnh)*

![Kết quả hàng loạt](docs/screenshots/z7833195368544_4d2505550ff7eaa5b0fe0feaff547815.jpg)
*Bảng kết quả xử lý song song với thanh tiến độ realtime*

### Bảng quản trị — Quản lý chủ xe
![Quản lý chủ xe](docs/screenshots/z7833195252993_2871acb8207faf36dd6235cb3ab0b6af.jpg)
*Danh sách chủ xe đã đăng ký, tìm kiếm và thao tác CRUD*

![Thêm chủ xe](docs/screenshots/z7833195252938_216f936233e0b619d752ae5a0db1b609.jpg)
*Form thêm chủ xe mới với cảnh báo kiểm tra địa chỉ*

### Bảng quản trị — Lịch sử nhận diện
![Lịch sử](docs/screenshots/z7833195252988_e2ceb8e076f14e9b85f42bc24833cafa.jpg)
*Lịch sử nhận diện với thống kê trạng thái, biểu đồ theo ngày và xuất CSV*

### Giám sát — Grafana
![Grafana](docs/screenshots/z7833195425562_00623c4876374a2c127324e311fcfe67.jpg)
*Dashboard Grafana theo dõi hệ thống tại http://localhost:3000*

---

## Khởi động nhanh

Yêu cầu:

- Docker Desktop 4.x trở lên
- Git

Chạy:

```bash
git clone https://github.com/dom587316/BTL_AI_GROUP_5.git
cd BTL_AI_GROUP_5
copy .env.example .env
docker compose up -d --build
```

Sau đó truy cập:

- Giao diện chính: http://localhost
- Giám sát real-time: http://localhost/live
- Trang quản trị: http://localhost/admin
- Tài liệu API: http://localhost/docs (hoặc http://localhost:8000/docs)
- Grafana: http://localhost:3000
- MinIO Console: http://localhost:9001

Nếu Nginx trả về `502` ngay sau khi build lại backend/frontend, khởi động lại một lần:

```bash
docker compose restart nginx
```

## Tính năng chính

### Giao diện người dùng

- Tải ảnh lên hoặc chụp từ camera trực tiếp.
- Gửi yêu cầu nhận diện qua `/api/detect/async`.
- Hiển thị trạng thái job (đang xếp hàng / đang xử lý / hoàn thành) từ Redis/RQ.
- Hiển thị biển số nhận diện, độ tin cậy, trạng thái chủ xe và thông tin chi tiết.
- Hiển thị gợi ý biển số gần đúng từ Qdrant khi OCR không khớp chính xác.
- **Nhận diện hàng loạt** — chọn nhiều ảnh cùng lúc, xử lý song song, xem bảng kết quả với trạng thái từng file theo thời gian thực.
- **Hiển thị nhiều biển số** — khi ảnh có nhiều xe, hiển thị biển số chính trước rồi liệt kê các biển số phụ kèm độ tin cậy.

### Giao diện quản trị

- Xem lịch sử nhận diện kèm thống kê tổng hợp (tổng số, đã đăng ký/người lạ/không đọc được, biểu đồ theo ngày).
- Lọc lịch sử theo biển số, trạng thái, độ tin cậy.
- Xem ảnh xe đã lưu từ MinIO.
- Xuất lịch sử nhận diện ra file CSV (tương thích Excel với BOM).
- Thêm, sửa, xóa thông tin chủ xe.
- Cảnh báo kiểm tra địa chỉ — thông báo nếu tỉnh/thành phố nhập vào không khớp với danh sách 63 tỉnh thành Việt Nam (không chặn, chỉ mang tính thông báo).
- Tìm kiếm chủ xe theo tên, biển số, số điện thoại, địa chỉ hoặc loại xe.

### API Backend

Các endpoint quan trọng:

- `POST /api/detect` — nhận diện đồng bộ.
- `POST /api/detect/async` — đưa yêu cầu nhận diện vào hàng đợi.
- `GET /api/detect/status/{job_id}` — kiểm tra trạng thái job.
- `GET /api/owners` — danh sách chủ xe.
- `POST /api/owners` — thêm chủ xe.
- `PUT /api/owners/{owner_id}` — cập nhật chủ xe.
- `DELETE /api/owners/{owner_id}` — xóa chủ xe.
- `GET /api/history` — lịch sử nhận diện gần đây.
- `GET /metrics` — metrics Prometheus.

## Tìm kiếm vector

Mỗi biển số đã đăng ký được chuẩn hóa và chuyển thành vector. Vector được lưu vào Qdrant kèm thông tin chủ xe. Khi OCR đọc một biển số không tồn tại chính xác trong PostgreSQL, backend tìm kiếm Qdrant để gợi ý các biển số tương tự.

Ví dụ:

```text
OCR đọc được : 51A-123.46
Tìm trong DB : không thấy
Qdrant gợi ý : 51A-123.45, sai khác 1 ký tự
```

## Giám sát

Prometheus thu thập metrics từ `/metrics`. Grafana được cấu hình sẵn với dashboard `Plate Recognition Monitoring`, bao gồm:

- Lưu lượng nhận diện theo chế độ/kết quả.
- Độ trễ nhận diện p50/p95.
- Độ sâu hàng đợi Redis.
- Độ tin cậy trung bình theo trạng thái chủ xe.
- Tốc độ yêu cầu API backend.

Các metrics nghiệp vụ:

- `license_plate_detection_jobs_total`
- `license_plate_detection_latency_seconds`
- `license_plate_detection_confidence`
- `license_plate_detection_queue_depth`

## Hướng dẫn demo

1. Mở http://localhost và tải lên ảnh `test_image/3.jpg`.
2. Quan sát giao diện hiển thị trạng thái job, sau đó hiện kết quả nhận diện.
3. Mở trang quản trị và xác nhận dòng lịch sử mới được thêm.
4. Mở ảnh đã lưu từ bảng lịch sử.
5. Thử tính năng nhận diện hàng loạt với nhiều ảnh trong thư mục `test_image/`.
6. Mở Grafana tại http://localhost:3000 và xem dashboard `Plate Recognition Monitoring`.
7. Mở Prometheus tại http://localhost:9090 và truy vấn `license_plate_detection_jobs_total`.

## Lệnh hay dùng

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f worker
docker compose restart nginx
docker compose down
docker compose down -v
```

## Sao lưu dữ liệu (Backup)

Hệ thống cung cấp sẵn kịch bản sao lưu tự động cho cả 3 lớp lưu trữ (PostgreSQL, MinIO và Qdrant):

```bash
# Cấp quyền thực thi và chạy file backup.sh
chmod +x backup.sh
./backup.sh
```

Bản sao lưu sẽ được lưu tại thư mục `./backups/` dưới dạng file nén có gắn timestamp và tự động dọn dẹp các bản sao lưu cũ hơn 7 ngày.

## Biến môi trường

Sao chép `.env.example` thành `.env` và chỉnh sửa nếu cần. Không commit mật khẩu thật, API key hoặc token vào git.

```env
POSTGRES_DB=license_plate_db
POSTGRES_USER=admin
POSTGRES_PASSWORD=your_password_here
POSTGRES_PORT=5432

MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=your_minio_password_here
MINIO_PORT=9000
MINIO_CONSOLE_PORT=9001

REDIS_PORT=6379

ADMIN_USERNAME=admin
ADMIN_PASSWORD=your_admin_password_here
ADMIN_SECRET_KEY=your_jwt_secret_key_here
```

## Cấu trúc thư mục

```text
backend/        API FastAPI, worker, tích hợp AI, dịch vụ DB/lưu trữ/vector
frontend/       Giao diện React + Vite cho người dùng và quản trị
database/       Script khởi tạo PostgreSQL
grafana/        Cấu hình datasource và dashboard giám sát
nginx/          Cấu hình reverse proxy
prometheus/     Cấu hình thu thập metrics
model/          Trọng số mô hình YOLOv5 detector và OCR
yolov5/         Mã nguồn YOLOv5
function/       Tiện ích xử lý OCR biển số
test_image/     Ảnh mẫu để demo
docs/           Tài liệu và ảnh chụp màn hình giao diện
```

## CI/CD

GitHub Actions tự động chạy mỗi khi push lên nhánh `main` hoặc `master`:

- **Build Frontend** — `npm ci` + `npm run build` + build Docker image
- **Lint Backend** — kiểm tra cú pháp Python + ruff linter
- **Docker Hub** — build và push image `vn-plateai-backend` + `vn-plateai-frontend` lên Docker Hub

Xem kết quả tại: `https://github.com/dom587316/BTL_AI_GROUP_5/actions`

## Mô hình AI

Hệ thống sử dụng 2 mô hình YOLOv5 custom-trained:

### LP_detector — Phát hiện vùng biển số

- **Kiến trúc**: YOLOv5 (object detection)
- **Nhiệm vụ**: Phát hiện vùng chứa biển số xe trong ảnh
- **Đầu vào**: Ảnh RGB (resize 640px)
- **Đầu ra**: Bounding boxes + confidence score
- **Trọng số**: `model/LP_detector_nano_61.pt`

### LP_ocr — Nhận dạng ký tự

- **Kiến trúc**: YOLOv5 (character detection)
- **Nhiệm vụ**: Đọc từng ký tự trên biển số đã cắt
- **Confidence threshold**: 0.60
- **Xử lý bổ sung**: Deskew (nắn thẳng biển nghiêng), thử nhiều hướng xoay
- **Trọng số**: `model/LP_ocr_nano_62.pt`

### Pipeline xử lý

```text
Ảnh xe → LP_detector → crop vùng biển số → deskew → LP_ocr → chuỗi ký tự
   → chuẩn hóa biển số → tra PostgreSQL (chính xác)
   → nếu không tìm thấy → Qdrant (tìm tương tự qua vector)
```

Khi dùng chế độ Stream (giám sát real-time), pipeline chia 2 giai đoạn:
1. **Fast path** (~100ms): chỉ chạy LP_detector để vẽ overlay lên video
2. **Background**: khi phát hiện ổn định (≥3 frame), enqueue RQ job để chạy OCR + lưu DB

## Dependency

### Backend (Python 3.10)

Các thư viện chính được khai báo trong `requirements.txt` và `requirements_backend.txt`:

| Thư viện | Mục đích |
|---|---|
| fastapi + uvicorn | Web framework + server |
| torch + torchvision | YOLOv5 inference |
| opencv-python | Xử lý ảnh |
| asyncpg | PostgreSQL async driver |
| minio | MinIO S3 client |
| redis + rq | Message queue |
| qdrant-client | Vector database client |
| prometheus-fastapi-instrumentator | Metrics |
| PyJWT | Authentication |

### Frontend (Node.js 20)

Các thư viện chính được khai báo trong `frontend/package.json`:

| Thư viện | Mục đích |
|---|---|
| react + react-dom | UI framework |
| react-router-dom | Client-side routing |
| lucide-react | Icon library |
| vite | Build tool |
| tailwindcss | CSS framework |

## Lưu ý

- Lần build Docker đầu tiên có thể mất vài phút do cài đặt PyTorch và các thư viện mô hình.
- Lần nhận diện đầu tiên sau khi khởi động lại container sẽ chậm hơn do cần nạp mô hình YOLOv5 vào bộ nhớ.
- Thông tin đăng nhập Grafana phụ thuộc vào Docker volume hiện có. Nếu là volume mới, mặc định thường là `admin/admin`.
- Tính năng phát hiện nhiều biển số phụ thuộc vào số vùng ảnh mà mô hình YOLO LP_detector trả về. Với ảnh biển số điện tử hoặc bảng đấu giá, mô hình có thể chỉ phát hiện một biển số.
