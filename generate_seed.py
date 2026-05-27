import csv
import random

# Seed for reproducibility
random.seed(42)

FAMILY_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
MIDDLE_NAMES_MALE = ['Văn', 'Đức', 'Hữu', 'Minh', 'Thành', 'Quang', 'Khánh', 'Quốc', 'Mạnh', 'Tuấn']
MIDDLE_NAMES_FEMALE = ['Thị', 'Ngọc', 'Hồng', 'Hương', 'Mai', 'Thảo', 'Thanh', 'Như', 'Thu', 'Kim']
GIVEN_NAMES_MALE = ['An', 'Bình', 'Cường', 'Dũng', 'Hải', 'Minh', 'Nam', 'Phúc', 'Quang', 'Sơn', 'Tuấn', 'Tùng', 'Đạt', 'Lâm', 'Bách', 'Hùng', 'Kiên', 'Hoàng']
GIVEN_NAMES_FEMALE = ['Anh', 'Châu', 'Hương', 'Linh', 'Lan', 'Mai', 'Ngọc', 'Phương', 'Thảo', 'Trang', 'Vân', 'Vy', 'Yến', 'Hà', 'Trinh', 'Giang', 'Nhi', 'Hạnh']

ADDRESSES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Cần Thơ', 'Bình Dương', 'Đồng Nai', 'Hải Phòng', 'Quảng Ninh', 'Khánh Hòa', 'Lâm Đồng', 'Nghệ An', 'Thanh Hóa', 'Bắc Ninh', 'Hải Dương']
PHONE_PREFIXES = ['090', '091', '098', '097', '096', '032', '035', '070', '077', '085', '081', '082', '083', '084', '088', '089']

def generate_vietnamese_name():
    is_male = random.choice([True, False])
    family = random.choice(FAMILY_NAMES)
    if is_male:
        middle = random.choice(MIDDLE_NAMES_MALE)
        given = random.choice(GIVEN_NAMES_MALE)
    else:
        middle = random.choice(MIDDLE_NAMES_FEMALE)
        given = random.choice(GIVEN_NAMES_FEMALE)
    return f"{family} {middle} {given}"

def generate_phone():
    prefix = random.choice(PHONE_PREFIXES)
    suffix = "".join([str(random.randint(0, 9)) for _ in range(7)])
    return f"{prefix}{suffix}"

def generate_address():
    return random.choice(ADDRESSES)

def main():
    seen_plates = set()
    records = []

    with open("data_test/plates_info_labels.csv", mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            raw_plate = row["license_plate"]
            clean = "".join([c.upper() for c in raw_plate if c.isalnum()])
            if not clean:
                continue
            if clean in seen_plates:
                continue
            seen_plates.add(clean)
            
            name = generate_vietnamese_name()
            phone = generate_phone()
            address = generate_address()
            vtype = row["vehicle_type"].strip().lower()
            if vtype not in ["car", "motorbike"]:
                vtype = "car"
                
            records.append((name, clean, phone, address, vtype))

    print(f"Read {len(records)} unique plates from CSV.")

    with open("seed_owners.sql", mode="w", encoding="utf-8") as f:
        f.write("INSERT INTO owners (full_name, license_plate, phone, address, vehicle_type) VALUES\n")
        lines = []
        for r in records:
            name_esc = r[0].replace("'", "''")
            addr_esc = r[3].replace("'", "''")
            lines.append(f"    ('{name_esc}', '{r[1]}', '{r[2]}', '{addr_esc}', '{r[4]}')")
        f.write(",\n".join(lines))
        f.write("\nON CONFLICT (license_plate) DO NOTHING;\n")

    print("Successfully generated seed_owners.sql")

if __name__ == "__main__":
    main()
