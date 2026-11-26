import React, { useEffect, useState } from 'react';
import { ShieldAlert, Unlock, ShieldCheck, RefreshCw } from 'lucide-react';
import { api } from '../api';

export default function SecurityPage({ showToast, onSecurityChanged }) {
  const [data, setData] = useState({ blockedUsers: [], logs: [] });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.getSecurityOverview();
      setData(res);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUnblock = async (userId, name) => {
    if (!confirm(`Buka blokir akun ${name}?`)) return;
    try {
      const res = await api.unblockUser(userId);
      showToast(res.message);
      await load();
      onSecurityChanged?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Keamanan & Blokir Akun</h2>
          <p className="text-sm text-slate-500">
            Akun yang terdeteksi menyalin/menggunakan token dari perangkat lain otomatis diblokir dan hanya dapat dibuka oleh Admin.
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {/* Blocked Users */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-600" />
          <h3 className="text-base font-semibold text-slate-900">
            Daftar Akun Terblokir ({data.blockedUsers.length})
          </h3>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">Memuat data keamanan...</p>
        ) : data.blockedUsers.length === 0 ? (
          <div className="p-6 rounded-xl bg-emerald-50/60 border border-emerald-100 text-sm text-emerald-700 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 shrink-0" />
            Tidak ada akun yang terblokir saat ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Akun</th>
                  <th className="py-3 px-4">Departemen</th>
                  <th className="py-3 px-4">Alasan Blokir</th>
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4 text-right">Aksi Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.blockedUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{u.display_name}</p>
                      <p className="text-xs text-slate-400">{u.username}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{u.department_name || '-'}</td>
                    <td className="py-3 px-4 text-xs text-rose-700 max-w-xs">{u.blocked_reason}</td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-500">
                      {u.blocked_at ? new Date(u.blocked_at).toLocaleString('id-ID') : '-'}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => handleUnblock(u.id, u.display_name)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                      >
                        <Unlock className="w-3.5 h-3.5" /> Buka Blokir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Security Logs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <h3 className="text-base font-semibold text-slate-900">Log Aktivitas Keamanan Terbaru</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 uppercase text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Event</th>
                <th className="py-2.5 px-3">Detail</th>
                <th className="py-2.5 px-3">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-3 font-mono text-slate-500">
                    {new Date(log.created_at).toLocaleString('id-ID')}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-800">{log.username || '-'}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        log.event_type === 'TOKEN_COPY_DETECTED'
                          ? 'bg-rose-100 text-rose-700'
                          : log.event_type === 'ADMIN_UNBLOCK'
                          ? 'bg-emerald-100 text-emerald-700'
                          : log.event_type === 'LOGIN_FAILED'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {log.event_type}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">{log.detail}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-400">{log.ip_address || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
