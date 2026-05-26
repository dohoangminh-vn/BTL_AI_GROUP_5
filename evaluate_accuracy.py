import os
import sys
import time
import re
import pandas as pd
import numpy as np
import cv2

# Add current directory to path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))
try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

# Levenshtein distance for CER
def levenshtein_distance(s1, s2):
    if len(s1) < len(s2):
        return levenshtein_distance(s2, s1)
    if len(s2) == 0:
        return len(s1)
    
    previous_row = range(len(s2) + 1)
    for i, c1 in enumerate(s1):
        current_row = [i + 1]
        for j, c2 in enumerate(s2):
            insertions = previous_row[j + 1] + 1
            deletions = current_row[j] + 1
            substitutions = previous_row[j] + (c1 != c2)
            current_row.append(min(insertions, deletions, substitutions))
        previous_row = current_row
        
    return previous_row[-1]

def clean_plate(plate_str):
    if not plate_str or not isinstance(plate_str, str):
        return ""
    # Remove everything except letters and digits, convert to uppercase
    return re.sub(r'[^A-Za-z0-9]', '', plate_str).upper()

def evaluate():
    csv_path = os.path.join("data_test", "plates_info_labels.csv")
    img_dir = os.path.join("data_test", "bien_so_xe")
    
    if not os.path.exists(csv_path):
        print(f"Error: CSV file not found at {csv_path}")
        return
        
    df = pd.read_csv(csv_path)
    print(f"Loaded {len(df)} samples from {csv_path}")
    
    # Import model
    print("Loading models (YOLO LP detector & YOLO OCR)...")
    try:
        from backend.core.lp_detector import detect_from_image
    except Exception as e:
        print(f"Error importing backend.core.lp_detector: {e}")
        return

    results = []
    
    total = len(df)
    for idx, row in df.iterrows():
        img_name = row['image_name']
        vehicle_type = row['vehicle_type']
        gt_plate = str(row['license_plate'])
        
        img_path = os.path.join(img_dir, img_name)
        if not os.path.exists(img_path):
            print(f"Warning: Image not found at {img_path}")
            continue
            
        # Read image
        img = cv2.imread(img_path)
        if img is None:
            print(f"Warning: Could not read image {img_path}")
            continue
            
        start_time = time.perf_counter()
        try:
            pred_res = detect_from_image(img)
            latency = time.perf_counter() - start_time
            pred_plate = pred_res.get("license_plate")
            detected = pred_res.get("bbox") is not None or pred_plate is not None
        except Exception as e:
            print(f"Error processing image {img_name}: {e}")
            pred_plate = None
            detected = False
            latency = 0.0
            
        # Clean strings for match comparison
        clean_gt = clean_plate(gt_plate)
        clean_pred = clean_plate(pred_plate)
        
        # Compare
        is_strict_match = (gt_plate.strip() == (pred_plate or "").strip())
        is_clean_match = (clean_gt == clean_pred) and (clean_gt != "")
        
        # Calculate CER
        if len(clean_gt) > 0:
            char_errors = levenshtein_distance(clean_gt, clean_pred)
            cer = char_errors / len(clean_gt)
        else:
            char_errors = len(clean_pred)
            cer = 1.0 if char_errors > 0 else 0.0
            
        results.append({
            "image_name": img_name,
            "vehicle_type": vehicle_type,
            "gt_plate": gt_plate,
            "pred_plate": pred_plate,
            "clean_gt": clean_gt,
            "clean_pred": clean_pred,
            "detected": detected,
            "strict_match": is_strict_match,
            "clean_match": is_clean_match,
            "char_errors": char_errors,
            "cer": cer,
            "latency": latency
        })
        
        if (idx + 1) % 50 == 0 or (idx + 1) == total:
            print(f"Processed {idx + 1}/{total} images...")
            
    # Compute metrics
    res_df = pd.DataFrame(results)
    if res_df.empty:
        print("No results processed.")
        return
        
    def get_metrics_for_df(sub_df):
        total_count = len(sub_df)
        detected_count = sub_df['detected'].sum()
        strict_matches = sub_df['strict_match'].sum()
        clean_matches = sub_df['clean_match'].sum()
        avg_cer = sub_df['cer'].mean()
        avg_latency = sub_df['latency'].mean()
        median_latency = sub_df['latency'].median()
        p95_latency = np.percentile(sub_df['latency'], 95)
        
        return {
            "total": total_count,
            "detected": detected_count,
            "detection_rate": detected_count / total_count if total_count > 0 else 0,
            "strict_matches": strict_matches,
            "strict_accuracy": strict_matches / total_count if total_count > 0 else 0,
            "clean_matches": clean_matches,
            "clean_accuracy": clean_matches / total_count if total_count > 0 else 0,
            "avg_cer": avg_cer,
            "avg_latency": avg_latency,
            "median_latency": median_latency,
            "p95_latency": p95_latency
        }
        
    overall_metrics = get_metrics_for_df(res_df)
    
    vehicle_breakdown = {}
    for v_type in res_df['vehicle_type'].unique():
        v_df = res_df[res_df['vehicle_type'] == v_type]
        vehicle_breakdown[v_type] = get_metrics_for_df(v_df)
        
    # Write report
    report_path = os.path.join("data_test", "evaluation_report.md")
    
    # Save predictions as csv for reference
    predictions_csv_path = os.path.join("data_test", "evaluation_predictions.csv")
    res_df.to_csv(predictions_csv_path, index=False)
    print(f"Saved detailed predictions to {predictions_csv_path}")

    # Build markdown report
    md_content = []
    md_content.append("# Báo cáo đánh giá hiệu năng mô hình (License Plate Evaluation Report)\n")
    md_content.append(f"Ngày đánh giá: {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
    
    md_content.append("## 1. Kết quả tổng quan\n")
    md_content.append("| Chỉ số | Giá trị |")
    md_content.append("| --- | --- |")
    md_content.append(f"| **Tổng số mẫu ảnh kiểm thử** | {overall_metrics['total']} |")
    md_content.append(f"| **Tỷ lệ phát hiện biển số (Recall)** | {overall_metrics['detection_rate']*100:.2f}% ({overall_metrics['detected']}/{overall_metrics['total']}) |")
    md_content.append(f"| **Độ chính xác chuẩn hóa (Cleaned Accuracy)** | {overall_metrics['clean_accuracy']*100:.2f}% ({overall_metrics['clean_matches']}/{overall_metrics['total']}) |")
    md_content.append(f"| **Độ chính xác tuyệt đối (Strict Accuracy)** | {overall_metrics['strict_accuracy']*100:.2f}% ({overall_metrics['strict_matches']}/{overall_metrics['total']}) |")
    md_content.append(f"| **Tỷ lệ lỗi ký tự trung bình (Mean CER)** | {overall_metrics['avg_cer']*100:.2f}% |")
    md_content.append(f"| **Thời gian xử lý trung bình** | {overall_metrics['avg_latency']*1000:.1f} ms |")
    md_content.append(f"| **Thời gian xử lý trung vị (Median)** | {overall_metrics['median_latency']*1000:.1f} ms |")
    md_content.append(f"| **Thời gian xử lý phân vị 95 (P95)** | {overall_metrics['p95_latency']*1000:.1f} ms |")
    md_content.append("\n")
    
    md_content.append("## 2. Kết quả theo loại phương tiện\n")
    md_content.append("| Loại xe | Số lượng | Tỷ lệ phát hiện | Độ chính xác chuẩn hóa | Độ chính xác tuyệt đối | Mean CER | Trễ trung bình |")
    md_content.append("| --- | --- | --- | --- | --- | --- | --- |")
    for v_type, metrics in vehicle_breakdown.items():
        md_content.append(
            f"| {v_type} | {metrics['total']} | {metrics['detection_rate']*100:.2f}% | {metrics['clean_accuracy']*100:.2f}% | {metrics['strict_accuracy']*100:.2f}% | {metrics['avg_cer']*100:.2f}% | {metrics['avg_latency']*1000:.1f} ms |"
        )
    md_content.append("\n")
    
    # Analyze errors
    errors_df = res_df[~res_df['clean_match']]
    md_content.append(f"## 3. Phân tích các trường hợp lỗi (Tổng số: {len(errors_df)} lỗi nhận diện)\n")
    md_content.append("Dưới đây là các trường hợp nhận diện không khớp (hoặc phát hiện sai) để tiện theo dõi và tinh chỉnh:\n")
    md_content.append("| Ảnh | Loại xe | Thực tế (GT) | Dự đoán (Pred) | Khoảng cách CER | Trạng thái |")
    md_content.append("| --- | --- | --- | --- | --- | --- |")
    
    # Show up to 100 sample errors sorted by CER descending
    sample_errors = errors_df.sort_values(by="cer", ascending=False).head(100)
    for _, err_row in sample_errors.iterrows():
        status = "Không phát hiện biển" if not err_row['detected'] else "Sai ký tự"
        pred_disp = err_row['pred_plate'] if err_row['pred_plate'] else "N/A"
        md_content.append(
            f"| `{err_row['image_name']}` | {err_row['vehicle_type']} | `{err_row['gt_plate']}` | `{pred_disp}` | {err_row['cer']*100:.1f}% | {status} |"
        )
    
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("\n".join(md_content))
        
    print(f"\n==========================================")
    print(f"BÁO CÁO ĐÁNH GIÁ MÔ HÌNH:")
    print(f"Tổng số ảnh: {overall_metrics['total']}")
    print(f"Tỷ lệ phát hiện: {overall_metrics['detection_rate']*100:.2f}%")
    print(f"Độ chính xác chuẩn hóa: {overall_metrics['clean_accuracy']*100:.2f}%")
    print(f"Độ chính xác tuyệt đối: {overall_metrics['strict_accuracy']*100:.2f}%")
    print(f"Mean CER: {overall_metrics['avg_cer']*100:.2f}%")
    print(f"Thời gian xử lý TB: {overall_metrics['avg_latency']*1000:.1f} ms")
    print(f"Báo cáo chi tiết đã được ghi ra tệp: {report_path}")
    print(f"==========================================\n")

if __name__ == "__main__":
    evaluate()
