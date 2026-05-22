import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Camera, LayoutDashboard, MonitorPlay } from 'lucide-react';
import AdminDashboard from './pages/AdminDashboard';
import LiveMonitor from './pages/LiveMonitor';
import UserDashboard from './pages/UserDashboard';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <nav className="glass sticky top-0 z-50 flex flex-wrap justify-between items-center gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-500 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Camera size={20} className="text-white" />
            </div>
            <h1 className="text-xl font-bold text-white">VN PlateAI</h1>
          </div>
          <div className="flex gap-2">
            <Link to="/" className="px-4 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-2">
              <Camera size={18} />
              <span>Nhận diện</span>
            </Link>
            <Link to="/live" className="px-4 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-2">
              <MonitorPlay size={18} />
              <span>Giám sát</span>
            </Link>
            <Link to="/admin" className="px-4 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-2">
              <LayoutDashboard size={18} />
              <span>Quản trị</span>
            </Link>
          </div>
        </nav>
        <main className="flex-1 p-4 md:p-6">
          <Routes>
            <Route path="/" element={<UserDashboard />} />
            <Route path="/live" element={<LiveMonitor />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
