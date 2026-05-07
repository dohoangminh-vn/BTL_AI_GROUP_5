# 📘 Hướng dẫn Cài đặt & Chạy Dự án
## Hệ thống Nhận diện Biển số xe & Kiểm tra Thông tin Chủ xe (YOLOv5)

> **Môn:** Thực hành phát triển hệ thống trí tuệ nhân tạo (2025-2026)  
> **Nhóm:** 05

---

## 📋 Mục lục

1. [Yêu cầu hệ thống](#-1-yêu-cầu-hệ-thống)
2. [Kiến trúc tổng quan](#-2-kiến-trúc-tổng-quan)
3. [Cài đặt nhanh (Chỉ 3 bước)](#-3-cài-đặt-nhanh-chỉ-3-bước)
4. [Giải thích chi tiết từng Service](#-4-giải-thích-chi-tiết-từng-service)
5. [Truy cập các giao diện](#-5-truy-cập-các-giao-diện)
6. [Cấu hình biến môi trường](#-6-cấu-hình-biến-môi-trường)
7. [Các lệnh thường dùng](#-7-các-lệnh-thường-dùng)
8. [Xử lý sự cố (Troubleshooting)](#-8-xử-lý-sự-cố-troubleshooting)

---

## 🖥 1. Yêu cầu hệ thống

Trước khi bắt đầu, hãy đảm bảo máy tính của bạn đã cài đặt:

| Phần mềm         | Phiên bản tối thiểu | Link tải                                        |
|-------------------|----------------------|-------------------------------------------------|
| **Docker Desktop**| 4.x trở lên         | https://www.docker.com/products/docker-desktop/ |
| **Git**           | 2.x trở lên         | https://git-scm.com/downloads                  |

> ⚠️ **Quan trọng:** Sau khi cài Docker Desktop, hãy mở ứng dụng lên và đợi cho đến khi biểu tượng Docker ở khay hệ thống chuyển sang màu xanh (trạng thái "Running"). Nếu Docker chưa chạy, lệnh `docker-compose` sẽ báo lỗi.

---

## 🏗 2. Kiến trúc tổng quan

Dự án sử dụng **Docker Compose** để quản lý **9 dịch vụ (services)** chạy song song, giao tiếp với nhau qua mạng nội bộ `btl_network`:

```
                        ┌─────────────────────────────────────────────┐
                        │              NGINX (Port 80)                │
                        │         Load Balancer / Reverse Proxy       │
                        └─────┬───────────────────────┬───────────────┘
                              │                       │
                    /api/*    │                 /*    │
                              ▼                       ▼
                 ┌────────────────────┐   ┌────────────────────┐
                 │  BACKEND (FastAPI) │   │  FRONTEND (React)  │
                 │     Port 8000      │   │     Port 5173      │
                 └──┬───┬───┬───┬────┘   └────────────────────┘
                    │   │   │   │
          ┌─────┬──┘   │   │   └──┬─────────┐
          ▼     ▼      ▼   ▼      ▼         ▼
       ┌──────┐┌─────┐┌─────┐┌───────┐┌──────────┐
       │Postgr││MinIO││Redis││Qdrant ││Prometheus│
       │ SQL  ││     ││     ││VectorDB││          │
       │:5432 ││:9000││:6379││:6333  ││:9090     │
       └──────┘└─────┘└─────┘└───────┘└────┬─────┘
                                           │
                                     ┌─────▼─────┐
                                     │  Grafana   │
                                     │   :3000    │
                                     └───────────┘
```

---

## 🚀 3. Cài đặt nhanh (Chỉ 3 bước)

### Bước 1: Clone dự án

```bash
git clone https://github.com/dom587316/BTL_AI_GROUP_5.git
cd BTL_AI_GROUP_5
```

### Bước 2: Tạo file biến môi trường

Sao chép file mẫu và chỉnh sửa nếu muốn (hoặc giữ nguyên giá trị mặc định):

```bash
# Windows (PowerShell)
copy .env.example .env

# Linux / macOS
cp .env.example .env
```

> 💡 **Lưu ý:** Nếu bạn không tạo file `.env`, hệ thống vẫn chạy bình thường với các giá trị mặc định đã được cài sẵn trong `docker-compose.yml`.

### Bước 3: Khởi chạy toàn bộ hệ thống

```bash
docker-compose up -d --build
```

**Giải thích lệnh:**
- `docker-compose up` : Khởi động tất cả các dịch vụ được định nghĩa trong `docker-compose.yml`
- `-d` (detach) : Chạy ở chế độ nền, không chiếm terminal
- `--build` : Tự động build lại Docker image cho backend và frontend nếu code có thay đổi

⏳ **Lần đầu chạy** sẽ mất khoảng **5-15 phút** để tải Docker images và cài đặt dependencies. Các lần sau sẽ rất nhanh (~10 giây) nhờ cache.

Kiểm tra tất cả containers đang chạy:
```bash
docker ps
```

Bạn sẽ thấy 9 containers với trạng thái `Up`:
```
CONTAINER ID   IMAGE                      STATUS                   PORTS                    NAMES
xxxx           nginx:alpine               Up X minutes             0.0.0.0:80->80/tcp       btl_nginx
xxxx           btl_ai_group_5-backend     Up X minutes             0.0.0.0:8000->8000/tcp   btl_backend
xxxx           btl_ai_group_5-frontend    Up X minutes             5173/tcp                 btl_frontend
xxxx           postgres:15-alpine         Up X minutes (healthy)   0.0.0.0:5432->5432/tcp   btl_postgres
xxxx           minio/minio:latest         Up X minutes (healthy)   0.0.0.0:9000-9001->...   btl_minio
xxxx           redis:7-alpine             Up X minutes (healthy)   0.0.0.0:6379->6379/tcp   btl_redis
xxxx           qdrant/qdrant              Up X minutes             0.0.0.0:6333->6333/tcp   btl_qdrant
xxxx           prom/prometheus            Up X minutes             0.0.0.0:9090->9090/tcp   btl_prometheus
xxxx           grafana/grafana            Up X minutes             0.0.0.0:3000->3000/tcp   btl_grafana
```

---

## 📦 4. Giải thích chi tiết từng Service

### 4.1. 🌐 Nginx — Load Balancer (Cổng 80)

**Vai trò:** Là "cổng chính" duy nhất mà người dùng truy cập. Nginx nhận tất cả request từ trình duyệt và phân phối (route) đến đúng dịch vụ bên trong.

**Cách hoạt động:**
| Request URL          | Được chuyển đến        | Mục đích                        |
|----------------------|------------------------|----------------------------------|
| `http://localhost/`  | Frontend (React)       | Giao diện người dùng            |
| `http://localhost/api/*` | Backend (FastAPI)  | Gọi API nhận diện biển số, quản lý chủ xe |
| `http://localhost/metrics` | Backend `/metrics` | Prometheus thu thập chỉ số      |

**File cấu hình:** `nginx/nginx.conf`

---

### 4.2. ⚛️ Frontend — Giao diện người dùng (React + Vite)

**Vai trò:** Cung cấp 2 giao diện chính:

- **User Dashboard (Trang chủ `/`):** Dành cho nhân viên trực cổng. Hiển thị luồng camera trực tiếp (live feed), kết quả nhận diện biển số xe và thông tin chủ xe tương ứng.
- **Admin Dashboard (`/admin`):** Dành cho quản trị viên. Xem lịch sử xe ra vào, tìm kiếm, quản lý thông tin chủ xe.

**Công nghệ:** React 18 + Vite + TailwindCSS + Lucide Icons  
**File cấu hình build:** `frontend/Dockerfile`

---

### 4.3. 🧠 Backend — Lõi xử lý AI (FastAPI + YOLOv5)

**Vai trò:** Đây là "bộ não" của hệ thống. Backend tiếp nhận ảnh từ Frontend, chạy mô hình YOLOv5 để phát hiện biển số, đọc ký tự (OCR), rồi tra cứu thông tin chủ xe trong cơ sở dữ liệu.

**Các API endpoint chính:**
| Method | Endpoint            | Chức năng                           |
|--------|---------------------|-------------------------------------|
| POST   | `/api/detect`       | Gửi ảnh, nhận lại kết quả nhận diện biển số |
| GET    | `/api/owners`       | Lấy danh sách chủ xe                |
| GET    | `/health`           | Kiểm tra trạng thái Backend         |
| GET    | `/metrics`          | Xuất chỉ số cho Prometheus          |
| GET    | `/docs`             | Swagger UI — Tài liệu API tự động  |

**Công nghệ:** Python 3.10 + FastAPI + YOLOv5 + PyTorch (CPU)  
**File cấu hình build:** `backend/Dockerfile`

---

### 4.4. 🐘 PostgreSQL — Cơ sở dữ liệu quan hệ (SQL Database)

**Vai trò:** Lưu trữ dữ liệu có cấu trúc:
- **Bảng `owners`:** Thông tin chủ xe (họ tên, biển số, SĐT, địa chỉ, loại xe)
- **Bảng `history`:** Lịch sử xe ra vào cổng (biển số, thời gian, độ tin cậy, ảnh)

**File khởi tạo:** `database/init.sql` — Tự động tạo bảng và thêm dữ liệu mẫu khi container chạy lần đầu.

---

### 4.5. 📁 MinIO — Kho lưu trữ đối tượng (Object Storage)

**Vai trò:** Lưu trữ file hình ảnh gốc của xe và ảnh biển số xe đã cắt (crop). Tương tự như Amazon S3 nhưng chạy nội bộ (self-hosted).

**Tại sao cần MinIO?** Thay vì lưu ảnh vào ổ cứng thông thường, MinIO cung cấp:
- URL trực tiếp để truy cập ảnh từ Frontend
- Backup và quản lý phiên bản ảnh
- Phù hợp với kiến trúc microservices

**Giao diện quản lý:** `http://localhost:9001` (đăng nhập bằng `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD`)

---

### 4.6. ⚡ Redis — Hàng đợi xử lý (Message Queue)

**Vai trò:** Đóng vai trò làm lớp đệm hàng đợi (Message Queue) và cache. Khi nhiều xe đi qua cổng cùng lúc, các yêu cầu nhận diện sẽ được đẩy vào hàng đợi Redis để xử lý tuần tự dưới nền (background worker), tránh làm treo hệ thống.

**Tại sao cần Redis?** Nếu 10 xe đến cùng lúc, API sẽ không bị quá tải mà Redis sẽ xếp hàng xử lý từng ảnh một.

---

### 4.7. 🔍 Qdrant — Cơ sở dữ liệu Vector (Vector Database)

**Vai trò:** Lưu trữ các vector đặc trưng (embeddings) của biển số xe. Hỗ trợ tìm kiếm gần đúng (fuzzy search) — ví dụ khi OCR đọc sai 1 ký tự, hệ thống vẫn có thể gợi ý biển số đúng.

**Dashboard:** `http://localhost:6333/dashboard`

---

### 4.8. 📊 Prometheus — Giám sát hệ thống (Monitoring)

**Vai trò:** Tự động thu thập (scrape) các chỉ số từ Backend mỗi 15 giây:
- Số lượng request API
- Thời gian phản hồi (latency)
- Tỷ lệ lỗi
- Tải CPU, RAM

**File cấu hình:** `prometheus/prometheus.yml`  
**Dashboard:** `http://localhost:9090`

---

### 4.9. 📈 Grafana — Trực quan hóa Dashboard

**Vai trò:** Kết nối với Prometheus và PostgreSQL để vẽ các biểu đồ thống kê trực quan:
- Lượng xe ra vào theo giờ
- Tỷ lệ xe cư dân / người lạ
- Hiệu suất API Backend

**Dashboard:** `http://localhost:3000`  
**Đăng nhập lần đầu:** Tài khoản `admin` / Mật khẩu `admin` (Grafana sẽ yêu cầu đổi mật khẩu)

---

## 🌍 5. Truy cập các giao diện

Sau khi chạy `docker-compose up -d --build` thành công, mở trình duyệt và truy cập:

| Dịch vụ                    | URL                          | Ghi chú                          |
|----------------------------|------------------------------|-----------------------------------|
| 🏠 **Giao diện chính**     | http://localhost              | Qua Nginx, hiển thị User UI      |
| 👤 **Admin Panel**         | http://localhost/admin        | Quản lý chủ xe, lịch sử          |
| 📄 **API Docs (Swagger)**  | http://localhost:8000/docs    | Tài liệu API tự động, test trực tiếp |
| 📁 **MinIO Console**       | http://localhost:9001         | Quản lý file ảnh                  |
| 📊 **Prometheus**          | http://localhost:9090         | Xem metrics thô                   |
| 📈 **Grafana**             | http://localhost:3000         | Biểu đồ dashboard (admin/admin)   |
| 🔍 **Qdrant Dashboard**    | http://localhost:6333/dashboard | Quản lý Vector DB               |

---

## ⚙ 6. Cấu hình biến môi trường

File `.env` cho phép bạn tùy chỉnh thông số của hệ thống mà không cần sửa code. Tạo file `.env` từ mẫu:

```bash
copy .env.example .env
```

Nội dung file `.env`:

```env
# ========== PostgreSQL ==========
POSTGRES_DB=license_plate_db      # Tên database
POSTGRES_USER=admin               # Tên đăng nhập database
POSTGRES_PASSWORD=your_password   # Mật khẩu database
POSTGRES_PORT=5432                # Cổng kết nối PostgreSQL

# ========== MinIO ==========
MINIO_ROOT_USER=minioadmin            # Tên đăng nhập MinIO
MINIO_ROOT_PASSWORD=your_minio_pass   # Mật khẩu MinIO
MINIO_PORT=9000                       # Cổng API MinIO
MINIO_CONSOLE_PORT=9001               # Cổng giao diện quản lý MinIO

# ========== Redis ==========
REDIS_PORT=6379                   # Cổng kết nối Redis
```

> 💡 Nếu bạn không tạo file `.env`, hệ thống sẽ sử dụng giá trị mặc định (database: `btl_db`, user: `admin`, password: `admin123`).

---

## 🛠 7. Các lệnh thường dùng

### Khởi động / Dừng hệ thống

```bash
# Khởi động tất cả (build lại nếu code thay đổi)
docker-compose up -d --build

# Khởi động tất cả (không build lại, dùng image cũ)
docker-compose up -d

# Dừng tất cả containers (giữ dữ liệu)
docker-compose stop

# Dừng và XÓA tất cả containers (giữ dữ liệu volumes)
docker-compose down

# Dừng và XÓA tất cả, KỂ CẢ dữ liệu (reset hoàn toàn)
docker-compose down -v
```

### Xem logs

```bash
# Xem log tất cả services
docker-compose logs

# Xem log theo thời gian thực của 1 service cụ thể
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f nginx

# Xem 50 dòng log cuối cùng
docker-compose logs --tail=50 backend
```

### Khởi động lại 1 service cụ thể

```bash
# Ví dụ: chỉ restart backend khi sửa code
docker-compose up -d --build backend

# Restart frontend
docker-compose up -d --build frontend
```

### Truy cập vào bên trong container

```bash
# Vào shell của backend container
docker exec -it btl_backend bash

# Truy cập PostgreSQL bằng psql
docker exec -it btl_postgres psql -U admin -d btl_db

# Kiểm tra Redis
docker exec -it btl_redis redis-cli ping
```

---

## 🔧 8. Xử lý sự cố (Troubleshooting)

### ❌ Lỗi: "port is already allocated"

Một ứng dụng khác đang chiếm cổng. Cách sửa:
```bash
# Kiểm tra cổng 80 đang bị chiếm bởi ai (Windows)
netstat -ano | findstr :80

# Hoặc đổi cổng trong .env hoặc docker-compose.yml
```

### ❌ Lỗi: Container restart liên tục

Kiểm tra log để xem nguyên nhân:
```bash
docker-compose logs backend
```

### ❌ Lỗi: "database does not exist"

Database chưa được khởi tạo. Xóa volume và chạy lại:
```bash
docker-compose down -v
docker-compose up -d --build
```

### ❌ Lỗi: Frontend hiển thị trắng

Kiểm tra xem Nginx và Frontend đều đang chạy:
```bash
docker ps | findstr "nginx\|frontend"
docker-compose logs frontend
```

### ❌ Docker Desktop không chạy

Đảm bảo Docker Desktop đã được mở và biểu tượng ở khay hệ thống hiển thị **xanh lá** (Running). Nếu chưa, hãy mở Docker Desktop và đợi khoảng 30 giây.

---

## 📂 Cấu trúc thư mục dự án

```
BTL_AI_GROUP_5/
├── backend/                    # Mã nguồn Backend (FastAPI)
│   ├── api/routes/             # Các endpoint API (detect, owners)
│   ├── core/                   # Cấu hình core
│   ├── db/                     # Kết nối database
│   ├── services/               # Logic nghiệp vụ
│   ├── main.py                 # Entry point của Backend
│   ├── worker.py               # Background worker (Redis queue)
│   └── Dockerfile              # Docker build cho Backend
│
├── frontend/                   # Mã nguồn Frontend (React)
│   ├── src/
│   │   ├── pages/
│   │   │   ├── UserDashboard.jsx   # Giao diện trực cổng
│   │   │   └── AdminDashboard.jsx  # Giao diện quản trị
│   │   ├── App.jsx             # Routing chính
│   │   └── main.jsx            # Entry point
│   └── Dockerfile              # Docker build cho Frontend
│
├── database/
│   └── init.sql                # Script khởi tạo database
│
├── nginx/
│   └── nginx.conf              # Cấu hình Load Balancer
│
├── prometheus/
│   └── prometheus.yml          # Cấu hình giám sát
│
├── model/                      # Trọng số mô hình YOLOv5
├── yolov5/                     # Mã nguồn YOLOv5
├── function/                   # Các hàm tiện ích (OCR, rotate...)
├── training/                   # Notebook huấn luyện mô hình
│
├── docker-compose.yml          # ⭐ File chính để chạy toàn bộ hệ thống
├── .env.example                # Mẫu biến môi trường
├── requirements.txt            # Dependencies cho AI/ML
├── requirements_backend.txt    # Dependencies cho Backend API
└── README.md                   # Tài liệu dự án
```

---

> **✨ Tóm lại:** Bạn chỉ cần cài Docker Desktop, clone repo, rồi chạy `docker-compose up -d --build`. Toàn bộ 9 dịch vụ sẽ tự động khởi chạy và kết nối với nhau. Mở `http://localhost` để sử dụng!
