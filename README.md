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

### Chi tiết các Công cụ và Dịch vụ hệ thống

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
- **Giám sát trực tuyến & Kiểm thử bằng video mẫu**: Hỗ trợ mở camera live hoặc chạy tệp video test sẵn có (`/app/video/test.mp4`). Tích hợp công nghệ *Frame Skipping* qua `.grab()` giúp tệp video chạy đúng tốc độ thực tế (real-time speed) và tự động lặp lại (loop) khi kết thúc luồng.

### Giao diện quản trị

- Xem lịch sử nhận diện kèm thống kê tổng hợp (tổng số, đã đăng ký/người lạ/không đọc được, biểu đồ theo ngày).
- Lọc lịch sử theo biển số, trạng thái, độ tin cậy.
- Xem ảnh xe đã lưu từ MinIO.
- Xuất lịch sử nhận diện ra file CSV đầy đủ thông tin chủ xe (tương thích Excel với BOM).
- Thêm, sửa, xóa thông tin chủ xe.
- Cảnh báo kiểm tra địa chỉ — thông báo nếu tỉnh/thành phố nhập vào không khớp với danh sách 63 tỉnh thành Việt Nam (không chặn, chỉ mang tính thông báo).
- Tìm kiếm chủ xe theo tên, biển số, số điện thoại, địa chỉ hoặc loại xe.
- **Hộp thoại chi tiết chủ xe (Maxping)**: Hiển thị cột Chủ xe trong bảng lịch sử. Xe đã đăng ký hiển thị tên chủ xe dưới dạng liên kết màu xanh Cyan; khi bấm vào sẽ mở Modal Pop-up kính mờ (glassmorphism) hiển thị đầy đủ thông tin: Họ tên, biển số, loại xe (kèm emoji), SĐT và địa chỉ của chủ xe.
- **Tìm kiếm nâng cao**: Cho phép tìm kiếm lịch sử nhận dạng trực tiếp bằng tên chủ xe, số điện thoại hoặc địa chỉ của họ.

### Chuẩn hóa & An toàn dữ liệu

- **Chuẩn hóa định dạng biển số xe**: Tự động định dạng biển số xe theo quy chuẩn Việt Nam (biển cũ 4 số: `XX-X-XXXX` hoặc `XXXX-XXXX`; biển mới 5 số: `XX-XX-XXX.XX` hoặc `XX-X-XXX.XX`).
- **Tự động nhận diện loại phương tiện**: Tự động suy luận loại phương tiện (Ô tô/Xe máy) dựa trên tỷ lệ khung bao biển số (ô tô có tỷ lệ width/height > 2.0) giúp hệ thống định dạng chuẩn xác biển ô tô dài bị nghiêng hoặc xe lạ chưa đăng ký.
- **Watermark ảnh chụp**: Tự động in đè dấu thời gian thực và tên bãi đỗ xe/vị trí camera (cấu hình động qua biến `CAMERA_OVERLAY_TEXT` trong `.env`) ở góc dưới bên trái của ảnh chụp xe trước khi lưu trữ vào Database (MinIO). Thiết kế chữ màu trắng viền đen (drop shadow) nổi bật chống lóa.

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

#### Sơ đồ đồng bộ và truy vấn Vector
```mermaid
graph LR
    subgraph PostgreSQL [Cơ sở dữ liệu quan hệ]
        ID1[("ID: 1, Biển số: 30A-123.45")]
    end
    subgraph Qdrant [Vector DB]
        V1["Vector: [0.12, 0.45, ..., 0.89]"]
        Payload["Payload: Owner ID, Plate"]
    end
    PostgreSQL ==>|Đồng bộ tự động khi CRUD chủ xe| Qdrant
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

#### Sơ đồ cơ chế hoạt động của Prometheus & Grafana
```mermaid
graph TD
    classDef client fill:#eff6ff,stroke:#3b82f6,stroke-width:2px;
    classDef service fill:#f5f3ff,stroke:#8b5cf6,stroke-width:2px;
    classDef db fill:#fef2f2,stroke:#ef4444,stroke-width:2px;

    API[FastAPI App /metrics]:::service -->|Phơi bày thông số| Prom[Prometheus Engine]:::service
    Prom -->|Định kỳ Pull metrics| API
    
    subgraph Monitor [Hệ thống giám sát]
        Prom -->|Lưu trữ Time-series| PromDB[(Prometheus DB)]:::db
        Graf[Grafana Dashboard]:::service -->|Query metrics| PromDB
        Graf -->|Query lịch sử| Postgres[(PostgreSQL)]:::db
    end
    
    User[Quản trị viên / Dev]:::client -->|Truy cập dashboard| Graf
