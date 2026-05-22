#!/bin/bash
# Script sao lưu dữ liệu tự động cho dự án VN PlateAI
# Hỗ trợ sao lưu: PostgreSQL, MinIO (Object Storage) và Qdrant (Vector DB)

# Cấu hình
BACKUP_DIR="./backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
DB_CONTAINER="btl_postgres"
MINIO_CONTAINER="btl_minio"
QDRANT_CONTAINER="btl_qdrant"

DB_USER="admin"
DB_NAME="btl_db"

echo "=== Bắt đầu sao lưu dữ liệu (${TIMESTAMP}) ==="

# Tạo thư mục lưu trữ backup
mkdir -p "${BACKUP_DIR}"

# 1. Sao lưu PostgreSQL
echo "[1/3] Đang sao lưu PostgreSQL..."
docker exec -t "${DB_CONTAINER}" pg_dump -U "${DB_USER}" "${DB_NAME}" > "${BACKUP_DIR}/postgres_${TIMESTAMP}.sql"
if [ $? -eq 0 ]; then
    echo " -> Thành công: ${BACKUP_DIR}/postgres_${TIMESTAMP}.sql"
else
    echo " -> [LỖI] Không thể sao lưu PostgreSQL!"
fi

# 2. Sao lưu MinIO (Ảnh đã lưu)
echo "[2/3] Đang sao lưu MinIO..."
docker exec -t "${MINIO_CONTAINER}" tar czf - -C / data > "${BACKUP_DIR}/minio_${TIMESTAMP}.tar.gz" 2>/dev/null
if [ $? -eq 0 ]; then
    echo " -> Thành công: ${BACKUP_DIR}/minio_${TIMESTAMP}.tar.gz"
else
    echo " -> [LỖI] Không thể sao lưu MinIO!"
fi

# 3. Sao lưu Qdrant (Vector Database)
echo "[3/3] Đang sao lưu Qdrant..."
docker exec -t "${QDRANT_CONTAINER}" tar czf - -C /qdrant storage > "${BACKUP_DIR}/qdrant_${TIMESTAMP}.tar.gz" 2>/dev/null
if [ $? -eq 0 ]; then
    echo " -> Thành công: ${BACKUP_DIR}/qdrant_${TIMESTAMP}.tar.gz"
else
    echo " -> [LỖI] Không thể sao lưu Qdrant!"
fi

# 4. Dọn dẹp bản sao lưu cũ (Xóa bản sao lưu cũ hơn 7 ngày)
echo "=== Dọn dẹp bản sao lưu cũ hơn 7 ngày ==="
find "${BACKUP_DIR}" -type file -mtime +7 -name "*.sql" -exec rm -f {} \;
find "${BACKUP_DIR}" -type file -mtime +7 -name "*.tar.gz" -exec rm -f {} \;
echo " -> Xong."

echo "=== Hoàn thành toàn bộ quá trình sao lưu! ==="
