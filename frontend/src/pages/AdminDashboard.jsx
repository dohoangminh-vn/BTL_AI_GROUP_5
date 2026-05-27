import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, History, Lock, LogOut, Pencil, PieChart, Plus, RefreshCw, Search, SlidersHorizontal, Trash2, Users, X } from 'lucide-react';

const API_BASE = '/api';
const emptyOwner = { full_name: '', license_plate: '', phone: '', address: '', vehicle_type: 'car' };

const VIETNAM_PROVINCES = [
  'hà nội', 'hồ chí minh', 'tp. hồ chí minh', 'tp.hồ chí minh', 'tp.hcm', 'sài gòn',
  'đà nẵng', 'hải phòng', 'cần thơ', 'an giang', 'bà rịa - vũng tàu', 'bà rịa-vũng tàu',
  'vũng tàu', 'bắc giang', 'bắc kạn', 'bạc liêu', 'bắc ninh', 'bến tre', 'bình định',
  'bình dương', 'bình phước', 'bình thuận', 'cà mau', 'cao bằng', 'đắk lắk', 'đắk nông',
  'điện biên', 'đồng nai', 'đồng tháp', 'gia lai', 'hà giang', 'hà nam', 'hà tĩnh',
  'hải dương', 'hậu giang', 'hòa bình', 'hưng yên', 'khánh hòa', 'kiên giang', 'kon tum',
  'lai châu', 'lâm đồng', 'lạng sơn', 'lào cai', 'long an', 'nam định', 'nghệ an',
  'ninh bình', 'ninh thuận', 'phú thọ', 'phú yên', 'quảng bình', 'quảng nam', 'quảng ngãi',
  'quảng ninh', 'quảng trị', 'sóc trăng', 'sơn la', 'tây ninh', 'thái bình', 'thái nguyên',
  'thanh hóa', 'thừa thiên huế', 'thừa thiên - huế', 'huế', 'tiền giang', 'trà vinh',
  'tuyên quang', 'vĩnh long', 'vĩnh phúc', 'yên bái',
];

