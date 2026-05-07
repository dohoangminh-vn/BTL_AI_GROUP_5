import { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, Upload, Image as ImageIcon, Car, User, AlertTriangle, ShieldCheck, Clock, RefreshCw, Video } from 'lucide-react';

const API_BASE = '/api';

export default function UserDashboard() {
  const [mode, setMode] = useState('upload'); // 'upload' | 'camera'
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [detection, setDetection] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [recentHistory, setRecentHistory] = useState([]);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  // Fetch recent history on mount
  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch(`${API_BASE}/history?limit=5`);
      if (res.ok) {
        const data = await res.json();
        setRecentHistory(data.history || []);
      }
    } catch (e) { /* silently fail */ }
  };

  // Handle file selection
  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setDetection(null);
    setError(null);
  };

  // Upload and detect
  const handleDetect = async () => {
    if (!selectedFile && mode === 'upload') return;
    setLoading(true);
    setError(null);
    setDetection(null);

    try {
      let fileToSend = selectedFile;

      // If camera mode, capture frame
      if (mode === 'camera' && videoRef.current) {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
        fileToSend = new File([blob], 'camera_capture.jpg', { type: 'image/jpeg' });
        setPreviewUrl(canvas.toDataURL('image/jpeg'));
      }

      const formData = new FormData();
      formData.append('file', fileToSend);

      const res = await fetch(`${API_BASE}/detect`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server error: ${res.status}`);
      }

      const data = await res.json();
      setDetection(data);
      fetchHistory(); // Refresh history after detection
    } catch (err) {
      setError(err.message || 'Có lỗi xảy ra khi nhận diện');
    } finally {
      setLoading(false);
    }
  };

  // Camera controls
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } 
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      setError('Không thể truy cập camera. Vui lòng cấp quyền camera cho trình duyệt.');
    }
  };

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (mode === 'camera') {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [mode, stopCamera]);

  const resetState = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setDetection(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
      {/* Left Panel: Input */}
      <div className="lg:col-span-2 flex flex-col gap-4">
        {/* Mode Selector */}
        <div className="flex gap-2">
          <button
            onClick={() => { setMode('upload'); resetState(); }}
            className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${
              mode === 'upload' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/30' 
                : 'glass text-slate-300 hover:text-white'
            }`}
          >
            <Upload size={20} /> Upload Ảnh
          </button>
          <button
            onClick={() => { setMode('camera'); resetState(); }}
            className={`flex-1 py-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all ${
              mode === 'camera' 
                ? 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-lg shadow-cyan-500/30' 
                : 'glass text-slate-300 hover:text-white'
            }`}
          >
            <Video size={20} /> Camera trực tiếp
          </button>
        </div>

        {/* Main Content Area */}
        <div className="glass-card p-4 flex-1 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              {mode === 'upload' ? (
                <><ImageIcon className="text-cyan-400" /> Tải ảnh lên để nhận diện</>
              ) : (
                <><Camera className="text-cyan-400" /> Camera trực tiếp</>
              )}
            </h2>
            {mode === 'camera' && (
              <div className="flex items-center gap-2">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                </span>
                <span className="text-sm text-red-400">LIVE</span>
              </div>
            )}
          </div>

          {/* Upload Mode */}
          {mode === 'upload' && (
            <div className="flex-1 flex flex-col">
              {!previewUrl ? (
                <label 
                  htmlFor="file-upload"
                  className="flex-1 border-2 border-dashed border-slate-600 rounded-xl flex flex-col items-center justify-center cursor-pointer hover:border-cyan-400 hover:bg-cyan-400/5 transition-all min-h-[350px]"
                >
                  <Upload size={48} className="text-slate-500 mb-4" />
                  <p className="text-slate-400 text-lg font-medium">Kéo thả ảnh vào đây</p>
                  <p className="text-slate-500 text-sm mt-1">hoặc click để chọn file (JPG, PNG, WebP)</p>
                  <input
                    ref={fileInputRef}
                    id="file-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/jpg"
                    className="hidden"
                    onChange={handleFileSelect}
                  />
                </label>
              ) : (
                <div className="flex-1 flex flex-col">
                  <div className="flex-1 bg-black rounded-xl overflow-hidden relative min-h-[350px] flex items-center justify-center">
                    <img src={previewUrl} alt="Preview" className="max-h-full max-w-full object-contain" />
                    {detection?.bbox && (
                      <div className="absolute border-2 border-cyan-400 bg-cyan-400/10 shadow-[0_0_15px_rgba(34,211,238,0.5)]"
                        style={{
                          left: `${detection.bbox[0]}%`,
                          top: `${detection.bbox[1]}%`,
                          width: `${detection.bbox[2] - detection.bbox[0]}%`,
                          height: `${detection.bbox[3] - detection.bbox[1]}%`,
                        }}
                      />
                    )}
                  </div>
                  <div className="flex gap-3 mt-4">
                    <button onClick={resetState} className="flex-1 py-3 rounded-lg glass hover:bg-white/20 transition-all font-medium flex items-center justify-center gap-2">
                      <RefreshCw size={18} /> Chọn ảnh khác
                    </button>
                    <button 
                      onClick={handleDetect} 
                      disabled={loading}
                      className="flex-1 py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-bold hover:shadow-lg hover:shadow-cyan-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <><RefreshCw size={18} className="animate-spin" /> Đang xử lý...</>
                      ) : (
                        <><Car size={18} /> Nhận diện biển số</>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Camera Mode */}
          {mode === 'camera' && (
            <div className="flex-1 flex flex-col">
              <div className="flex-1 bg-black rounded-xl overflow-hidden relative min-h-[350px]">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 to-transparent pointer-events-none" />
              </div>
              <button 
                onClick={handleDetect} 
                disabled={loading}
                className="mt-4 py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-bold hover:shadow-lg hover:shadow-cyan-500/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {loading ? (
                  <><RefreshCw size={18} className="animate-spin" /> Đang xử lý...</>
                ) : (
                  <><Camera size={18} /> Chụp & Nhận diện</>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Panel: Results */}
      <div className="flex flex-col gap-4">
        {/* Detection Result */}
        <div className="glass-card p-4 flex-1 flex flex-col">
          <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
            <Car className="text-blue-400" /> Kết quả nhận diện
          </h2>
          
          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-4">
              <p className="text-red-400 text-sm">{error}</p>
            </div>
          )}

          {detection ? (
            <div className="flex-1 flex flex-col gap-4">
              <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700 text-center">
                <p className="text-slate-400 text-sm uppercase tracking-wider mb-2">Biển số phát hiện</p>
                {detection.found ? (
                  <>
                    <h3 className="text-4xl font-mono font-bold text-white tracking-widest">{detection.license_plate}</h3>
                    <p className="text-cyan-400 mt-2 text-sm">Độ tin cậy: {(detection.confidence * 100).toFixed(1)}%</p>
                  </>
                ) : (
                  <p className="text-amber-400 text-lg">Không phát hiện biển số</p>
                )}
              </div>

              {detection.found && (
                <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700 flex-1">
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
                      {detection.status === 'known' ? (
                        <ShieldCheck className="text-green-400" />
                      ) : (
                        <AlertTriangle className="text-amber-400" />
                      )}
                      <div>
                        <p className="text-sm text-slate-400">Trạng thái</p>
                        <p className={`font-medium ${detection.status === 'known' ? 'text-green-400' : 'text-amber-400'}`}>
                          {detection.status === 'known' ? '✅ Cư dân' : '⚠️ Người lạ'}
                        </p>
                      </div>
                    </div>
                    {detection.owner?.phone && (
                      <div className="flex items-center gap-3">
                        <Clock className="text-slate-400" />
                        <div>
                          <p className="text-sm text-slate-400">Số điện thoại</p>
                          <p className="font-medium">{detection.owner.phone}</p>
                        </div>
                      </div>
                    )}
                    <div className="mt-4 pt-4 border-t border-slate-700">
                      <button className={`w-full py-3 rounded-lg font-bold transition-all ${
                        detection.status === 'known' 
                          ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30' 
                          : 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                      }`}>
                        {detection.status === 'known' ? '🚪 MỞ CỔNG' : '🔍 YÊU CẦU XÁC MINH'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-3">
              <Car size={48} className="opacity-30" />
              <p className="text-center">Chọn ảnh hoặc bật camera<br/>rồi bấm "Nhận diện" để bắt đầu</p>
            </div>
          )}
        </div>

        {/* Recent History */}
        {recentHistory.length > 0 && (
          <div className="glass-card p-4">
            <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Clock size={14} /> Lịch sử gần đây
            </h3>
            <div className="space-y-2">
              {recentHistory.slice(0, 5).map((item, i) => (
                <div key={i} className="flex justify-between items-center py-2 px-3 rounded-lg bg-slate-800/30 text-sm">
                  <span className="font-mono font-medium">{item.license_plate}</span>
                  <span className={`px-2 py-0.5 rounded-full text-xs ${
                    item.status === 'known' ? 'bg-green-500/10 text-green-400' : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    {item.status === 'known' ? 'Cư dân' : 'Người lạ'}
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
