import { useState, useEffect } from 'react';
import { Camera, Car, User, AlertTriangle, ShieldCheck } from 'lucide-react';

export default function UserDashboard() {
  const [latestDetection, setLatestDetection] = useState(null);
  
  // Dummy data for visual representation
  useEffect(() => {
    const timer = setInterval(() => {
      setLatestDetection({
        plate: `30A-${Math.floor(10000 + Math.random() * 90000)}`,
        owner: Math.random() > 0.3 ? "Nguyễn Văn A" : "Unknown",
        type: Math.random() > 0.5 ? "Resident" : "Guest",
        confidence: (85 + Math.random() * 14).toFixed(1),
        time: new Date().toLocaleTimeString()
      });
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-full">
      {/* Live Camera Feed */}
      <div className="lg:col-span-2 glass-card p-4 flex flex-col">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <Camera className="text-cyan-400" /> Live Feed - Gate 1
          </h2>
          <div className="flex items-center gap-2">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
            </span>
            <span className="text-sm text-red-400">REC</span>
          </div>
        </div>
        <div className="flex-1 bg-black rounded-xl overflow-hidden relative min-h-[400px] border border-slate-700 flex items-center justify-center">
          {/* Placeholder for actual webcam feed */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900 to-transparent z-10 pointer-events-none" />
          <p className="text-slate-500 font-mono z-0">Waiting for video stream...</p>
          
          {/* Bounding box mock */}
          {latestDetection && (
             <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-48 h-24 border-2 border-cyan-400 bg-cyan-400/10 z-20 flex items-end justify-center pb-1 shadow-[0_0_15px_rgba(34,211,238,0.5)]">
               <div className="bg-cyan-400 text-black font-bold px-2 py-0.5 text-sm mb-[-24px]">
                 {latestDetection.plate}
               </div>
             </div>
          )}
        </div>
      </div>

      {/* Detection Results */}
      <div className="glass-card p-4 flex flex-col">
        <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
          <Car className="text-blue-400" /> Detection Result
        </h2>
        
        {latestDetection ? (
          <div className="flex-1 flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="bg-slate-800/50 p-6 rounded-xl border border-slate-700 text-center">
              <p className="text-slate-400 text-sm uppercase tracking-wider mb-2">Detected Plate</p>
              <h3 className="text-4xl font-mono font-bold text-white tracking-widest">{latestDetection.plate}</h3>
              <p className="text-cyan-400 mt-2 text-sm">Confidence: {latestDetection.confidence}%</p>
            </div>

            <div className="flex-1 bg-slate-800/50 p-6 rounded-xl border border-slate-700">
              <h4 className="text-lg font-medium mb-4 pb-2 border-b border-slate-700">Owner Information</h4>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <User className="text-slate-400" />
                  <div>
                    <p className="text-sm text-slate-400">Name</p>
                    <p className="font-medium text-lg">{latestDetection.owner}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {latestDetection.type === 'Resident' ? (
                    <ShieldCheck className="text-green-400" />
                  ) : (
                    <AlertTriangle className="text-amber-400" />
                  )}
                  <div>
                    <p className="text-sm text-slate-400">Status</p>
                    <p className={`font-medium ${latestDetection.type === 'Resident' ? 'text-green-400' : 'text-amber-400'}`}>
                      {latestDetection.type}
                    </p>
                  </div>
                </div>
                <div className="mt-6 pt-4 border-t border-slate-700">
                  <button className={`w-full py-3 rounded-lg font-bold transition-all ${
                    latestDetection.type === 'Resident' 
                      ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30' 
                      : 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                  }`}>
                    {latestDetection.type === 'Resident' ? 'OPEN GATE' : 'REQUIRE VERIFICATION'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-500">
            Waiting for detection...
          </div>
        )}
      </div>
    </div>
  );
}
