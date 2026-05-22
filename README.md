# VN PlateAI — Hệ thống nhận diện biển số xe Việt Nam

Hệ thống nhận diện biển số xe Việt Nam và tra cứu thông tin chủ xe. Dự án được đóng gói bằng Docker Compose để có thể khởi động toàn bộ hệ thống chỉ bằng một lệnh.

## Trường hợp sử dụng (Use Cases)

Hệ thống hỗ trợ kiểm soát xe ra vào tại cổng chung cư, công ty hoặc bãi xe thông minh với các tác nhân (Actors):
1. **Nhân viên trực cổng (User)**:
   - Tải ảnh chụp xe hoặc sử dụng camera trực tiếp để quét nhận diện biển số xe ra vào.
   - Nhận kết quả trạng thái biển số (Đã đăng ký / Người lạ) kèm thông tin chi tiết chủ xe.
   - Sử dụng tính năng **Nhận diện hàng loạt** để import nhanh danh sách phương tiện hoặc **Giám sát thời gian thực (Live Monitor)** tự động.
   - Xem các **gợi ý mờ thông minh (Fuzzy matching)** từ Vector DB khi ảnh mờ/OCR nhận diện sai lệch nhẹ.
2. **Quản trị viên (Admin)**:
   - Quản lý cơ sở dữ liệu phương tiện và thông tin chủ xe (CRUD).
   - Truy vấn, lọc tìm kiếm lịch sử các phương tiện đã ra vào cổng kèm biểu đồ trực quan.
   - Xuất dữ liệu báo cáo ra file Excel/CSV.
   - Theo dõi hiệu năng hệ thống (latency, độ tin cậy, hàng đợi...) trên Grafana.

### Sơ đồ Use Case tổng quan

```mermaid
graph LR
    classDef actor fill:#f97316,stroke:#ea580c,stroke-width:2px,color:#fff;
    classDef usecase fill:#06b6d4,stroke:#0891b2,stroke-width:2px,color:#fff;

    Guard["Bảo vệ / Nhân viên trực cổng"]:::actor
    Admin["Quản trị viên"]:::actor

    subgraph UserFunctions [Giao diện Người dùng]
        UC_Upload["Upload ảnh xe"]:::usecase
        UC_Camera["Nhận diện qua Camera"]:::usecase
        UC_Batch["Nhận diện hàng loạt"]:::usecase
        UC_Live["Giám sát Stream Real-time"]:::usecase
        UC_ViewDetail["Xem chi tiết & gợi ý mờ"]:::usecase
    end

    subgraph AdminFunctions [Giao diện Quản trị]
        UC_CRUD["CRUD thông tin chủ xe"]:::usecase
        UC_Filter["Bộ lọc lịch sử ra vào"]:::usecase
        UC_Export["Xuất báo cáo CSV/Excel"]:::usecase
        UC_Monitor["Giám sát chỉ số Grafana"]:::usecase
    end

    Guard --> UC_Upload
    Guard --> UC_Camera
    Guard --> UC_Batch
    Guard --> UC_Live
    UC_Upload -.-> UC_ViewDetail
    UC_Camera -.-> UC_ViewDetail
    UC_Batch -.-> UC_ViewDetail

    Admin --> UC_CRUD
    Admin --> UC_Filter
    Admin --> UC_Export
    Admin --> UC_Monitor
```

## Kiến trúc hệ thống phân tầng (Layered Architecture)

Hệ thống được thiết kế theo mô hình phân tầng chuẩn chỉnh giúp cô lập nghiệp vụ, đảm bảo hiệu năng cao và có khả năng phục hồi dữ liệu:

