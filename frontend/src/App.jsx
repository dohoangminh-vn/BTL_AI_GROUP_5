import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import UserDashboard from './pages/UserDashboard';
import AdminDashboard from './pages/AdminDashboard';
import { Camera, LayoutDashboard } from 'lucide-react';

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen flex flex-col">
        <nav className="glass sticky top-0 z-50 flex justify-between items-center px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-blue-500 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Camera size={20} className="text-white" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-400 to-blue-400">
              VN PlateAI
            </h1>
          </div>
          <div className="flex gap-4">
            <Link to="/" className="px-4 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-2">
              <Camera size={18} />
              <span>Live Monitor</span>
            </Link>
            <Link to="/admin" className="px-4 py-2 rounded-lg hover:bg-white/10 transition-colors flex items-center gap-2">
              <LayoutDashboard size={18} />
              <span>Admin Panel</span>
            </Link>
          </div>
        </nav>
        <main className="flex-1 p-6">
          <Routes>
            <Route path="/" element={<UserDashboard />} />
            <Route path="/admin" element={<AdminDashboard />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
