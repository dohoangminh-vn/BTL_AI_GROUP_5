import { useState, useEffect } from 'react';
import { History, Users, Search, Plus, X, Edit2, Trash2, ChevronLeft, ChevronRight, Eye } from 'lucide-react';

const API_BASE = '/api';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('history');
  const [history, setHistory] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [imageModal, setImageModal] = useState(null);
  const [newOwner, setNewOwner] = useState({ full_name: '', license_plate: '', phone: '', address: '', vehicle_type: 'car' });
  const [page, setPage] = useState(1);
  const perPage = 15;

  useEffect(() => {
    if (activeTab === 'history') fetchHistory();
  }, [activeTab]);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/history?limit=100`);
      if (res.ok) {
        const data = await res.json();
        setHistory(data.history || []);
      }
    } catch (e) { /* silently fail */ }
    setLoading(false);
  };

  const filteredHistory = history.filter(item => 
    !searchQuery || 
    item.license_plate?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.owner_name?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const paginatedHistory = filteredHistory.slice((page - 1) * perPage, page * perPage);
  const totalPages = Math.ceil(filteredHistory.length / perPage);

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr);
    return d.toLocaleString('vi-VN');
  };

  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Bảng quản trị hệ thống</h2>
        <div className="flex bg-slate-800 rounded-lg p-1">
          <button 
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-md flex items-center gap-2 transition-all ${activeTab === 'history' ? 'bg-cyan-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <History size={18} /> Lịch sử ra vào
          </button>
          <button 
            onClick={() => setActiveTab('owners')}
            className={`px-4 py-2 rounded-md flex items-center gap-2 transition-all ${activeTab === 'owners' ? 'bg-cyan-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <Users size={18} /> Quản lý chủ xe
          </button>
        </div>
      </div>

      <div className="glass-card flex-1 p-6 flex flex-col">
        {/* Toolbar */}
        <div className="flex justify-between items-center mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Tìm theo biển số, tên chủ xe..." 
              value={searchQuery}
              onChange={e => { setSearchQuery(e.target.value); setPage(1); }}
              className="bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:border-cyan-500 w-72 transition-colors"
            />
          </div>
          <div className="flex gap-3">
            {activeTab === 'history' && (
              <button onClick={fetchHistory} className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg transition-colors">
                <History size={18} /> Làm mới
              </button>
            )}
            {activeTab === 'owners' && (
              <button 
                onClick={() => setShowAddModal(true)} 
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-cyan-500 to-blue-500 text-white rounded-lg hover:shadow-lg hover:shadow-cyan-500/30 transition-all"
              >
                <Plus size={18} /> Thêm cư dân mới
              </button>
            )}
          </div>
        </div>

        {/* History Table */}
        {activeTab === 'history' && (
          <>
            <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-800 text-slate-400 sticky top-0">
                  <tr>
                    <th className="p-4 font-medium border-b border-slate-700">#</th>
                    <th className="p-4 font-medium border-b border-slate-700">Thời gian</th>
                    <th className="p-4 font-medium border-b border-slate-700">Biển số xe</th>
                    <th className="p-4 font-medium border-b border-slate-700">Độ tin cậy</th>
                    <th className="p-4 font-medium border-b border-slate-700">Trạng thái</th>
                    <th className="p-4 font-medium border-b border-slate-700">Ảnh</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {loading ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">Đang tải dữ liệu...</td></tr>
                  ) : paginatedHistory.length === 0 ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">
                      {searchQuery ? 'Không tìm thấy kết quả' : 'Chưa có lịch sử nhận diện nào. Hãy upload ảnh xe để bắt đầu!'}
                    </td></tr>
                  ) : paginatedHistory.map((item, idx) => (
                    <tr key={item.id || idx} className="hover:bg-slate-800/30 transition-colors">
                      <td className="p-4 text-slate-500">{(page - 1) * perPage + idx + 1}</td>
                      <td className="p-4 text-slate-300">{formatDate(item.detected_at)}</td>
                      <td className="p-4 font-mono font-medium text-white">{item.license_plate}</td>
                      <td className="p-4 text-slate-300">{item.confidence ? `${(item.confidence * 100).toFixed(1)}%` : '-'}</td>
                      <td className="p-4">
                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                          item.status === 'known' 
                            ? 'bg-green-500/10 text-green-400' 
                            : 'bg-amber-500/10 text-amber-400'
                        }`}>
                          {item.status === 'known' ? '✅ Cư dân' : '⚠️ Người lạ'}
                        </span>
                      </td>
                      <td className="p-4">
                        {item.image_path ? (
                          <button onClick={() => setImageModal(item.image_path)} className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1 text-sm">
                            <Eye size={14} /> Xem ảnh
                          </button>
                        ) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex justify-between items-center mt-4 text-sm text-slate-400">
                <span>Hiển thị {(page-1)*perPage + 1}–{Math.min(page*perPage, filteredHistory.length)} / {filteredHistory.length} bản ghi</span>
                <div className="flex gap-2">
                  <button 
                    onClick={() => setPage(p => Math.max(1, p - 1))} 
                    disabled={page === 1}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="px-3 py-2 bg-slate-800 rounded-lg">Trang {page}/{totalPages}</span>
                  <button 
                    onClick={() => setPage(p => Math.min(totalPages, p + 1))} 
                    disabled={page === totalPages}
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Owners Management (placeholder connected to API) */}
        {activeTab === 'owners' && (
          <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-800 text-slate-400 sticky top-0">
                <tr>
                  <th className="p-4 font-medium border-b border-slate-700">#</th>
                  <th className="p-4 font-medium border-b border-slate-700">Họ và tên</th>
                  <th className="p-4 font-medium border-b border-slate-700">Biển số xe</th>
                  <th className="p-4 font-medium border-b border-slate-700">SĐT</th>
                  <th className="p-4 font-medium border-b border-slate-700">Địa chỉ</th>
                  <th className="p-4 font-medium border-b border-slate-700">Loại xe</th>
                  <th className="p-4 font-medium border-b border-slate-700">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                <tr className="text-center text-slate-500">
                  <td colSpan="7" className="p-8">
                    Dữ liệu chủ xe sẽ được tải từ API <code className="bg-slate-800 px-2 py-0.5 rounded text-cyan-400 text-xs">/api/owners</code>.<br/>
                    Bấm "Thêm cư dân mới" để bắt đầu.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Owner Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowAddModal(false)}>
          <div className="glass-card p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold">Thêm cư dân mới</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Họ và tên *</label>
                <input type="text" placeholder="Nguyễn Văn A" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500" 
                  value={newOwner.full_name} onChange={e => setNewOwner({...newOwner, full_name: e.target.value})} />
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Biển số xe *</label>
                <input type="text" placeholder="30A-12345" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500 font-mono" 
                  value={newOwner.license_plate} onChange={e => setNewOwner({...newOwner, license_plate: e.target.value})} />
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Số điện thoại</label>
                <input type="text" placeholder="0901234567" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500" 
                  value={newOwner.phone} onChange={e => setNewOwner({...newOwner, phone: e.target.value})} />
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Địa chỉ</label>
                <input type="text" placeholder="Hà Nội" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500" 
                  value={newOwner.address} onChange={e => setNewOwner({...newOwner, address: e.target.value})} />
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Loại xe</label>
                <select className="w-full bg-slate-900 border border-slate-700 rounded-lg px-4 py-2 focus:outline-none focus:border-cyan-500"
                  value={newOwner.vehicle_type} onChange={e => setNewOwner({...newOwner, vehicle_type: e.target.value})}>
                  <option value="car">Ô tô</option>
                  <option value="motorbike">Xe máy</option>
                </select>
              </div>
              <button className="w-full py-3 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-500 text-white font-bold hover:shadow-lg hover:shadow-cyan-500/30 transition-all mt-2">
                Thêm cư dân
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {imageModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setImageModal(null)}>
          <div className="max-w-3xl max-h-[80vh]" onClick={e => e.stopPropagation()}>
            <img src={imageModal} alt="Vehicle" className="max-w-full max-h-[80vh] rounded-xl shadow-2xl" />
            <button onClick={() => setImageModal(null)} className="absolute top-4 right-4 bg-slate-800/80 p-2 rounded-full hover:bg-slate-700">
              <X size={20} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
