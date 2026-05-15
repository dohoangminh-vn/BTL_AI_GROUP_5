import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, Car, Clock, Image as ImageIcon, Play, RefreshCw, ShieldCheck, StopCircle, Upload, User, Video } from 'lucide-react';

const API_BASE = '/api';

export default function UserDashboard() {
  const [mode, setMode] = useState('upload');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [detection, setDetection] = useState(null);
  const [loading, setLoading] = useState(false);
  const [jobStatus, setJobStatus] = useState(null);
  const [error, setError] = useState(null);
  const [recentHistory, setRecentHistory] = useState([]);
  const [autoDetect, setAutoDetect] = useState(false);
  const [autoScanning, setAutoScanning] = useState(false);
  const [lastDetectedAt, setLastDetectedAt] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);
  const autoIntervalRef = useRef(null);
  const isDetectingRef = useRef(false);

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_BASE}/history?limit=5`);
      if (res.ok) {
        const data = await res.json();
        setRecentHistory(data.history || []);
      }
    } catch {
      setRecentHistory([]);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setDetection(null);
    setJobStatus(null);
    setError(null);
  };

  const waitForJobResult = async (jobId) => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const res = await fetch(`${API_BASE}/detect/status/${jobId}`);
      if (!res.ok) throw new Error(`Không kiểm tra được trạng thái job: ${res.status}`);

      const data = await res.json();
      setJobStatus({ id: jobId, status: data.status });

      if (data.status === 'done') return data.result;
      if (data.status === 'failed') throw new Error(data.error || 'Job nhận diện thất bại');

      await new Promise((resolve) => setTimeout(resolve, 300));
    }

    throw new Error('Quá thời gian chờ xử lý job nhận diện');
  };

  const resizeImageBlob = (blob, maxPx = 640) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        c.toBlob(resolve, 'image/jpeg', 0.85);
      };
      img.src = URL.createObjectURL(blob);
    });

  const handleDetect = async () => {
    if (!selectedFile && mode === 'upload') return;
    setLoading(true);
    setError(null);
    setDetection(null);
    setJobStatus(null);

    try {
      let fileToSend = selectedFile;

      if (mode === 'camera' && videoRef.current) {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        const rawBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
        setPreviewUrl(canvas.toDataURL('image/jpeg'));
        const resized = await resizeImageBlob(rawBlob, 640);
        fileToSend = new File([resized], 'camera_capture.jpg', { type: 'image/jpeg' });

        // Camera: dùng sync để không qua Redis queue — nhanh hơn ~0.5-1s
        const formData = new FormData();
        formData.append('file', fileToSend);
        const res = await fetch(`${API_BASE}/detect`, { method: 'POST', body: formData });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || `Server error: ${res.status}`);
        }
        const result = await res.json();
        setDetection(result);
        fetchHistory();
        return;
      }

      // Upload mode: resize rồi dùng async queue để demo Redis
      const rawBlob = fileToSend.slice(0, fileToSend.size, fileToSend.type);
      const resized = await resizeImageBlob(rawBlob, 1280);
      fileToSend = new File([resized], fileToSend.name, { type: 'image/jpeg' });

      const formData = new FormData();
      formData.append('file', fileToSend);
      const res = await fetch(`${API_BASE}/detect/async`, { method: 'POST', body: formData });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error: ${res.status}`);
      }

      const queuedJob = await res.json();
      setJobStatus({ id: queuedJob.job_id, status: queuedJob.status });
      const result = await waitForJobResult(queuedJob.job_id);
      setDetection(result);
      fetchHistory();
    } catch (err) {
      setError(err.message || 'Có lỗi xảy ra khi nhận diện');
    } finally {
      setLoading(false);
    }
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setError('Không thể truy cập camera. Vui lòng cấp quyền camera cho trình duyệt.');
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (mode === 'camera') startCamera();
    else stopCamera();
    return () => stopCamera();
  }, [mode, stopCamera]);

  const resetState = () => {
    setAutoDetect(false);
    setAutoScanning(false);
    setLastDetectedAt(null);
    setSelectedFile(null);
    setPreviewUrl(null);
    setDetection(null);
    setJobStatus(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAutoCapture = useCallback(async () => {
    if (isDetectingRef.current || !videoRef.current || !streamRef.current) return;
    isDetectingRef.current = true;
    setAutoScanning(true);
    try {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      const rawBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
      const resized = await resizeImageBlob(rawBlob, 640);
      const fileToSend = new File([resized], 'camera_capture.jpg', { type: 'image/jpeg' });

      const formData = new FormData();
      formData.append('file', fileToSend);
      const res = await fetch(`${API_BASE}/detect`, { method: 'POST', body: formData });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error: ${res.status}`);
      }
      const result = await res.json();
      // Cập nhật kết quả tại chỗ — không xóa kết quả cũ trước khi có kết quả mới
      setDetection(result);
      setLastDetectedAt(new Date());
      setError(null);
      fetchHistory();
    } catch (err) {
      // Lỗi chỉ hiện nhỏ, không xóa kết quả đang hiển thị
      setError(err.message || 'Lỗi khi quét tự động');
    } finally {
      setAutoScanning(false);
      isDetectingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!autoDetect || mode !== 'camera') {
      if (autoIntervalRef.current) {
        clearInterval(autoIntervalRef.current);
        autoIntervalRef.current = null;
      }
      return;
    }
    autoIntervalRef.current = setInterval(handleAutoCapture, 2000);
    return () => {
      clearInterval(autoIntervalRef.current);
      autoIntervalRef.current = null;
    };
  }, [autoDetect, mode, handleAutoCapture]);

  const detectButtonLabel = (() => {
    if (!loading) return mode === 'camera' ? 'Chụp và nhận diện' : 'Nhận diện biển số';
    if (jobStatus?.status === 'queued') return 'Đang xếp hàng...';
    if (jobStatus?.status === 'processing') return 'Worker đang xử lý...';
    return 'Đang gửi job...';
  })();

  const bboxStyle = (() => {
    if (!detection?.bbox || !detection?.image_size) return null;
    const [x, y, w, h] = detection.bbox;
    const [imgW, imgH] = detection.image_size;
    return {
      left: `${(x / imgW) * 100}%`,
      top: `${(y / imgH) * 100}%`,
      width: `${(w / imgW) * 100}%`,
      height: `${(h / imgH) * 100}%`,
    };
  })();

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
      <div className="lg:col-span-2 flex flex-col gap-4">
        <div className="flex gap-2">
          <button onClick={() => { setMode('upload'); resetState(); }} className={`flex-1 py-3 rounded-lg flex items-center justify-center gap-2 font-medium ${mode === 'upload' ? 'bg-cyan-500 text-white' : 'glass text-slate-300 hover:text-white'}`}>
            <Upload size={20} /> Upload ảnh
          </button>
          <button onClick={() => { setMode('camera'); resetState(); }} className={`flex-1 py-3 rounded-lg flex items-center justify-center gap-2 font-medium ${mode === 'camera' ? 'bg-cyan-500 text-white' : 'glass text-slate-300 hover:text-white'}`}>
            <Video size={20} /> Camera trực tiếp
          </button>
        </div>

        <div className="glass-card p-4 flex-1 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              {mode === 'upload' ? <><ImageIcon className="text-cyan-400" /> Tải ảnh để nhận diện</> : <><Camera className="text-cyan-400" /> Camera trực tiếp</>}
            </h2>
            {mode === 'camera' && (
            <div className="flex items-center gap-2">
              {autoDetect && <span className="text-xs text-red-400 animate-pulse font-semibold">AUTO</span>}
              <span className="text-sm text-red-400">LIVE</span>
            </div>
          )}
          </div>

          {mode === 'upload' ? (
            <div className="flex-1 flex flex-col">
              {!previewUrl ? (
                <label htmlFor="file-upload" className="flex-1 border-2 border-dashed border-slate-600 rounded-lg flex flex-col items-center justify-center cursor-pointer hover:border-cyan-400 hover:bg-cyan-400/5 transition-all min-h-[350px]">
                  <Upload size={48} className="text-slate-500 mb-4" />
                  <p className="text-slate-300 text-lg font-medium">Kéo thả ảnh vào đây</p>
                  <p className="text-slate-500 text-sm mt-1">hoặc click để chọn file JPG, PNG, WebP</p>
                  <input ref={fileInputRef} id="file-upload" type="file" accept="image/jpeg,image/png,image/webp,image/jpg" className="hidden" onChange={handleFileSelect} />
                </label>
              ) : (
                <div className="flex-1 flex flex-col">
                  <div className="flex-1 bg-black rounded-lg overflow-hidden relative min-h-[350px] flex items-center justify-center">
                    <img src={previewUrl} alt="Preview" className="w-full h-full object-contain" />
                    {bboxStyle && <div className="absolute border-2 border-cyan-400 bg-cyan-400/10" style={bboxStyle} />}
                  </div>
                  <div className="flex gap-3 mt-4">
                    <button onClick={resetState} className="flex-1 py-3 rounded-lg glass hover:bg-white/20 font-medium flex items-center justify-center gap-2">
                      <RefreshCw size={18} /> Chọn ảnh khác
                    </button>
                    <button onClick={handleDetect} disabled={loading} className="flex-1 py-3 rounded-lg bg-cyan-500 text-white font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                      {loading ? <><RefreshCw size={18} className="animate-spin" /> {detectButtonLabel}</> : <><Car size={18} /> {detectButtonLabel}</>}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col">
              <div className="flex-1 bg-black rounded-lg overflow-hidden relative min-h-[350px]">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
              </div>
              <div className="flex gap-2 mt-4">
                <button onClick={handleDetect} disabled={loading || autoDetect} className="flex-1 py-3 rounded-lg bg-cyan-500 text-white font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading ? <><RefreshCw size={18} className="animate-spin" /> {detectButtonLabel}</> : <><Camera size={18} /> {detectButtonLabel}</>}
                </button>
                <button
                  onClick={() => setAutoDetect((v) => !v)}
                  className={`px-4 py-3 rounded-lg font-bold flex items-center gap-2 ${autoDetect ? 'bg-red-500 text-white' : 'bg-slate-700 text-slate-200 hover:bg-slate-600'}`}
                >
                  {autoDetect ? <><StopCircle size={18} /> Dừng</> : <><Play size={18} /> Tự động</>}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <div className="glass-card p-4 flex-1 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2"><Car className="text-blue-400" /> Kết quả nhận diện</h2>
            {autoDetect && (
              <div className="flex items-center gap-2">
                {autoScanning
                  ? <span className="text-xs text-cyan-400 animate-pulse font-semibold flex items-center gap-1"><RefreshCw size={12} className="animate-spin" /> Đang quét...</span>
                  : <span className="text-xs text-green-400 font-semibold">Chờ frame...</span>
                }
              </div>
            )}
          </div>
          {error && !autoDetect && <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-4 text-red-300 text-sm">{error}</div>}
          {error && autoDetect && <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 mb-3 text-red-300 text-xs">{error}</div>}
          {jobStatus && !detection && !error && (
            <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-4 mb-4 text-cyan-200 text-sm">
              Job {jobStatus.id.slice(0, 8)}: {jobStatus.status}
            </div>
          )}

          {!detection && autoDetect && (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-3">
              <RefreshCw size={36} className="opacity-40 animate-spin" />
              <p className="text-center text-sm">Đang quét lần đầu...</p>
            </div>
          )}

          {detection ? (
            <div className="flex-1 flex flex-col gap-4">
              <div className="bg-slate-800/50 p-6 rounded-lg border border-slate-700 text-center relative">
                {lastDetectedAt && (
                  <p className="text-slate-500 text-xs absolute top-2 right-3">
                    {lastDetectedAt.toLocaleTimeString('vi-VN')}
                  </p>
                )}
                <p className="text-slate-400 text-sm uppercase mb-2">Biển số phát hiện</p>
                {detection.found ? (
                  <>
                    <h3 className="text-3xl font-mono font-bold text-white tracking-widest">{detection.license_plate}</h3>
                    <p className="text-cyan-400 mt-2 text-sm">Độ tin cậy: {(detection.confidence * 100).toFixed(1)}%</p>
                  </>
                ) : (
                  <p className="text-amber-400 text-lg">Không phát hiện biển số</p>
                )}
              </div>

              {detection.found && (
                <div className="bg-slate-800/50 p-6 rounded-lg border border-slate-700 flex-1">
                  <h4 className="text-lg font-medium mb-4 pb-2 border-b border-slate-700">Thông tin chủ xe</h4>
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <User className="text-slate-400" />
                      <div>
                        <p className="text-sm text-slate-400">Họ và tên</p>
                        <p className="font-medium text-lg">{detection.owner?.full_name || 'Không rõ'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      {detection.status === 'known' ? <ShieldCheck className="text-green-400" /> : <AlertTriangle className="text-amber-400" />}
                      <div>
                        <p className="text-sm text-slate-400">Trạng thái</p>
                        <p className={detection.status === 'known' ? 'text-green-400 font-medium' : 'text-amber-400 font-medium'}>
                          {detection.status === 'known' ? 'Chủ xe đã đăng ký' : 'Biển số chưa có trong hệ thống'}
                        </p>
                      </div>
                    </div>
                    {detection.owner?.phone && <p className="text-sm text-slate-300">SĐT: {detection.owner.phone}</p>}
                  </div>

                  {!detection.owner && detection.suggestions?.length > 0 && (
                    <div className="mt-5 pt-4 border-t border-slate-700">
                      <p className="text-sm text-slate-400 mb-3">Gợi ý gần đúng từ Vector DB</p>
                      <div className="space-y-2">
                        {detection.suggestions.map((suggestion) => (
                          <div key={suggestion.owner_id} className="rounded-lg bg-cyan-500/10 border border-cyan-500/20 p-3">
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-mono font-semibold text-cyan-200">{suggestion.license_plate}</span>
                              <span className="text-xs text-cyan-300">{(suggestion.score * 100).toFixed(1)}%</span>
                            </div>
                            <p className="text-sm text-slate-200 mt-1">{suggestion.full_name}</p>
                            <p className="text-xs text-slate-400 mt-1">Sai khác {suggestion.plate_distance} ký tự</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : !autoDetect ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-3">
              <Car size={48} className="opacity-30" />
              <p className="text-center">Chọn ảnh hoặc bật camera rồi bấm nhận diện.</p>
            </div>
          ) : null}
        </div>

        {recentHistory.length > 0 && (
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-slate-400 uppercase mb-3 flex items-center gap-2"><Clock size={14} /> Lịch sử gần đây</h3>
            <div className="space-y-2">
              {recentHistory.map((item) => (
                <div key={item.id} className="flex justify-between items-center py-2 px-3 rounded-lg bg-slate-800/30 text-sm">
                  <span className="font-mono font-medium">{item.license_plate}</span>
                  <span className={item.status === 'known' ? 'text-green-400' : 'text-amber-400'}>
                    {item.status === 'known' ? 'Đã đăng ký' : 'Người lạ'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