```

## Phân tích kỹ thuật chuyên sâu

### 1. Tối ưu hóa xử lý luồng Video trực tiếp (Stream Optimization)
Nhằm giải quyết vấn đề nghẽn hàng đợi xử lý của Worker khi camera liên tục gửi hàng chục frame hình trong 1 giây, hệ thống đã triển khai thuật toán **FrameTracker** tại backend:
- **Đánh giá IoU (Intersection over Union)**: So khớp vùng bounding box chứa biển số giữa các frame liền kề để xác định xem phương tiện có đang đứng yên hoặc di chuyển chậm trong khung hình hay không.
- **Tính toán Centroid Distance**: Đo khoảng cách trọng tâm giữa các biển số trong không gian 2D của ảnh. Nếu khoảng cách < 150px và thời gian sai lệch < 3 giây, hệ thống sẽ gộp chung vào 1 phiên theo dõi duy nhất (`track_id`).
- **Giới hạn kích hoạt**: Chỉ kích hoạt tác vụ chạy OCR và ghi nhận vào cơ sở dữ liệu khi xe di chuyển ra khỏi vùng theo dõi hoặc kết thúc phiên theo dõi, giảm tải 90% số lượng công việc dư thừa cho CPU/GPU.

#### Sơ đồ luồng xử lý Video Stream
```mermaid
graph TD
    classDef step fill:#f0fdf4,stroke:#16a34a,stroke-width:2px;
    classDef decision fill:#fffbeb,stroke:#d97706,stroke-width:2px;
    
    Frame[Nhận Frame từ Video Stream]:::step --> Detect[LP_detector phát hiện biển số & vẽ Overlay]:::step
    Detect --> Match{So khớp với danh sách plates đang tracking?}:::decision
    Match -->|IoU > 0.1 OR Khoảng cách tâm < 150px| Update[Cập nhật tọa độ BBox & Reset Timer của track_id]:::step
    Match -->|Không khớp| New[Tạo track_id mới & Bắt đầu tính thời gian]:::step
    Update --> CheckActive{Số frame của track_id >= 3?}:::decision
    New --> CheckActive
    CheckActive -->|Chưa đủ| Skip[Chỉ vẽ Overlay, bỏ qua OCR để giảm trễ]:::step
    CheckActive -->|Đã đủ & Chưa gửi job| QueueJob[Gửi cropped image về Redis Queue để chạy OCR nền]:::step
