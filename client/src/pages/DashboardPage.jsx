import React, { useEffect, useState } from 'react';
import {
  Users,
  UserCheck,
  Clock,
  CalendarOff,
  UserX,
  ArrowRight,
  Fingerprint,
  FileText,
} from 'lucide-react';
import { api } from '../api';
import { Avatar, StatCard, StatusBadge } from '../components/UI';

export default function DashboardPage({ onNavigate }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const res = await api.getDashboard();
      setData(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading || !data) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 animate-pulse">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-28 bg-white rounded-2xl border border-slate-200" />
        ))}
      </div>
    );
  }

  const { stats, recentAttendances, weekly } = data;
  const maxBar = Math.max(1, ...weekly.map((w) => w.hadir + w.terlambat + w.izin));

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 rounded-2xl p-6 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Selamat Datang di AbsenKu</h2>
          <p className="text-blue-100 text-sm mt-1">
            Pantau kehadiran tim, kelola shift, dan catat absensi harian secara real-time.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => onNavigate('attendances')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-blue-700 font-semibold text-sm rounded-xl hover:bg-blue-50 transition shadow-xs"
          >
            <Fingerprint className="w-4 h-4" />
            Approval Absensi {stats.pendingApprovals > 0 ? `(${stats.pendingApprovals})` : ''}
          </button>
          <button
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/15 text-white font-medium text-sm rounded-xl hover:bg-white/25 transition border border-white/20"
          >
            <FileText className="w-4 h-4" />
            Lihat Laporan
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Karyawan"
          value={stats.totalEmployees}
          subtitle="Karyawan aktif"
          icon={Users}
          accent="blue"
        />
        <StatCard
          title="Hadir Tepat Waktu"
          value={stats.hadir}
          subtitle="Hari ini"
          icon={UserCheck}
          accent="emerald"
        />
        <StatCard
          title="Terlambat"
          value={stats.terlambat}
          subtitle="Melewati toleransi"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Izin / Sakit / Cuti"
          value={stats.izin}
          subtitle={`${stats.pendingLeaves} menunggu persetujuan`}
          icon={CalendarOff}
          accent="purple"
        />
        <StatCard
          title="Belum Absen"
          value={stats.belumAbsen}
          subtitle="Hari ini"
          icon={UserX}
          accent="rose"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-semibold text-slate-900">Tren Kehadiran 7 Hari Terakhir</h3>
              <p className="text-xs text-slate-500 mt-0.5">Perbandingan hadir tepat waktu, terlambat, dan izin</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Hadir
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Terlambat
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> Izin
              </span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-3 items-end h-52 pt-4">
            {weekly.map((day) => {
              const total = day.hadir + day.terlambat + day.izin;
              const hHadir = (day.hadir / maxBar) * 100;
              const hLate = (day.terlambat / maxBar) * 100;
              const hIzin = (day.izin / maxBar) * 100;
              return (
                <div key={day.date} className="flex flex-col items-center h-full justify-end group">
                  <span className="text-[11px] font-semibold text-slate-600 mb-1.5 opacity-0 group-hover:opacity-100 transition">
                    {total}
                  </span>
                  <div className="w-full max-w-[42px] bg-slate-100 rounded-t-lg overflow-hidden flex flex-col-reverse h-36">
                    {day.hadir > 0 && (
                      <div
                        style={{ height: `${hHadir}%` }}
                        className="bg-emerald-500 transition-all"
                        title={`Hadir: ${day.hadir}`}
                      />
                    )}
                    {day.terlambat > 0 && (
                      <div
                        style={{ height: `${hLate}%` }}
                        className="bg-amber-400 transition-all"
                        title={`Terlambat: ${day.terlambat}`}
                      />
                    )}
                    {day.izin > 0 && (
                      <div
                        style={{ height: `${hIzin}%` }}
                        className="bg-sky-400 transition-all"
                        title={`Izin/Sakit/Cuti: ${day.izin}`}
                      />
                    )}
                  </div>
                  <span className="text-xs text-slate-500 mt-2 text-center">{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Check-ins */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-slate-900">Aktivitas Hari Ini</h3>
            <button
              onClick={() => onNavigate('attendances')}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              Semua <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentAttendances.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 py-8 text-sm">
              Belum ada absensi hari ini.
            </div>
          ) : (
            <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
              {recentAttendances.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition border border-transparent hover:border-slate-100"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={item.employee_name} color={item.avatar_color} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.employee_name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        Masuk: {item.check_in || '-'} {item.check_out ? `• Pulang: ${item.check_out}` : ''}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