```mermaid
graph TD
    classDef client fill:#3b82f6,stroke:#1d4ed8,stroke-width:2px,color:#fff;
    classDef proxy fill:#10b981,stroke:#047857,stroke-width:2px,color:#fff;
    classDef app fill:#8b5cf6,stroke:#6d28d9,stroke-width:2px,color:#fff;
    classDef queue fill:#f59e0b,stroke:#d97706,stroke-width:2px,color:#fff;
    classDef db fill:#ef4444,stroke:#b91c1c,stroke-width:2px,color:#fff;
    classDef monitor fill:#6b7280,stroke:#374151,stroke-width:2px,color:#fff;

    subgraph ClientLayer [Tầng Giao diện - Client]
        UI_User["React: Nhận diện ảnh/camera"]:::client
        UI_Live["React: Giám sát Real-time"]:::client
        UI_Admin["React: Quản trị CRUD"]:::client
    end

    subgraph GatewayLayer [Tầng Cổng kết nối - Gateway]
        Nginx["Nginx Reverse Proxy (:80)"]:::proxy
    end

    subgraph AppLayer [Tầng Nghiệp vụ - Application]
        API["FastAPI Backend (:8000)"]:::app
        Worker["RQ Worker (Xử lý nền OCR)"]:::app
    end

    subgraph AsyncLayer [Tầng Hàng đợi & Cache]
        Redis["Redis Queue & Pub-Sub"]:::queue
    end

    subgraph StorageLayer [Tầng Lưu trữ - Storage]
        PG["PostgreSQL (Thông tin SQL DB)"]:::db
        MinIO["MinIO (Ảnh xe Object Storage)"]:::db
        Qdrant["Qdrant (Vector Database)"]:::db
    end

    subgraph MonitorLayer [Tầng Giám sát - Monitoring]
        Prom["Prometheus Engine"]:::monitor
        Graf["Grafana Dashboard"]:::monitor
    end

    %% Connections
    UI_User & UI_Live & UI_Admin ==>|HTTP / WebSockets| Nginx
    Nginx -->|/api/*| API
    Nginx -.->|/minio/*| MinIO

    API -->|Đẩy job nền| Redis
    Redis -->|Nhận job xử lý| Worker

    API & Worker -->|Đọc/Ghi dữ liệu| PG
    API & Worker -->|Lưu trữ ảnh chụp| MinIO
    API & Worker -->|Truy vấn đặc trưng| Qdrant

    API -.->|Metrics| Prom
    Prom --> Graf
    Graf -.->|Query dữ liệu| PG

    %% Style Subgraphs
    style ClientLayer fill:#eff6ff,stroke:#bfdbfe,stroke-dasharray: 5 5
    style GatewayLayer fill:#ecfdf5,stroke:#a7f3d0,stroke-dasharray: 5 5
    style AppLayer fill:#f5f3ff,stroke:#ddd6fe,stroke-dasharray: 5 5
    style AsyncLayer fill:#fffbeb,stroke:#fde68a,stroke-dasharray: 5 5
    style StorageLayer fill:#fef2f2,stroke:#fecaca,stroke-dasharray: 5 5
    style MonitorLayer fill:#f9fafb,stroke:#e5e7eb,stroke-dasharray: 5 5
```

## Các dịch vụ và Công cụ hệ thống

Hệ thống được đóng gói hoàn toàn bằng Docker với 9 dịch vụ liên kết chặt chẽ:

1. **Nginx (Reverse Proxy & Load Balancer)**:
   - **Cổng kết nối**: Cổng `80` (HTTP).
   - **Nhiệm vụ**: Nhận toàn bộ yêu cầu từ client, phân phối router tĩnh cho React Frontend, định tuyến `/api/*` tới FastAPI Backend, proxy trực tiếp các yêu cầu tải ảnh từ `/minio/*` mà không lộ thông tin bảo mật của S3 bucket.
   - **Cấu hình**: `nginx/nginx.conf`.

2. **React Frontend (Giao diện người dùng & Quản trị)**:
   - **Công nghệ**: React, Vite, Tailwind CSS, Lucide Icons.
   - **Nhiệm vụ**: Cung cấp giao diện Glassmorphism hiện đại, hỗ trợ tải ảnh đơn, chụp webcam trực tiếp, nhận dạng hàng loạt (batch), giám sát trực tuyến qua WebSocket, và trang admin (CRUD chủ xe, bộ lọc lịch sử, xuất báo cáo CSV).

3. **FastAPI Backend (API Core)**:
   - **Công nghệ**: Python 3.10, FastAPI, Uvicorn, PyTorch.
   - **Nhiệm vụ**: Cung cấp API bất đồng bộ (Async API), quản lý các luồng nghiệp vụ chính, tải mô hình YOLOv5, đẩy các tác vụ nặng (như chạy OCR) vào hàng đợi Redis Queue, và xuất dữ liệu Prometheus metrics tại endpoint `/metrics`.
   - **Tài liệu tự động**: Swagger UI tại `http://localhost/docs`.

4. **PostgreSQL (Cơ sở dữ liệu quan hệ)**:
   - **Công nghệ**: PostgreSQL 15-alpine.
   - **Nhiệm vụ**: Lưu trữ thông tin chủ xe (họ tên, biển số, SĐT, loại xe) và lịch sử nhận diện phương tiện (thời gian ra vào, độ tin cậy, đường dẫn lưu ảnh bằng chứng).
   - **Cấu hình khởi tạo**: `database/init.sql`.

5. **MinIO (Object Storage tương thích S3)**:
   - **Cổng kết nối**: API `9000`, Console `9001`.
   - **Nhiệm vụ**: Lưu trữ ảnh gốc của phương tiện, ảnh khoanh vùng biển số (annotated image), và ảnh cắt riêng phần biển số (cropped image) phục vụ hậu kiểm.

6. **Redis (Message Queue & Pub/Sub)**:
   - **Nhiệm vụ**: Làm Broker trung gian cho hàng đợi tác vụ nền (Redis Queue). Đồng thời thực hiện cơ chế Pub/Sub truyền thông điệp kết quả nhận diện thời gian thực tới các WebSocket clients.

7. **RQ Worker (Background Worker)**:
   - **Công nghệ**: RQ (Redis Queue).
   - **Nhiệm vụ**: Lắng nghe hàng đợi Redis, tự động tải mô hình YOLOv5 LP_ocr, thực hiện xử lý ảnh (deskew góc xoay, cắt ký tự) và chạy nhận dạng OCR trong nền để không gây tắc nghẽn giao thức API chính.