```

### 2. Xử lý nhận diện bất đồng bộ (Async Queue Processing)
Với các ảnh có kích thước lớn hoặc nhiều xe, tác vụ xử lý có thể mất từ 1-2 giây. Để giữ giao diện người dùng mượt mà:
- Khi người dùng gửi yêu cầu, API `/api/detect/async` sẽ sinh ngay một `job_id` ngẫu nhiên và đẩy tác vụ xử lý vào Redis Queue rồi trả về trạng thái `queued` lập tức cho client.
- Frontend nhận được `job_id` sẽ chạy polling ngầm để kiểm tra trạng thái job (`queued` $\rightarrow$ `processing` $\rightarrow$ `done` hoặc `failed`).
- Worker chạy độc lập ở tiến trình riêng sẽ xử lý tác vụ, cập nhật kết quả vào database và đổi trạng thái của job thành `done`.

#### Sơ đồ tuần tự xử lý hàng đợi bất đồng bộ
```mermaid
sequenceDiagram
    autonumber
    actor Client as Trình duyệt (Frontend)
    participant API as FastAPI Backend
    participant Redis as Redis (Queue)
    participant Worker as RQ Worker
    participant DB as PostgreSQL / MinIO

    Client->>API: POST /api/detect/async (Gửi file ảnh)
    Note over API: Đọc file, upload ảnh gốc lên MinIO
    API->>Redis: Đẩy tác vụ OCR vào queue (với image_url)
    Redis-->>API: Phản hồi tác vụ đã nhận
    API-->>Client: Trả về 202 Accepted { job_id: "xxx", status: "queued" }
    
    loop Polling trạng thái (mỗi 300ms)
        Client->>API: GET /api/detect/status/xxx
        API->>Redis: Kiểm tra trạng thái của job xxx
        Redis-->>API: Trả về trạng thái (queued / processing)
        API-->>Client: Trả về trạng thái hiện tại
    end

    Note over Worker: Lấy tác vụ từ hàng đợi
    Worker->>DB: Chạy YOLOv5 LP_ocr, lưu kết quả vào DB & ảnh crop lên MinIO
    Note over Worker: Đánh dấu job hoàn thành (done)
    
    Client->>API: GET /api/detect/status/xxx
    API->>Redis: Kiểm tra trạng thái của job xxx
    Redis-->>API: Trả về status: "done" kèm kết quả
    API-->>Client: Trả về kết quả nhận diện biển số & chủ xe
```

### 3. Gợi ý biển số gần đúng (Fuzzy Match / Vector Search)
Mô hình OCR đôi khi có thể đọc sai các ký tự tương đồng (ví dụ: `8` thành `B`, `0` thành `D`, `5` thành `S`). Hệ thống giải quyết bằng Vector Database Qdrant:
- Khi thêm một chủ xe mới vào PostgreSQL, biển số xe sẽ được tách thành các vector ký tự N-gram tần số hoặc mã hóa biểu diễn chuỗi ký tự rồi lưu vào Qdrant.
- Khi nhận diện ra một biển số không khớp chính xác trong DB, backend sẽ truy vấn Qdrant để lấy ra 3 chủ xe có biển số gần giống nhất (đi kèm tỷ lệ % tương đồng và số ký tự sai khác).
- Tính năng này đặc biệt hữu dụng đối với các chốt bảo vệ để họ có thể chọn nhanh chủ xe thực tế mà không cần nhập thủ công lại.

#### Sơ đồ luồng gợi ý mờ biển số qua Vector DB
```mermaid
graph TD
    classDef start fill:#f3f4f6,stroke:#9ca3af,stroke-width:2px;
    classDef decision fill:#fffbeb,stroke:#d97706,stroke-width:2px;
    classDef step fill:#eff6ff,stroke:#3b82f6,stroke-width:2px;

    OCR[OCR nhận diện biển số: ví dụ '51A-123.46']:::start --> DB{Tìm kiếm chính xác trong PostgreSQL?}:::decision
    DB -->|Tìm thấy| Known[Hiển thị: Chủ xe đã đăng ký]:::step
    DB -->|Không tìm thấy| Vectorize[Mã hóa chuỗi biển số thành Vector đặc trưng]:::step
    Vectorize --> Qdrant[Truy vấn Vector tương tự trong Qdrant DB]:::step
    Qdrant --> Suggestions[Lấy ra top 3 biển số có độ tương đồng cao nhất]:::step
    Suggestions --> Display[Hiển thị danh sách gợi ý mờ kèm tỷ lệ % và số ký tự lệch]:::step
