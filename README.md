# VN PlateAI - License Plate Recognition System

Hệ thống nhận diện biển số xe Việt Nam và tra cứu thông tin chủ xe. Dự án được đóng gói bằng Docker Compose để giảng viên có thể khởi động toàn bộ hệ thống bằng một lệnh.

## Use Case

Hệ thống hỗ trợ kiểm soát xe ra vào tại cổng chung cư, công ty hoặc bãi xe:

- Nhân viên trực cổng tải ảnh hoặc dùng camera để nhận diện biển số.
- Backend chạy YOLOv5 để phát hiện biển số và OCR ký tự.
- Hệ thống tra cứu PostgreSQL để xác định chủ xe đã đăng ký hay người lạ.
- Ảnh bằng chứng được lưu vào MinIO.
- Redis/RQ xử lý nhận diện nền để UI không bị treo khi nhiều request.
- Qdrant gợi ý biển số gần đúng khi OCR sai nhẹ.
- Prometheus/Grafana theo dõi request, latency, confidence và queue depth.

## Architecture

```text
Browser
  |
  v
Nginx :80
  |-- /              -> React Frontend
  |-- /api/*         -> FastAPI Backend
  |-- /metrics       -> Backend metrics
  |-- /minio/*       -> MinIO image proxy

FastAPI Backend
  |-- YOLOv5 detector + OCR
  |-- PostgreSQL: owners, detection history
  |-- MinIO: original vehicle images
  |-- Redis/RQ: async detection jobs
  |-- Qdrant: fuzzy owner matching by plate vector

Prometheus -> scrape backend metrics
Grafana    -> provisioned monitoring dashboard
```

## Services

| Service | Purpose | URL |
| --- | --- | --- |
| Nginx | Reverse proxy / load balancer | http://localhost |
| Frontend | User UI and Admin UI | http://localhost |
| Backend | FastAPI API | http://localhost:8000/docs |
| PostgreSQL | Owners and history database | localhost:5432 |
| MinIO | Object storage for images | http://localhost:9001 |
| Redis | Message queue for detection jobs | localhost:6379 |
| Qdrant | Vector DB for fuzzy plate matching | http://localhost:6333/dashboard |
| Prometheus | Metrics collection | http://localhost:9090 |
| Grafana | Monitoring dashboard | http://localhost:3000 |

## Giao diện

### Nhận diện từ ảnh tải lên
![Upload ảnh](docs/screenshots/z7833195425622_ca3e740db8f4fc5cbd4b6be276a7fb1a.jpg)
*Chọn ảnh xe và nhận kết quả biển số ngay lập tức*

![Kết quả nhận diện](docs/screenshots/z7833195484284_4e67fd2d315bee0a2621e15b618fbd68.jpg)
*Kết quả nhận diện biển số kèm độ tin cậy và tra cứu thông tin chủ xe*

### Camera trực tiếp
![Camera trực tiếp](docs/screenshots/z7833195252992_bd4a7663aa6032015fd8d1f42267c5ce.jpg)
*Nhận diện qua camera trực tiếp, hỗ trợ chế độ tự động quét mỗi 2 giây*

### Batch upload — Nhận diện hàng loạt
![Batch chọn ảnh](docs/screenshots/z7833195309966_7feeb5eab6a246c0b827ead589c2f68b.jpg)
*Chọn nhiều ảnh cùng lúc (tối đa 20 ảnh)*

![Batch kết quả](docs/screenshots/z7833195368544_4d2505550ff7eaa5b0fe0feaff547815.jpg)
*Bảng kết quả xử lý song song với thanh tiến độ realtime*

### Bảng quản trị — Quản lý chủ xe
![Quản lý chủ xe](docs/screenshots/z7833195252993_2871acb8207faf36dd6235cb3ab0b6af.jpg)
*Danh sách chủ xe đã đăng ký, tìm kiếm và thao tác CRUD*

![Thêm chủ xe](docs/screenshots/z7833195252938_216f936233e0b619d752ae5a0db1b609.jpg)
*Form thêm chủ xe mới với validation địa chỉ*

### Bảng quản trị — Lịch sử nhận diện
![Lịch sử](docs/screenshots/z7833195252988_e2ceb8e076f14e9b85f42bc24833cafa.jpg)
*Lịch sử nhận diện với thống kê trạng thái, biểu đồ theo ngày và xuất CSV*

### Monitoring — Grafana
![Grafana](docs/screenshots/z7833195425562_00623c4876374a2c127324e311fcfe67.jpg)
*Grafana dashboard theo dõi hệ thống tại http://localhost:3000*

---

## Quick Start

Prerequisites:

- Docker Desktop 4.x or newer
- Git

Run:

