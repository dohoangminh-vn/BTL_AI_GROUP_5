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
    detected_at     TIMESTAMP    DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_history_license_plate ON history(license_plate);
CREATE INDEX IF NOT EXISTS idx_history_detected_at   ON history(detected_at);
CREATE INDEX IF NOT EXISTS idx_owners_license_plate  ON owners(license_plate);

INSERT INTO owners (full_name, license_plate, phone, address, vehicle_type) VALUES
    (N'Nguyễn Văn An',   '51A-123.45', '0901234567', N'Hà Nội', 'car'),
    (N'Trần Thị Bình',   '29B-678.90', '0912345678', N'Hà Nội', 'car'),
    (N'Lê Hoàng Cường',  '30E-111.22', '0923456789', N'Hà Nội', 'motorbike')
ON CONFLICT (license_plate) DO NOTHING;