```

### 4. Nhận diện hàng loạt (Batch Processing)
- Cho phép người dùng chọn tối đa 20 ảnh cùng một lúc.
- Các yêu cầu được gửi song song dưới dạng các job bất đồng bộ vào hàng đợi Redis.
- Giao diện cung cấp thanh tiến trình (progress bar) trực quan theo thời gian thực kèm bảng hiển thị chi tiết kết quả xử lý của từng file ảnh (độ tin cậy, trạng thái chủ xe, biển số nhận diện) ngay khi có kết quả.

#### Sơ đồ luồng xử lý hàng loạt song song
```mermaid
graph TD
    classDef client fill:#eff6ff,stroke:#3b82f6,stroke-width:2px;
    classDef queue fill:#fffbeb,stroke:#d97706,stroke-width:2px;
    classDef worker fill:#f5f3ff,stroke:#8b5cf6,stroke-width:2px;

    Client[Frontend: Chọn tối đa 20 ảnh]:::client --> Split[Chia nhỏ & Gửi song song API POST /api/detect/async]:::client
    Split --> Job1[Job 1]
    Split --> Job2[Job 2]
    Split --> JobN[Job N]
    
    subgraph Queue [Hàng đợi Redis]
        Job1 & Job2 & JobN --> RedisQ[Hàng đợi tác vụ]:::queue
    end
    
    RedisQ --> W1[Worker Thread 1]:::worker
    RedisQ --> W2[Worker Thread 2]:::worker
    
    W1 & W2 --> Done[Worker cập nhật status: done]:::worker
    
    Client -.->|Theo dõi tiến độ bằng Polling| Done
    Done --> Render[Cập nhật bảng kết quả và thanh tiến độ tổng thể]:::client
```

### 5. Cải tiến tối ưu hóa hiệu năng & Chống trùng lặp (Mới cập nhật)

Nhằm mang lại trải nghiệm thời gian thực mượt mà và tối ưu hóa tài nguyên hệ thống, các cải tiến sâu sau đây đã được áp dụng:

- **RQ SimpleWorker & Warm Cache**: Chuyển đổi hàng đợi Worker sang chế độ `SimpleWorker` không fork tiến trình con cho mỗi task. Nhờ đó, các mô hình PyTorch (YOLOv5 & OCR) và database connection pool được nạp sẵn và duy trì liên tục trong bộ nhớ RAM, giảm thời gian xử lý mỗi job nền từ ~2 giây xuống chỉ còn **100-200ms**.
- **Resize thông minh ở Client (1280px)**: Dữ liệu webcam truyền tải được nén và giới hạn kích thước rộng tối đa về `1280px` tại client-side trước khi truyền qua mạng. Việc này giúp tiết kiệm 90% băng thông truyền tải mà vẫn đảm bảo độ phân giải sắc nét của vùng biển số xe cho mô hình OCR đọc chính xác ngay lần quét đầu tiên (loại bỏ độ trễ do xoay/nắn chỉnh ảnh nhiều lần khi bị mờ).
- **Vòng lặp & Tiến trình An toàn (Loop & Fork-Safe Pool)**: Database connection pool được thiết kế tự động phát hiện sự thay đổi của Process ID (khi fork tiến trình) hoặc thay đổi Vòng lặp sự kiện (`asyncio.EventLoop`), tự động dọn dẹp và liên kết lại kết nối để tránh triệt để lỗi nghẽn hoặc `RuntimeError: Event loop is closed`.
- **Cơ chế chống trùng lặp thông minh (15 giây)**: Bổ sung tham số `check_duplicate=15` vào luồng quét camera tự động trên Dashboard. Nếu cùng một biển số xe được camera quét liên tục trong 15 giây, hệ thống chỉ ghi nhận 1 bản ghi lịch sử duy nhất vào PostgreSQL và bỏ qua tải ảnh trùng lặp lên MinIO, giúp tiết kiệm bộ nhớ lưu trữ mà vẫn truy xuất đầy đủ thông tin chủ xe trả về cho bảo vệ.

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
- **Docker Hub** — build và push image [hoangminh90/license_plate_group5](https://hub.docker.com/r/hoangminh90/license_plate_group5) (gồm các tags `backend` và `frontend`) lên Docker Hub

#### Sơ đồ luồng CI/CD Pipeline
```mermaid
graph TD
    classDef git fill:#f6f8fa,stroke:#d0d7de,stroke-width:2px;
    classDef action fill:#eff6ff,stroke:#1f883d,stroke-width:2px;
    classDef registry fill:#fff5f5,stroke:#ea4335,stroke-width:2px;

    Commit[Git Push / PR to main]:::git --> Trigger[Kích hoạt GitHub Actions Workflow]:::action
    
    subgraph CI [Tác vụ kiểm thử & xây dựng song song]
        Trigger --> Frontend[Build Frontend & Test]:::action
        Trigger --> Backend[Lint Backend & Ruff check]:::action
        Frontend -->|Thành công| DockerBuild[Build Docker Images]:::action
        Backend -->|Thành công| DockerBuild
    end
    
    subgraph CD [Tác vụ phân phối]
        DockerBuild --> PushHub[Push Docker Images lên Docker Hub]:::registry
        PushHub -->|Tag latest| Hub[(hoangminh90/license_plate_group5:*)]:::registry
    end