```bash
git clone https://github.com/dom587316/BTL_AI_GROUP_5.git
cd BTL_AI_GROUP_5
copy .env.example .env
docker compose up -d --build
```

Then open:

- Main UI: http://localhost
- Admin UI: http://localhost/admin
- API docs: http://localhost:8000/docs
- Grafana: http://localhost:3000
- MinIO Console: http://localhost:9001

If Nginx returns `502` immediately after rebuilding backend/frontend, restart it once:

```bash
docker compose restart nginx
```

## Main Features

### User UI

- Upload image or capture from camera.
- Submit detection through `/api/detect/async`.
- Show queued/processing/done job status from Redis/RQ.
- Display detected plate, confidence, owner status and owner details.
- Show Qdrant fuzzy suggestions when OCR result does not exactly match an owner.
- **Batch upload** — select multiple images at once, process in parallel, view results table with real-time status per file.
- **Multi-plate display** — when an image contains more than one vehicle, show the primary plate first and list all additional detected plates with their confidence scores.

### Admin UI

- View detection history with summary statistics (total, known/stranger/unknown counts, daily chart).
- Filter history by plate/status/confidence.
- View stored vehicle image from MinIO.
- Export detection history to CSV (Excel-compatible with BOM).
- Add, edit and delete registered owners.
- Address validation warning — highlights if the province/city entered does not match a known Vietnamese province (non-blocking, informational only).
- Search owners by name, plate, phone, address or vehicle type.

### Backend API

Important endpoints:

- `POST /api/detect` - synchronous detection.
- `POST /api/detect/async` - enqueue image detection job.
- `GET /api/detect/status/{job_id}` - poll async job status.
- `GET /api/owners` - list owners.
- `POST /api/owners` - create owner.
- `PUT /api/owners/{owner_id}` - update owner.
- `DELETE /api/owners/{owner_id}` - delete owner.
- `GET /api/history` - list recent detection history.
- `GET /metrics` - Prometheus metrics.

## Vector Search

Each registered plate is normalized and converted into a deterministic vector. The vector is stored in Qdrant with owner metadata. When OCR reads a plate that does not exactly exist in PostgreSQL, the backend searches Qdrant for similar plates and returns suggestions.

Example:

```text
OCR result: 51A-123.46
Exact DB match: not found
Qdrant suggestion: 51A-123.45, distance 1 character
```

## Monitoring

Prometheus scrapes backend metrics from `/metrics`. Grafana is provisioned with the `Plate Recognition Monitoring` dashboard, including:

- Detection throughput by mode/result.
- Detection latency p50/p95.
- Redis queue depth.
- Average confidence by owner status.
- Backend API request rate.

Generated business metrics:

- `license_plate_detection_jobs_total`
- `license_plate_detection_latency_seconds`
- `license_plate_detection_confidence`
- `license_plate_detection_queue_depth`

## Demo Checklist

1. Open http://localhost and upload `test_image/3.jpg`.
2. Watch the UI show async job status, then detection result.
3. Open http://localhost/admin and verify the new history row.
4. Open the stored image from the history table.
5. Query `http://localhost/api/owners/51A-123.46` and show Qdrant suggestion for `51A-123.45`.
6. Open Grafana at http://localhost:3000 and view the `Plate Recognition Monitoring` dashboard.
7. Open Prometheus at http://localhost:9090 and query `license_plate_detection_jobs_total`.

## Common Commands

```bash
docker compose ps
docker compose logs -f backend
docker compose logs -f worker
docker compose restart nginx
docker compose down
docker compose down -v
```

## Environment

Copy `.env.example` to `.env` and edit values if needed. Do not commit real passwords, API keys or tokens.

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
```

## Project Structure

```text
backend/        FastAPI API, worker, AI integration, DB/storage/vector services
frontend/       React + Vite user/admin interface
database/       PostgreSQL initialization script
grafana/        Provisioned datasource and monitoring dashboard
nginx/          Reverse proxy configuration
prometheus/     Prometheus scrape configuration
model/          YOLOv5 detector and OCR weights
yolov5/         YOLOv5 source code
function/       Plate OCR helper utilities
test_image/     Demo images
```

## CI/CD

GitHub Actions runs automatically on every push to `main`/`master`:

- **Build Frontend** — `npm ci` + `npm run build` + Docker image build
- **Lint Backend** — Python compile check + ruff linter

View results at: `https://github.com/dom587316/BTL_AI_GROUP_5/actions`

## Notes

- The first Docker build can take several minutes because PyTorch and model dependencies are installed.
- The first detection after a container restart is slower because YOLOv5 models are loaded into memory.
- Grafana credentials depend on the existing Docker volume. If this is a fresh volume, the default is usually `admin/admin`.
- Multi-plate detection depends on how many bounding boxes the YOLO LP_detector model returns. For auction/digital display images, the model may only detect one plate.
