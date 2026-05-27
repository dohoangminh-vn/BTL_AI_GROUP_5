import re

def clean_plate(plate: str) -> str:
    """
    Chuẩn hóa biển số xe bằng cách:
    1. Chuyển sang chữ in hoa.
    2. Loại bỏ tất cả khoảng trắng, dấu gạch ngang, dấu chấm.
    """
    if not plate or not isinstance(plate, str):
        return ""
    return re.sub(r"[^0-9A-Z]", "", plate.upper())

def format_plate(plate: str, vehicle_type: str = None) -> str:
    """
    Định dạng biển số xe Việt Nam theo mẫu chuẩn:
    - 5 số: <Mã tỉnh><Sê-ri>-<3 số đầu>.<2 số cuối> (VD: 30D-666.66, 29AG-777.77, 29Y3-036.58)
    - 4 số: <Mã tỉnh><Sê-ri>-<4 số liền nhau> (VD: 60B6-8888, 43A1-8650)
    """
    if not plate or not isinstance(plate, str):
        return ""
    
    # 1. Giữ nguyên cấu trúc nếu có chứa ký tự phân cách trong chuỗi đầu vào thô
    raw = plate.strip().upper()
    split_char = None
    if "-" in raw:
        split_char = "-"
    elif " " in raw:
        split_char = " "
        
    if split_char:
        parts = [re.sub(r"[^0-9A-Z]", "", p) for p in raw.split(split_char)]
        if len(parts) == 2 and len(parts[0]) >= 3 and len(parts[1]) >= 3:
            part1, part2 = parts[0], parts[1]
            province = part1[0:2]
            series = part1[2:]
            
            if len(part2) == 5:
                number = f"{part2[0:3]}.{part2[3:5]}"
            else:
                number = part2
            return f"{province}{series}-{number}"
            
    # 2. Xử lý chuỗi đã chuẩn hóa (hoặc khi không tìm thấy ký hiệu phân tách rõ ràng)
    clean = clean_plate(raw)
    if len(clean) < 7 or len(clean) > 9 or not clean[0:2].isdigit():
        return clean
        
    province = clean[0:2]
    rest = clean[2:]
    
    # Biển 7 số (Mẫu rất cũ, ít gặp): XX-Y-XXXX
    if len(clean) == 7:
        series = rest[0]
        number = rest[1:]
        return f"{province}{series}-{number}"
        
    # Biển 9 số (Chắc chắn là biển 5 số): XX-YY-XXX.XX
    if len(clean) == 9:
        series = rest[0:2]
        number = f"{rest[2:5]}.{rest[5:7]}"
        return f"{province}{series}-{number}"
        
    # Biển 8 số (Có thể là biển 4 số mẫu cũ hoặc biển 5 số xe ô tô):
    # - Nếu biết vehicle_type là car: luôn định dạng dạng 5 số (XX-Y-XXX.XX)
    # - Nếu biết vehicle_type là motorbike: luôn định dạng dạng 4 số (XX-YY-XXXX)
    # - Nếu chưa biết, dùng heuristic:
    if vehicle_type == "car":
        series = rest[0]
        number = f"{rest[1:4]}.{rest[4:6]}"
        return f"{province}{series}-{number}"
    elif vehicle_type == "motorbike":
        series = rest[0:2]
        number = rest[2:]
        return f"{province}{series}-{number}"
        
    # Heuristic mặc định khi không truyền vehicle_type:
    # Nếu ký tự thứ 4 (rest[1]) là chữ cái (VD: 29LD1234): Chắc chắn là biển 4 số có sê-ri 2 chữ cái.
    if rest[1].isalpha():
        series = rest[0:2]
        number = rest[2:]
        return f"{province}{series}-{number}"
    
    # Nếu ký tự thứ 4 là chữ số '0': Chắc chắn số 0 này thuộc về dãy số (chỉ số của sê-ri xe máy chạy từ 1-9).
    # Do đó, đây là biển ô tô 5 số: XX-Y-0XX.XX
    if rest[1] == "0":
        series = rest[0]
        number = f"{rest[1:4]}.{rest[4:6]}"
        return f"{province}{series}-{number}"
        
    # Các trường hợp khác: Mặc định theo dạng 4 số (phổ biến hơn cho biển 8 ký tự trong tệp kiểm thử xe máy)
    series = rest[0:2]
    number = rest[2:]
    return f"{province}{series}-{number}"