8. **Qdrant (Vector Database)**:
   - **Nhiệm vụ**: Lưu trữ và tìm kiếm vector đặc trưng biển số xe. Hỗ trợ tìm kiếm mờ (Fuzzy Search) theo khoảng cách Edit Distance của chuỗi ký tự được vector hóa để gợi ý biển số đã đăng ký gần đúng nhất khi OCR bị nhận diện sai lệch.

9. **Prometheus & Grafana (Giám sát hệ thống & Nghiệp vụ)**:
   - **Nhiệm vụ**: Thu thập metrics hệ thống (độ sâu hàng đợi Redis, tốc độ xử lý API, độ trễ p50/p95, độ tin cậy mô hình) và vẽ biểu đồ trực quan giúp tối ưu hạ tầng.

---

## Chi tiết các tính năng chính

### 1. Tối ưu hóa xử lý luồng Video trực tiếp (Stream Optimization)
Nhằm giải quyết vấn đề nghẽn hàng đợi xử lý của Worker khi camera liên tục gửi hàng chục frame hình trong 1 giây, hệ thống đã triển khai thuật toán **FrameTracker** tại backend:
- **Đánh giá IoU (Intersection over Union)**: So khớp vùng bounding box chứa biển số giữa các frame liền kề để xác định xem phương tiện có đang đứng yên hoặc di chuyển chậm trong khung hình hay không.
- **Tính toán Centroid Distance**: Đo khoảng cách trọng tâm giữa các biển số trong không gian 2D của ảnh. Nếu khoảng cách < 150px và thời gian sai lệch < 3 giây, hệ thống sẽ gộp chung vào 1 phiên theo dõi duy nhất (`track_id`).
- **Giới hạn kích hoạt**: Chỉ kích hoạt tác vụ chạy OCR và ghi nhận vào cơ sở dữ liệu khi xe di chuyển ra khỏi vùng theo dõi hoặc kết thúc phiên theo dõi, giảm tải 90% số lượng công việc dư thừa cho CPU/GPU.

### 2. Xử lý nhận diện bất đồng bộ (Async Queue Processing)
Với các ảnh có kích thước lớn hoặc nhiều xe, tác vụ xử lý có thể mất từ 1-2 giây. Để giữ giao diện người dùng mượt mà:
- Khi người dùng gửi yêu cầu, API `/api/detect/async` sẽ sinh ngay một `job_id` ngẫu nhiên và đẩy tác vụ xử lý vào Redis Queue rồi trả về trạng thái `queued` lập tức cho client.
- Frontend nhận được `job_id` sẽ chạy polling ngầm để kiểm tra trạng thái job (`queued` $\rightarrow$ `processing` $\rightarrow$ `done` hoặc `failed`).
- Worker chạy độc lập ở tiến trình riêng sẽ xử lý tác vụ, cập nhật kết quả vào database và đổi trạng thái của job thành `done`.

### 3. Gợi ý biển số gần đúng (Fuzzy Match / Vector Search)
Mô hình OCR đôi khi có thể đọc sai các ký tự tương đồng (ví dụ: `8` thành `B`, `0` thành `D`, `5` thành `S`). Hệ thống giải quyết bằng Vector Database Qdrant:
- Khi thêm một chủ xe mới vào PostgreSQL, biển số xe sẽ được tách thành các vector ký tự N-gram tần số hoặc mã hóa biểu diễn chuỗi ký tự rồi lưu vào Qdrant.
- Khi nhận diện ra một biển số không khớp chính xác trong DB, backend sẽ truy vấn Qdrant để lấy ra 3 chủ xe có biển số gần giống nhất (đi kèm tỷ lệ % tương đồng và số ký tự sai khác).
- Tính năng này đặc biệt hữu dụng đối với các chốt bảo vệ để họ có thể chọn nhanh chủ xe thực tế mà không cần nhập thủ công lại.

### 4. Nhận diện hàng loạt (Batch Processing)
- Cho phép người dùng chọn tối đa 20 ảnh cùng một lúc.
- Các yêu cầu được gửi song song dưới dạng các job bất đồng bộ vào hàng đợi Redis.
- Giao diện cung cấp thanh tiến trình (progress bar) trực quan theo thời gian thực kèm bảng hiển thị chi tiết kết quả xử lý của từng file ảnh (độ tin cậy, trạng thái chủ xe, biển số nhận diện) ngay khi có kết quả.

### 5. Giám sát toàn diện (Monitoring Dashboards)
Prometheus định kỳ cào dữ liệu từ FastAPI `/metrics` các chỉ số:
- `license_plate_detection_jobs_total`: Tổng số yêu cầu nhận diện (phân loại theo kết quả: thành công/lỗi).
- `license_plate_detection_latency_seconds`: Thống kê độ trễ xử lý (phân phối Histogram p50, p90, p95).
- `license_plate_detection_confidence`: Độ tin cậy trung bình của mô hình trên các ca nhận diện thành công.
- `license_plate_detection_queue_depth`: Độ sâu hiện tại của hàng đợi Redis (giúp phát hiện quá tải worker).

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