function LoginPage({ onLogin }) {
  const [form, setForm] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Đăng nhập thất bại');
      localStorage.setItem('admin_token', data.token);
      onLogin(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center h-full min-h-[60vh]">
      <div className="glass-card p-8 w-full max-w-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center">
            <Lock size={20} className="text-cyan-400" />
          </div>
          <h2 className="text-xl font-bold">Đăng nhập Admin</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="text"
            placeholder="Tên đăng nhập"
            autoComplete="username"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500"
          />
          <input
            type="password"
            placeholder="Mật khẩu"
            autoComplete="current-password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500"
          />
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading || !form.username || !form.password}
            className="w-full py-3 rounded-lg bg-cyan-500 text-white font-bold disabled:opacity-50"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [token, setToken] = useState(() => localStorage.getItem('admin_token') || '');
  const [activeTab, setActiveTab] = useState('history');
  const [history, setHistory] = useState([]);
  const [owners, setOwners] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newOwner, setNewOwner] = useState(emptyOwner);
  const [editingOwner, setEditingOwner] = useState(null);
  const [imageModal, setImageModal] = useState(null);
  const [selectedOwnerDetail, setSelectedOwnerDetail] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [minConfidence, setMinConfidence] = useState(0);

  const authHeaders = { Authorization: `Bearer ${token}` };

  const handleUnauthorized = () => {
    localStorage.removeItem('admin_token');
    setToken('');
  };

  const parseApiError = (data, fallback) => {
    const d = data?.detail;
    if (!d) return fallback;
    if (typeof d === 'string') return d;
    if (Array.isArray(d))
      return d
        .map((e) => (e.msg ?? e.message ?? String(e)).replace(/^Value error,\s*/i, ''))
        .join('; ');
    return fallback;
  };

  const loadHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/history?limit=100`);
      if (!res.ok) throw new Error('Không tải được lịch sử');
      const data = await res.json();
      setHistory(data.history || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const loadOwners = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/owners`);
      if (!res.ok) throw new Error('Không tải được danh sách chủ xe');
      const data = await res.json();
      setOwners(data.owners || []);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token) return;
    setMessage(null);
    if (activeTab === 'history') loadHistory();
    else loadOwners();
  }, [activeTab, token]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const normQuery = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return history.filter((item) => {
      const matchesSearch = !q || 
        (item.license_plate && item.license_plate.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(normQuery)) || 
        (item.owner_name && item.owner_name.toLowerCase().includes(q)) ||
        (item.owner_phone && item.owner_phone.includes(q)) ||
        (item.owner_address && item.owner_address.toLowerCase().includes(q)) ||
        item.status?.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchesConfidence = !minConfidence || Number(item.confidence || 0) >= Number(minConfidence);
      return matchesSearch && matchesStatus && matchesConfidence;
    });
  }, [history, searchQuery, statusFilter, minConfidence]);

  const filteredOwners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return owners;
    const normQuery = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    return owners.filter((owner) => {
      const matchesText = [owner.full_name, owner.phone, owner.address, owner.vehicle_type]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(q));
      const matchesPlate = owner.license_plate && 
        (owner.license_plate.toLowerCase().includes(q) || 
         owner.license_plate.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(normQuery));
      return matchesText || matchesPlate;
    });
  }, [owners, searchQuery]);

  const historyStats = useMemo(() => {
    const byStatus = filteredHistory.reduce(
      (acc, item) => {
        const key = item.status || 'unknown';
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      { known: 0, stranger: 0, unknown: 0 },
    );

    const byDay = filteredHistory.reduce((acc, item) => {
      if (!item.detected_at) return acc;
      const day = new Date(item.detected_at).toLocaleDateString('vi-VN');
      acc[day] = (acc[day] || 0) + 1;
      return acc;
    }, {});

    const daily = Object.entries(byDay)
      .map(([day, count]) => ({ day, count }))
      .reverse()
      .slice(-7);

    return {
      total: filteredHistory.length,
      byStatus,
      daily,
      maxDaily: Math.max(1, ...daily.map((item) => item.count)),
    };
  }, [filteredHistory]);

  if (!token) return <LoginPage onLogin={setToken} />;

  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleString('vi-VN') : '-');

  const csvValue = (value) => {
    const text = value == null ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };

  const exportHistoryCsv = () => {
    if (filteredHistory.length === 0) {
      setMessage({ type: 'error', text: 'Không có dữ liệu lịch sử để xuất CSV' });
      return;
    }

    const header = ['id', 'detected_at', 'license_plate', 'confidence', 'status', 'owner_name', 'owner_phone', 'owner_address', 'image_path'];
    const rows = filteredHistory.map((item) => [
      item.id,
      item.detected_at ? new Date(item.detected_at).toISOString() : '',
      item.license_plate || '',
      item.confidence ?? '',
      item.status || '',
      item.owner_name || '',
      item.owner_phone || '',
      item.owner_address || '',
      item.image_path || '',
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvValue).join(',')).join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `recognition-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setMessage({ type: 'success', text: `Đã xuất ${filteredHistory.length} dòng lịch sử ra CSV` });
  };

  const validatePlate = (plate) => {
    const v = plate.trim().toUpperCase();
    if (!v) return 'Biển số không được để trống';
    if (!v.includes('-')) return "Biển số không hợp lệ — phải có dấu '-' (VD: 30D-666.66, 60B6-8888)";
    if (!/^[0-9]{2}[A-Z][0-9A-Z]{0,2}-[0-9]{3,5}(\.[0-9]{1,2})?$/.test(v))
      return 'Biển số không đúng định dạng Việt Nam hợp lệ. VD hợp lệ: 30D-666.66, 60B6-8888, 29AG-777.77, 29Y3-036.58';
    return null;
  };

  const warnAddress = (address) => {
    if (!address || !address.trim()) return null;
    const lower = address.toLowerCase();
    if (VIETNAM_PROVINCES.some((p) => lower.includes(p))) return null;
    return 'Địa chỉ không tồn tại';
  };

  const addOwner = async () => {
    const plateError = validatePlate(newOwner.license_plate);
    if (plateError) { setMessage({ type: 'error', text: plateError }); return; }
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/owners`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ ...newOwner, license_plate: newOwner.license_plate.toUpperCase() }),
      });
      if (res.status === 401) { handleUnauthorized(); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(parseApiError(data, 'Không thêm được chủ xe'));
      setShowAddModal(false);
      setNewOwner(emptyOwner);
      setMessage({ type: 'success', text: data.message || 'Đã thêm chủ xe' });
      loadOwners();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const openEditOwner = (owner) => {
    setEditingOwner({ ...owner });
    setMessage(null);
  };

  const saveOwner = async () => {
    if (!editingOwner) return;
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/owners/${editingOwner.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          full_name: editingOwner.full_name,
          phone: editingOwner.phone || '',
          address: editingOwner.address || '',
          vehicle_type: editingOwner.vehicle_type || 'car',
        }),
      });
      if (res.status === 401) { handleUnauthorized(); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(parseApiError(data, 'Không cập nhật được chủ xe'));
      setEditingOwner(null);
      setMessage({ type: 'success', text: data.message || 'Đã cập nhật chủ xe' });
      loadOwners();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const deleteOwner = async (ownerId) => {
    if (!confirm('Xóa chủ xe này khỏi hệ thống?')) return;
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/owners/${ownerId}`, { method: 'DELETE', headers: authHeaders });
      if (res.status === 401) { handleUnauthorized(); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(parseApiError(data, 'Không xóa được chủ xe'));
      setMessage({ type: 'success', text: data.message || 'Đã xóa chủ xe' });
      loadOwners();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <h2 className="text-2xl font-bold">Bảng quản trị hệ thống</h2>
        <div className="flex items-center gap-3">
        <div className="flex bg-slate-800 rounded-lg p-1">
          <button onClick={() => setActiveTab('history')} className={`px-4 py-2 rounded-md flex items-center gap-2 ${activeTab === 'history' ? 'bg-cyan-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            <History size={18} /> Lịch sử
          </button>
          <button onClick={() => setActiveTab('owners')} className={`px-4 py-2 rounded-md flex items-center gap-2 ${activeTab === 'owners' ? 'bg-cyan-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            <Users size={18} /> Chủ xe
          </button>
        </div>
          <button onClick={handleUnauthorized} className="flex items-center gap-2 px-3 py-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 text-sm">
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      </div>

      <div className="glass-card flex-1 p-6 flex flex-col">
        <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Tìm biển số, tên, trạng thái..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:border-cyan-500 w-80 max-w-full"
            />
          </div>
          {activeTab === 'history' && (
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <div className="flex items-center gap-2 text-slate-400">
                <SlidersHorizontal size={16} />
                Bộ lọc
              </div>
              <select className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">Tất cả trạng thái</option>
                <option value="known">Đã đăng ký</option>
                <option value="stranger">Người lạ</option>
              </select>
              <label className="flex items-center gap-2 text-slate-300">
                Confidence
                <input
                  type="number"
                  min="0"
                  max="1"
                  step="0.05"
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(e.target.value)}
                  className="w-20 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2"
                />
              </label>
            </div>
          )}
          <div className="flex gap-3">
            <button onClick={activeTab === 'history' ? loadHistory : loadOwners} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg">
              <RefreshCw size={18} /> Làm mới
            </button>
            {activeTab === 'history' && (
              <button onClick={exportHistoryCsv} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg">
                <Download size={18} /> Xuất CSV
              </button>
            )}
            {activeTab === 'owners' && (
              <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-4 py-2 bg-cyan-500 text-white rounded-lg">
                <Plus size={18} /> Thêm chủ xe
              </button>
            )}
          </div>
        </div>

        {message && (
          <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${message.type === 'error' ? 'border-red-500/40 bg-red-500/10 text-red-300' : 'border-green-500/40 bg-green-500/10 text-green-300'}`}>
            {message.text}
          </div>
        )}

        {activeTab === 'history' ? (
          <div className="flex-1 min-h-0 flex flex-col gap-4">
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-slate-400 text-sm mb-3">
                  <span>Tổng lịch sử</span>
                  <History size={18} />
                </div>
                <div className="text-3xl font-bold text-white">{historyStats.total}</div>
                <p className="text-xs text-slate-500 mt-1">Theo bộ lọc hiện tại</p>
              </div>
              <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
                <div className="flex items-center gap-2 text-slate-400 text-sm mb-3">
                  <PieChart size={18} />
                  <span>Tỉ lệ trạng thái</span>
                </div>
                <div className="space-y-3">
                  {[
                    ['known', 'Đã đăng ký', 'bg-green-400'],
                    ['stranger', 'Người lạ', 'bg-amber-400'],
                    ['unknown', 'Không đọc được', 'bg-slate-500'],
                  ].map(([key, label, color]) => {
                    const count = historyStats.byStatus[key] || 0;
                    const width = historyStats.total ? `${Math.max(5, (count / historyStats.total) * 100)}%` : '0%';
                    return (
                      <div key={key}>
                        <div className="flex justify-between text-xs text-slate-300 mb-1">
                          <span>{label}</span>
                          <span>{count}</span>
                        </div>
                        <div className="h-2 rounded bg-slate-800 overflow-hidden">
                          <div className={`h-full rounded ${color}`} style={{ width }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
                <div className="flex items-center gap-2 text-slate-400 text-sm mb-3">
                  <BarChart3 size={18} />
                  <span>Nhận diện theo ngày</span>
                </div>
                <div className="flex items-end gap-2 h-28">
                  {historyStats.daily.length === 0 ? (
                    <div className="w-full text-center text-slate-500 text-sm">Chưa có dữ liệu</div>
                  ) : historyStats.daily.map((item) => (
                    <div key={item.day} className="flex-1 min-w-0 h-full flex flex-col justify-end gap-2">
                      <div className="text-center text-xs text-slate-300">{item.count}</div>
                      <div
                        className="rounded-t bg-cyan-500/80 min-h-[6px]"
                        style={{ height: `${(item.count / historyStats.maxDaily) * 72}px` }}
                      />
                      <div className="text-[10px] text-slate-500 text-center truncate">{item.day}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-800 text-slate-400 sticky top-0">
                  <tr>
                    <th className="p-4 font-medium">Thời gian</th>
                    <th className="p-4 font-medium">Biển số</th>
                    <th className="p-4 font-medium">Chủ xe</th>
                    <th className="p-4 font-medium">Độ tin cậy</th>
                    <th className="p-4 font-medium">Trạng thái</th>
                    <th className="p-4 font-medium">Ảnh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {loading ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">Đang tải dữ liệu...</td></tr>
                  ) : filteredHistory.length === 0 ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">Chưa có lịch sử nhận diện.</td></tr>
                  ) : filteredHistory.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-800/30">
                      <td className="p-4 text-slate-300">{formatDate(item.detected_at)}</td>
                      <td className="p-4 font-mono font-medium text-white">{item.license_plate}</td>
                      <td className="p-4">
                        {item.status === 'known' && item.owner_name ? (
                          <button
                            onClick={() => setSelectedOwnerDetail({
                              full_name: item.owner_name,
                              phone: item.owner_phone,
                              address: item.owner_address,
                              vehicle_type: item.vehicle_type,
                              license_plate: item.license_plate
                            })}
                            className="text-cyan-400 hover:text-cyan-300 font-medium hover:underline text-left"
                            title="Bấm để xem chi tiết chủ xe"
                          >
                            {item.owner_name}
                          </button>
                        ) : (
                          <span className="text-slate-500 font-normal italic">Chưa đăng ký</span>
                        )}
                      </td>
                      <td className="p-4 text-slate-300">{item.confidence ? `${(item.confidence * 100).toFixed(1)}%` : '-'}</td>
                      <td className="p-4"><span className={item.status === 'known' ? 'text-green-400' : item.status === 'stranger' ? 'text-amber-400' : 'text-slate-400'}>{item.status === 'known' ? 'Đã đăng ký' : item.status === 'stranger' ? 'Người lạ' : 'Không đọc được'}</span></td>
                      <td className="p-4">{item.image_path ? <button onClick={() => setImageModal(item.image_path)} className="text-cyan-400 hover:text-cyan-300">Xem ảnh</button> : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-800 text-slate-400 sticky top-0">
                <tr>
                  <th className="p-4 font-medium">Họ và tên</th>
                  <th className="p-4 font-medium">Biển số</th>
                  <th className="p-4 font-medium">SĐT</th>
                  <th className="p-4 font-medium">Địa chỉ</th>
                  <th className="p-4 font-medium">Loại xe</th>
                  <th className="p-4 font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {loading ? (
                  <tr><td colSpan="6" className="p-8 text-center text-slate-500">Đang tải dữ liệu...</td></tr>
                ) : filteredOwners.length === 0 ? (
                  <tr><td colSpan="6" className="p-8 text-center text-slate-500">Chưa có chủ xe phù hợp.</td></tr>
                ) : filteredOwners.map((owner) => (
                  <tr key={owner.id} className="hover:bg-slate-800/30">
                    <td className="p-4 text-white">{owner.full_name}</td>
                    <td className="p-4 font-mono">{owner.license_plate}</td>
                    <td className="p-4">{owner.phone || '-'}</td>
                    <td className="p-4">{owner.address || '-'}</td>
                    <td className="p-4">{owner.vehicle_type === 'motorbike' ? 'Xe máy' : 'Ô tô'}</td>
                    <td className="p-4">
                      <button onClick={() => openEditOwner(owner)} className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 mr-4">
                        <Pencil size={16} /> Sửa
                      </button>
                      <button onClick={() => deleteOwner(owner.id)} className="text-red-400 hover:text-red-300 inline-flex items-center gap-1">
                        <Trash2 size={16} /> Xóa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => { setShowAddModal(false); setMessage(null); setNewOwner(emptyOwner); }}>
          <div className="glass-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Thêm chủ xe mới</h3>
              <button onClick={() => { setShowAddModal(false); setMessage(null); setNewOwner(emptyOwner); }} className="text-slate-400 hover:text-white"><X size={20} /></button>
            </div>
            {message?.type === 'error' && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {message.text}
              </div>
            )}
            <div className="space-y-4">
              <input type="text" placeholder="Họ và tên" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.full_name} onChange={(e) => setNewOwner({ ...newOwner, full_name: e.target.value })} />
              <div>
                <input
                  type="text"
                  placeholder="30A-12345"
                  className={`w-full bg-slate-900 border rounded-lg px-4 py-2 font-mono ${newOwner.license_plate && validatePlate(newOwner.license_plate) ? 'border-red-500' : 'border-slate-700'}`}
                  value={newOwner.license_plate}
                  onChange={(e) => setNewOwner({ ...newOwner, license_plate: e.target.value })}
                />
                {newOwner.license_plate && validatePlate(newOwner.license_plate) && (
                  <p className="text-red-400 text-xs mt-1 pl-1">{validatePlate(newOwner.license_plate)}</p>
                )}
              </div>
              <input type="text" placeholder="Số điện thoại" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} />
              <div>
                <input type="text" placeholder="123 Đường ABC, Quận 1, TP. Hồ Chí Minh" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.address} onChange={(e) => setNewOwner({ ...newOwner, address: e.target.value })} />
                {warnAddress(newOwner.address) && (
                  <p className="text-yellow-400 text-xs mt-1 pl-1">⚠ {warnAddress(newOwner.address)}</p>
                )}
              </div>
              <select className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.vehicle_type} onChange={(e) => setNewOwner({ ...newOwner, vehicle_type: e.target.value })}>
                <option value="car">Ô tô</option>
                <option value="motorbike">Xe máy</option>
              </select>
              <button onClick={addOwner} className="w-full py-3 rounded-lg bg-cyan-500 text-white font-bold">Thêm chủ xe</button>
            </div>
          </div>
        </div>
      )}

      {editingOwner && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setEditingOwner(null)}>
          <div className="glass-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Cập nhật chủ xe</h3>
              <button onClick={() => setEditingOwner(null)} className="text-slate-400 hover:text-white"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <input type="text" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={editingOwner.full_name} onChange={(e) => setEditingOwner({ ...editingOwner, full_name: e.target.value })} />
              <input type="text" disabled className="w-full bg-slate-950 border border-slate-800 rounded-lg px-4 py-2 font-mono text-slate-400" value={editingOwner.license_plate} />
              <input type="text" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={editingOwner.phone || ''} onChange={(e) => setEditingOwner({ ...editingOwner, phone: e.target.value })} />
              <div>
                <input type="text" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={editingOwner.address || ''} onChange={(e) => setEditingOwner({ ...editingOwner, address: e.target.value })} />
                {warnAddress(editingOwner.address) && (
                  <p className="text-yellow-400 text-xs mt-1 pl-1">⚠ {warnAddress(editingOwner.address)}</p>
                )}
              </div>
              <select className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={editingOwner.vehicle_type || 'car'} onChange={(e) => setEditingOwner({ ...editingOwner, vehicle_type: e.target.value })}>
                <option value="car">Ô tô</option>
                <option value="motorbike">Xe máy</option>
              </select>
              <button onClick={saveOwner} className="w-full py-3 rounded-lg bg-cyan-500 text-white font-bold">Lưu thay đổi</button>
            </div>
          </div>
        </div>
      )}

      {imageModal && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setImageModal(null)}>
          <div className="relative max-w-3xl max-h-[80vh]" onClick={(e) => e.stopPropagation()}>
            <img src={imageModal} alt="Vehicle" className="max-w-full max-h-[80vh] rounded-lg shadow-2xl" />
            <button onClick={() => setImageModal(null)} className="absolute top-3 right-3 bg-slate-800/90 p-2 rounded-lg hover:bg-slate-700"><X size={20} /></button>
          </div>
        </div>
      )}

      {selectedOwnerDetail && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setSelectedOwnerDetail(null)}>
          <div className="glass-card p-6 w-full max-w-sm border border-slate-700 bg-slate-900/95" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-800">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="text-cyan-400" size={20} />
                Chi tiết chủ xe
              </h3>
              <button onClick={() => setSelectedOwnerDetail(null)} className="text-slate-400 hover:text-white transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4 text-sm">
              <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60">
                <div className="text-xs text-slate-500 mb-0.5">Họ và tên</div>
                <div className="text-base font-semibold text-white">{selectedOwnerDetail.full_name}</div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60">
                  <div className="text-xs text-slate-500 mb-0.5">Biển số</div>
                  <div className="text-sm font-mono font-bold text-cyan-400">{selectedOwnerDetail.license_plate}</div>
                </div>
                <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60">
                  <div className="text-xs text-slate-500 mb-0.5">Loại xe</div>
                  <div className="text-sm font-medium text-slate-200">
                    {selectedOwnerDetail.vehicle_type === 'motorbike' ? '🏍 Xe máy' : '🚗 Ô tô'}
                  </div>
                </div>
              </div>
              <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60">
                <div className="text-xs text-slate-500 mb-0.5">Số điện thoại</div>
                <div className="text-sm font-medium text-slate-300">{selectedOwnerDetail.phone || 'Chưa cập nhật'}</div>
              </div>
              <div className="bg-slate-950/40 p-3 rounded-lg border border-slate-800/60">
                <div className="text-xs text-slate-500 mb-0.5">Địa chỉ</div>
                <div className="text-sm font-medium text-slate-300">{selectedOwnerDetail.address || 'Chưa cập nhật'}</div>
              </div>
            </div>
            <button
              onClick={() => setSelectedOwnerDetail(null)}
              className="mt-6 w-full py-2.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 font-bold transition-all"
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
