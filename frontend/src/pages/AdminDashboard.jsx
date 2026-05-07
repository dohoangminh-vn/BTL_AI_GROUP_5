import { useState } from 'react';
import { History, Users, Search, Filter } from 'lucide-react';

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('history');

  return (
    <div className="h-full flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Admin Panel</h2>
        <div className="flex bg-slate-800 rounded-lg p-1">
          <button 
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-md flex items-center gap-2 transition-all ${activeTab === 'history' ? 'bg-cyan-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <History size={18} /> Logs
          </button>
          <button 
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-md flex items-center gap-2 transition-all ${activeTab === 'users' ? 'bg-cyan-500 text-white shadow-lg' : 'text-slate-400 hover:text-slate-200'}`}
          >
            <Users size={18} /> Owners
          </button>
        </div>
      </div>

      <div className="glass-card flex-1 p-6 flex flex-col">
        <div className="flex justify-between items-center mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" size={18} />
            <input 
              type="text" 
              placeholder="Search plates, names..." 
              className="bg-slate-900 border border-slate-700 rounded-lg pl-10 pr-4 py-2 focus:outline-none focus:border-cyan-500 w-64 transition-colors"
            />
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg transition-colors">
            <Filter size={18} /> Filter
          </button>
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-slate-700">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-800 text-slate-400 sticky top-0">
              <tr>
                <th className="p-4 font-medium border-b border-slate-700">Time</th>
                <th className="p-4 font-medium border-b border-slate-700">License Plate</th>
                <th className="p-4 font-medium border-b border-slate-700">Owner</th>
                <th className="p-4 font-medium border-b border-slate-700">Status</th>
                <th className="p-4 font-medium border-b border-slate-700">Image</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {[1, 2, 3, 4, 5].map((item) => (
                <tr key={item} className="hover:bg-slate-800/30 transition-colors">
                  <td className="p-4 text-slate-300">2026-05-07 14:{30 - item}:00</td>
                  <td className="p-4 font-mono font-medium">30A-{10000 + item * 1111}</td>
                  <td className="p-4">Nguyễn Văn {String.fromCharCode(64 + item)}</td>
                  <td className="p-4">
                    <span className="px-2 py-1 rounded-full bg-green-500/10 text-green-400 text-xs font-medium">
                      Resident
                    </span>
                  </td>
                  <td className="p-4">
                    <button className="text-cyan-400 hover:text-cyan-300 underline text-sm">View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