```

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

### Đánh giá hiệu năng & So sánh mô hình (Benchmarks)

Hệ thống đã được chạy thực nghiệm đánh giá độ chính xác và tốc độ xử lý trên tập dữ liệu thử nghiệm `data_test` gồm **471 mẫu ảnh** thực tế (bao gồm cả Ô tô và Xe máy). 

Dưới đây là bảng so sánh hiệu năng chi tiết giữa cấu hình **Mô hình NANO (mặc định)** và **Mô hình STANDARD (tiêu chuẩn)** chạy trên CPU:

| Chỉ số so sánh | Mô hình NANO (YOLOv5n) | Mô hình STANDARD (YOLOv5s/m) | Mức độ thay đổi |
| --- | --- | --- | --- |
| **Kích thước file mô hình** | **7.40 MB** (3.59MB Det + 3.81MB OCR) | 80.64 MB (40.13MB Det + 40.51MB OCR) | Standard nặng hơn **10.9x** |
| **Tỷ lệ phát hiện (Recall)** | 99.15% (467/471) | **99.36%** (468/471) | Tăng **+0.21%** |
| **Độ chính xác chuẩn hóa (Cleaned)** | 88.11% (415/471) | **94.69%** (446/471) | Tăng **+6.58%** |
| **Tỷ lệ lỗi ký tự (Mean CER)** | 2.60% | **1.35%** | Giảm **-1.25%** (giảm nửa số lỗi) |
| **Trễ trung vị (Median Latency)** | **117.5 ms** | 482.7 ms | Standard chậm hơn **4.1x** |
| **Trễ trung bình (Mean Latency)** | **161.2 ms** | 455.4 ms | Standard chậm hơn **2.8x** |

#### Hiệu năng chi tiết theo phương tiện:
- **Car (Ô tô - 153 ảnh):**
  - Mô hình NANO: Tỷ lệ phát hiện **97.39%** | Độ chính xác chuẩn hóa **83.66%**
  - Mô hình STANDARD: Tỷ lệ phát hiện **98.69%** | Độ chính xác chuẩn hóa **86.93%** (+3.27%)
- **Motorbike (Xe máy - 318 ảnh):**
  - Mô hình NANO: Tỷ lệ phát hiện **100.00%** | Độ chính xác chuẩn hóa **90.25%**
  - Mô hình STANDARD: Tỷ lệ phát hiện **99.69%** | Độ chính xác chuẩn hóa **98.43%** (+8.18%)

#### Khuyến nghị lựa chọn:
- **Chọn Mô hình NANO (Mặc định):** Phù hợp với các bài toán cần xử lý luồng camera giám sát thời gian thực trực tuyến (Real-time Video Streaming) nơi cần tốc độ cao, trễ thấp (~117ms) và tiết kiệm tài nguyên phần cứng.
- **Chọn Mô hình STANDARD:** Phù hợp với các bãi đỗ xe thông minh, hệ thống soát vé, trạm thu phí tự động nơi cần độ chính xác nhận dạng tuyệt đối (lên tới **98.43%** cho xe máy) và thời gian trễ xử lý ảnh tĩnh khoảng ~480ms là hoàn toàn chấp nhận được.

*Chi tiết báo cáo và danh sách lỗi nhận diện có thể tham khảo tại tệp [data_test/model_comparison_report.md](data_test/model_comparison_report.md) và [data_test/evaluation_report.md](data_test/evaluation_report.md).*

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
