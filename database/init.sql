-- Cấu hình múi giờ GMT+7 mặc định cho database
ALTER DATABASE btl_db SET timezone TO 'Asia/Ho_Chi_Minh';

CREATE TABLE IF NOT EXISTS owners (
    id              SERIAL PRIMARY KEY,
    full_name       VARCHAR(100) NOT NULL,
    license_plate   VARCHAR(20)  NOT NULL UNIQUE,
    phone           VARCHAR(15),
    address         TEXT,
    vehicle_type    VARCHAR(20)  DEFAULT 'car',
    created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS history (
    id              SERIAL PRIMARY KEY,
    license_plate   VARCHAR(20)  NOT NULL,
    owner_id        INTEGER      REFERENCES owners(id) ON DELETE SET NULL,
    image_path      TEXT,
    confidence      FLOAT,
    status          VARCHAR(20)  DEFAULT 'stranger',
    vehicle_type    VARCHAR(20),
    detected_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_history_license_plate ON history(license_plate);
CREATE INDEX IF NOT EXISTS idx_history_detected_at   ON history(detected_at);
CREATE INDEX IF NOT EXISTS idx_owners_license_plate  ON owners(license_plate);

INSERT INTO owners (full_name, license_plate, phone, address, vehicle_type) VALUES
    ('Nguyễn Văn An',   '51A12345', '0901234567', 'Hà Nội', 'car'),
    ('Trần Thị Bình',   '29B67890', '0912345678', 'Hà Nội', 'car'),
    ('Lê Hoàng Cường',  '30E11122', '0923456789', 'Hà Nội', 'motorbike')
ON CONFLICT (license_plate) DO NOTHING;
