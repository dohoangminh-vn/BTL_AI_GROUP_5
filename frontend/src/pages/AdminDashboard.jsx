import { useEffect, useMemo, useState } from 'react';
import { History, Plus, RefreshCw, Search, Trash2, Users, X } from 'lucide-react';

const API_BASE = '/api';
const emptyOwner = { full_name: '', license_plate: '', phone: '', address: '', vehicle_type: 'car' };

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('history');
  const [history, setHistory] = useState([]);
  const [owners, setOwners] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newOwner, setNewOwner] = useState(emptyOwner);
  const [imageModal, setImageModal] = useState(null);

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
    setMessage(null);
    if (activeTab === 'history') loadHistory();
    else loadOwners();
  }, [activeTab]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter((item) => item.license_plate?.toLowerCase().includes(q) || item.status?.toLowerCase().includes(q));
  }, [history, searchQuery]);

  const filteredOwners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return owners;
    return owners.filter((owner) =>
      [owner.full_name, owner.license_plate, owner.phone, owner.address, owner.vehicle_type]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(q)),
    );
  }, [owners, searchQuery]);

  const formatDate = (dateStr) => (dateStr ? new Date(dateStr).toLocaleString('vi-VN') : '-');

  const addOwner = async () => {
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/owners`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newOwner, license_plate: newOwner.license_plate.toUpperCase() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Không thêm được chủ xe');
      setShowAddModal(false);
      setNewOwner(emptyOwner);
      setMessage({ type: 'success', text: data.message || 'Đã thêm chủ xe' });
      loadOwners();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  };

  const deleteOwner = async (ownerId) => {
    if (!confirm('Xóa chủ xe này khỏi hệ thống?')) return;
    setMessage(null);
    try {
      const res = await fetch(`${API_BASE}/owners/${ownerId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Không xóa được chủ xe');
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
        <div className="flex bg-slate-800 rounded-lg p-1">
          <button onClick={() => setActiveTab('history')} className={`px-4 py-2 rounded-md flex items-center gap-2 ${activeTab === 'history' ? 'bg-cyan-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            <History size={18} /> Lịch sử
          </button>
          <button onClick={() => setActiveTab('owners')} className={`px-4 py-2 rounded-md flex items-center gap-2 ${activeTab === 'owners' ? 'bg-cyan-500 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
            <Users size={18} /> Chủ xe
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
          <div className="flex gap-3">
            <button onClick={activeTab === 'history' ? loadHistory : loadOwners} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg">
              <RefreshCw size={18} /> Làm mới
            </button>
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
          <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-800 text-slate-400 sticky top-0">
                <tr>
                  <th className="p-4 font-medium">Thời gian</th>
                  <th className="p-4 font-medium">Biển số</th>
                  <th className="p-4 font-medium">Độ tin cậy</th>
                  <th className="p-4 font-medium">Trạng thái</th>
                  <th className="p-4 font-medium">Ảnh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {loading ? (
                  <tr><td colSpan="5" className="p-8 text-center text-slate-500">Đang tải dữ liệu...</td></tr>
                ) : filteredHistory.length === 0 ? (
                  <tr><td colSpan="5" className="p-8 text-center text-slate-500">Chưa có lịch sử nhận diện.</td></tr>
                ) : filteredHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-800/30">
                    <td className="p-4 text-slate-300">{formatDate(item.detected_at)}</td>
                    <td className="p-4 font-mono font-medium text-white">{item.license_plate}</td>
                    <td className="p-4 text-slate-300">{item.confidence ? `${(item.confidence * 100).toFixed(1)}%` : '-'}</td>
                    <td className="p-4"><span className={item.status === 'known' ? 'text-green-400' : 'text-amber-400'}>{item.status === 'known' ? 'Đã đăng ký' : 'Người lạ'}</span></td>
                    <td className="p-4">{item.image_path ? <button onClick={() => setImageModal(item.image_path)} className="text-cyan-400 hover:text-cyan-300">Xem ảnh</button> : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowAddModal(false)}>
          <div className="glass-card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Thêm chủ xe mới</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white"><X size={20} /></button>
            </div>
            <div className="space-y-4">
              <input type="text" placeholder="Họ và tên" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.full_name} onChange={(e) => setNewOwner({ ...newOwner, full_name: e.target.value })} />
              <input type="text" placeholder="30A-12345" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 font-mono" value={newOwner.license_plate} onChange={(e) => setNewOwner({ ...newOwner, license_plate: e.target.value })} />
              <input type="text" placeholder="Số điện thoại" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.phone} onChange={(e) => setNewOwner({ ...newOwner, phone: e.target.value })} />
              <input type="text" placeholder="Địa chỉ" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.address} onChange={(e) => setNewOwner({ ...newOwner, address: e.target.value })} />
              <select className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2" value={newOwner.vehicle_type} onChange={(e) => setNewOwner({ ...newOwner, vehicle_type: e.target.value })}>
                <option value="car">Ô tô</option>
                <option value="motorbike">Xe máy</option>
              </select>
              <button onClick={addOwner} className="w-full py-3 rounded-lg bg-cyan-500 text-white font-bold">Thêm chủ xe</button>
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
    </div>
  );
}
