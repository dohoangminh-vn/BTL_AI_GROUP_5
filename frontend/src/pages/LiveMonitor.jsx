import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, Camera, Car, MonitorPlay, Radio, RefreshCw, Settings, ShieldCheck, Square, User, Volume2, VolumeX, Wifi, WifiOff, Pencil, Check, X, DoorOpen } from 'lucide-react';

const API = '/api';

export default function LiveMonitor() {
  // ── State ──────────────────────────────────────────────────────────
  const [source, setSource] = useState('webcam');       // webcam | ipcam
  const [ipcamUrl, setIpcamUrl] = useState('/app/video/test.mp4');
  const [streaming, setStreaming] = useState(false);
  const [autoMode, setAutoMode] = useState(true);
  const [fps, setFps] = useState(5);
  const [confThreshold, setConfThreshold] = useState(0.8);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const [currentDetection, setCurrentDetection] = useState(null);
  const [detectionFeed, setDetectionFeed] = useState([]);
  const [frameStats, setFrameStats] = useState({ fps: 0, latency: 0 });
  const [ipcamStatus, setIpcamStatus] = useState({ running: false });
  const [ipcamFrame, setIpcamFrame] = useState(null);

  // Manual edit
  const [editingPlate, setEditingPlate] = useState(null);
  const [editText, setEditText] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayRef = useRef(null);
  const streamRef = useRef(null);
  const intervalRef = useRef(null);
  const wsRef = useRef(null);
  const alertAudioRef = useRef(null);
  const frameCountRef = useRef(0);
  const fpsTimerRef = useRef(Date.now());

  // ── WebSocket ──────────────────────────────────────────────────────
  const connectWs = useCallback(() => {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/ws/detections`);
    ws.onopen = () => console.log('[WS] connected');
    ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.type === 'detection' || data.type === 'stream_detection') {
          setCurrentDetection(data);
          setDetectionFeed(prev => [data, ...prev].slice(0, 50));
          if (soundEnabled && data.status === 'stranger') {
            alertAudioRef.current?.play().catch(() => {});
          }
        }
      } catch {}
    };
    ws.onclose = () => setTimeout(connectWs, 3000);
    ws.onerror = () => ws.close();
    wsRef.current = ws;
  }, [soundEnabled]);

  useEffect(() => {
    connectWs();
    return () => wsRef.current?.close();
  }, [connectWs]);

  useEffect(() => {
    const id = setTimeout(() => {
      fetch(`${API}/stream/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confidence_threshold: confThreshold }),
      }).catch(() => {});
    }, 250);
    return () => clearTimeout(id);
  }, [confThreshold]);

  // ── Webcam ─────────────────────────────────────────────────────────
  const startWebcam = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      alert('Không thể truy cập camera');
    }
  };

  const stopWebcam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  }, []);

  const inFlightRef = useRef(false);

  // ── Frame sending loop (webcam mode) ───────────────────────────────
  // Uses recursive setTimeout + inFlight guard to prevent request queue buildup.
  const startFrameLoop = useCallback(() => {
    if (intervalRef.current) return;

    const sendFrame = async () => {
      if (!videoRef.current || videoRef.current.readyState < 2 || inFlightRef.current) {
        intervalRef.current = setTimeout(sendFrame, 1000 / fps);
        return;
      }

      const canvas = canvasRef.current;
      const video = videoRef.current;
      const maxPx = 1280;
      const scale = Math.min(1, maxPx / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.round(video.videoWidth * scale);
      const h = Math.round(video.videoHeight * scale);

      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(video, 0, 0, w, h);

      const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.7));
      if (!blob) {
        intervalRef.current = setTimeout(sendFrame, 1000 / fps);
        return;
      }

      inFlightRef.current = true;
      const t0 = performance.now();
      try {
        const fd = new FormData();
        fd.append('file', blob, 'frame.jpg');
        const res = await fetch(`${API}/stream/frame`, { method: 'POST', body: fd });
        if (!res.ok) { inFlightRef.current = false; intervalRef.current = setTimeout(sendFrame, 1000 / fps); return; }
        const data = await res.json();
        const latency = Math.round(performance.now() - t0);

        // FPS counter
        frameCountRef.current++;
        const elapsed = (Date.now() - fpsTimerRef.current) / 1000;
        if (elapsed >= 1) {
          setFrameStats({ fps: Math.round(frameCountRef.current / elapsed), latency });
          frameCountRef.current = 0;
          fpsTimerRef.current = Date.now();
        }

        // Draw overlay
        drawOverlay(data, video.videoWidth, video.videoHeight);
      } catch {}
      inFlightRef.current = false;

      // Schedule next frame
      intervalRef.current = setTimeout(sendFrame, 1000 / fps);
    };

    intervalRef.current = setTimeout(sendFrame, 100);
  }, [fps]);

  const stopFrameLoop = useCallback(() => {
    if (intervalRef.current) {
      clearTimeout(intervalRef.current);
      intervalRef.current = null;
    }
    inFlightRef.current = false;
  }, []);

  // ── IP Camera controls ─────────────────────────────────────────────
  const startIpCam = async () => {
    try {
      const res = await fetch(`${API}/stream/start-ipcam`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: ipcamUrl }),
      });
      if (!res.ok) { const d = await res.json().catch(() => ({})); alert(d.detail || 'Lỗi'); return; }
      setIpcamStatus({ running: true });
    } catch { alert('Không kết nối được backend'); }
  };

  const stopIpCam = async () => {
    try {
      await fetch(`${API}/stream/stop-ipcam`, { method: 'POST' });
      setIpcamStatus({ running: false });
      setIpcamFrame(null);
    } catch {}
  };

  // Poll ipcam frame for preview
  useEffect(() => {
    if (source !== 'ipcam' || !ipcamStatus.running || !streaming) return;
    const id = setInterval(async () => {
      try {
        const res = await fetch(`${API}/stream/ipcam-frame`);
        if (res.ok) {
          const data = await res.json();
          setIpcamFrame(`data:image/jpeg;base64,${data.frame}`);
        }
      } catch {}
    }, 300);
    return () => clearInterval(id);
  }, [source, ipcamStatus.running, streaming]);

  // ── Start / Stop streaming ─────────────────────────────────────────
  const handleStart = async () => {
    setStreaming(true);
    setDetectionFeed([]);
    setCurrentDetection(null);
    if (source === 'webcam') {
      await startWebcam();
      setTimeout(() => startFrameLoop(), 500);
    } else {
      await startIpCam();
    }
  };

  const handleStop = () => {
    setStreaming(false);
    if (source === 'webcam') {
      stopFrameLoop();
      stopWebcam();
    } else {
      stopIpCam();
    }
  };

  useEffect(() => {
    return () => {
      stopFrameLoop();
      stopWebcam();
      // Always stop the IP Camera / video stream when navigating away from Live Monitor
      fetch(`${API}/stream/stop-ipcam`, { method: 'POST' }).catch(() => {});
    };
  }, [stopFrameLoop, stopWebcam]);

  // ── Draw bounding box overlay ──────────────────────────────────────
  const drawOverlay = (data, vw, vh) => {
    const oc = overlayRef.current;
    if (!oc) return;
    const ctx = oc.getContext('2d');
    oc.width = vw; oc.height = vh;
    ctx.clearRect(0, 0, vw, vh);
    if (!data.detections?.length) return;
    const d = data.detections[0];
    const [x, y, w, h] = d.bbox;
    const scaleX = vw / d.image_size[0];
    const scaleY = vh / d.image_size[1];
    const bx = x * scaleX, by = y * scaleY, bw = w * scaleX, bh = h * scaleY;
    ctx.strokeStyle = data.triggered ? '#f59e0b' : '#06b6d4';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = data.triggered ? '#f59e0b' : '#06b6d4';
    ctx.font = 'bold 16px monospace';
    const label = `${d.plate_text || '...'} ${(d.confidence * 100).toFixed(0)}%`;
    ctx.fillRect(bx, by - 24, ctx.measureText(label).width + 12, 24);
    ctx.fillStyle = '#000';
    ctx.fillText(label, bx + 6, by - 6);
  };

  // ── Manual plate edit ──────────────────────────────────────────────
  const startEdit = (item) => { setEditingPlate(item.history_id); setEditText(item.license_plate || ''); };
  const cancelEdit = () => { setEditingPlate(null); setEditText(''); };
  const saveEdit = (item) => {
    setDetectionFeed(prev => prev.map(d => d.history_id === item.history_id ? { ...d, license_plate: editText } : d));
    if (currentDetection?.history_id === item.history_id) setCurrentDetection(prev => ({ ...prev, license_plate: editText }));
    cancelEdit();
  };

  // ── Render ─────────────────────────────────────────────────────────
  const StatusBadge = ({ status }) => (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${status === 'known' ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
      {status === 'known' ? <><ShieldCheck size={12}/> Cư dân</> : <><AlertTriangle size={12}/> Người lạ</>}
    </span>
  );

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Hidden audio */}
      <audio ref={alertAudioRef} src="data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdH2LkZeLgHRtbXmFj5SSi4B0bW15hY+UkouAdG1teYWPlJKLgHRtbXmFj5SSi4B0bW15hY+UkouAdG1teYWPlJKLgHRtbQ==" preload="auto"/>

      {/* ── Top bar ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`w-3 h-3 rounded-full ${streaming ? 'bg-red-500 animate-pulse' : 'bg-slate-600'}`}/>
          <h2 className="text-2xl font-bold flex items-center gap-2"><MonitorPlay className="text-cyan-400"/> Giám sát Real-time</h2>
          {streaming && <span className="text-xs bg-red-500/20 text-red-400 px-2 py-1 rounded-full font-bold tracking-wider">● LIVE</span>}
        </div>
        <div className="flex items-center gap-2">
          {/* Auto / Manual toggle */}
          <button onClick={() => setAutoMode(!autoMode)} className={`px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 ${autoMode ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
            {autoMode ? <><Radio size={14}/> Auto</> : <><Pencil size={14}/> Manual</>}
          </button>
          <button onClick={() => setSoundEnabled(!soundEnabled)} className="p-2 rounded-lg glass hover:bg-white/20">
            {soundEnabled ? <Volume2 size={18}/> : <VolumeX size={18} className="text-slate-500"/>}
          </button>
          <button onClick={() => setShowSettings(!showSettings)} className="p-2 rounded-lg glass hover:bg-white/20">
            <Settings size={18}/>
          </button>
        </div>
      </div>

      {/* ── Settings panel ───────────────────────────────────────── */}
      {showSettings && (
        <div className="glass-card p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
          <div>
            <label className="text-slate-400 block mb-1">FPS (1-15)</label>
            <input type="range" min="1" max="15" value={fps} onChange={e => setFps(+e.target.value)} className="w-full accent-cyan-500"/>
            <span className="text-cyan-400 font-mono">{fps} fps</span>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Confidence Threshold</label>
            <input type="range" min="0.5" max="0.99" step="0.01" value={confThreshold} onChange={e => setConfThreshold(+e.target.value)} className="w-full accent-cyan-500"/>
            <span className="text-cyan-400 font-mono">{(confThreshold * 100).toFixed(0)}%</span>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Nguồn Camera</label>
            <select value={source} onChange={e => setSource(e.target.value)} disabled={streaming} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2">
              <option value="webcam">Webcam (trình duyệt)</option>
              <option value="ipcam">IP Camera / ESP32-Cam</option>
            </select>
          </div>
          {source === 'ipcam' && (
            <div className="sm:col-span-3 space-y-1">
              <label className="text-slate-400 block mb-1">URL luồng MJPEG hoặc Đường dẫn video</label>
              <input type="text" placeholder="http://192.168.1.100/stream" value={ipcamUrl} onChange={e => setIpcamUrl(e.target.value)} disabled={streaming} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 font-mono text-sm"/>
              <p className="text-[11px] text-slate-500">⚠ Mẹo: Giữ nguyên đường dẫn mặc định <code className="text-cyan-400">/app/video/test.mp4</code> để chạy thử nghiệm với tệp video có sẵn.</p>
            </div>
          )}
        </div>
      )}

      {/* ── Main content ─────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-0">

        {/* Video area (2/3) */}
        <div className="lg:col-span-2 glass-card p-4 flex flex-col">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-3">
              <h3 className="font-semibold flex items-center gap-2">
                {source === 'webcam' ? <><Camera size={18} className="text-cyan-400"/> Webcam</> : <><Wifi size={18} className="text-cyan-400"/> IP Camera</>}
              </h3>
              {streaming && <span className="text-xs text-slate-400">{frameStats.fps} fps · {frameStats.latency}ms</span>}
            </div>
            {!streaming ? (
              <button onClick={handleStart} disabled={source === 'ipcam' && !ipcamUrl} className="px-4 py-2 rounded-lg bg-cyan-500 text-white font-bold flex items-center gap-2 disabled:opacity-50 hover:bg-cyan-400 transition-colors">
                <Camera size={16}/> Bắt đầu
              </button>
            ) : (
              <button onClick={handleStop} className="px-4 py-2 rounded-lg bg-red-500 text-white font-bold flex items-center gap-2 hover:bg-red-400 transition-colors">
                <Square size={16}/> Dừng
              </button>
            )}
          </div>

          <div className="flex-1 bg-black rounded-xl overflow-hidden relative min-h-[300px] flex items-center justify-center">
            {source === 'webcam' ? (
              <>
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-contain"/>
                <canvas ref={canvasRef} className="hidden"/>
                <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" style={{objectFit:'contain'}}/>
              </>
            ) : (
              ipcamFrame ? (
                <img src={ipcamFrame} alt="IP Camera" className="w-full h-full object-contain"/>
              ) : (
                <div className="flex flex-col items-center gap-3 text-slate-500">
                  <WifiOff size={48} className="opacity-30"/>
                  <p>Nhập URL và bấm "Bắt đầu"</p>
                </div>
              )
            )}
            {!streaming && !ipcamFrame && source === 'webcam' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-500 gap-3 bg-black/50">
                <Camera size={64} className="opacity-20"/>
                <p className="text-lg">Bấm "Bắt đầu" để mở camera</p>
              </div>
            )}
          </div>
        </div>

        {/* Results area (1/3) */}
        <div className="flex flex-col gap-4 min-h-0">
          {/* Current detection */}
          <div className="glass-card p-4">
            <h3 className="font-semibold mb-3 flex items-center gap-2"><Car className="text-blue-400" size={18}/> Kết quả mới nhất</h3>
            {currentDetection ? (
              <div className="space-y-3">
                <div className="bg-slate-800/60 p-4 rounded-xl border border-slate-700 text-center">
                  <p className="text-xs text-slate-400 uppercase mb-1">Biển số</p>
                  <p className="text-2xl font-mono font-bold text-white tracking-widest">{currentDetection.license_plate || '---'}</p>
                  <p className="text-cyan-400 text-sm mt-1">Confidence: {(currentDetection.confidence * 100).toFixed(1)}%</p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={currentDetection.status}/>
                  {currentDetection.owner && <span className="text-sm text-slate-300">{currentDetection.owner.full_name}</span>}
                </div>
                {currentDetection.status === 'known' && currentDetection.owner && (
                  <div className="bg-slate-800/40 p-3 rounded-lg space-y-2 text-sm">
                    <div className="flex items-center gap-2"><User size={14} className="text-slate-400"/><span>{currentDetection.owner.full_name}</span></div>
                    {currentDetection.owner.phone && <p className="text-slate-400 ml-5">SĐT: {currentDetection.owner.phone}</p>}
                    {currentDetection.owner.address && <p className="text-slate-400 ml-5">{currentDetection.owner.address}</p>}
                    {/* Virtual gate button */}
                    <button className="w-full mt-2 py-2 rounded-lg bg-green-500/20 border border-green-500/30 text-green-400 font-bold flex items-center justify-center gap-2 hover:bg-green-500/30 transition-colors">
                      <DoorOpen size={18}/> Mở cổng
                    </button>
                  </div>
                )}
                {currentDetection.status === 'stranger' && (
                  <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-amber-300 text-sm flex items-center gap-2">
                    <AlertTriangle size={16}/> Biển số chưa đăng ký trong hệ thống
                  </div>
                )}
                {currentDetection.image_url && (
                  <img src={currentDetection.image_url} alt="capture" className="w-full rounded-lg border border-slate-700 mt-2"/>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-500 gap-2 py-8">
                <Activity size={32} className="opacity-20"/>
                <p className="text-sm">Đang chờ phát hiện biển số...</p>
              </div>
            )}
          </div>

          {/* Detection feed */}
          <div className="glass-card p-4 flex-1 flex flex-col min-h-0">
            <h3 className="font-semibold mb-3 flex items-center gap-2 text-sm text-slate-400 uppercase">
              <RefreshCw size={14}/> Lịch sử phát hiện ({detectionFeed.length})
            </h3>
            <div className="flex-1 overflow-auto space-y-2 pr-1">
              {detectionFeed.length === 0 ? (
                <p className="text-slate-600 text-sm text-center py-4">Chưa có dữ liệu</p>
              ) : detectionFeed.map((item, i) => (
                <div key={item.history_id || i} className={`flex items-center justify-between py-2 px-3 rounded-lg text-sm transition-all ${i === 0 ? 'bg-cyan-500/10 border border-cyan-500/20 animate-pulse' : 'bg-slate-800/30'}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {editingPlate === item.history_id && !autoMode ? (
                      <div className="flex items-center gap-1">
                        <input type="text" value={editText} onChange={e => setEditText(e.target.value)} className="bg-slate-900 border border-cyan-500 rounded px-2 py-0.5 font-mono text-sm w-28"/>
                        <button onClick={() => saveEdit(item)} className="text-green-400 hover:text-green-300"><Check size={14}/></button>
                        <button onClick={cancelEdit} className="text-red-400 hover:text-red-300"><X size={14}/></button>
                      </div>
                    ) : (
                      <span className="font-mono font-medium truncate cursor-pointer" onClick={() => !autoMode && startEdit(item)}
                        title={!autoMode ? 'Click để sửa' : ''}>
                        {item.license_plate || '---'}
                      </span>
                    )}
                    {!autoMode && editingPlate !== item.history_id && (
                      <button onClick={() => startEdit(item)} className="text-slate-500 hover:text-cyan-400"><Pencil size={12}/></button>
                    )}
                  </div>
                  <StatusBadge status={item.status}/>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
