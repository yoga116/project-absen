import React, { useEffect, useState } from 'react';
import { Plus, Check, X, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Avatar, Modal, StatusBadge } from '../components/UI';

export default function LeavesPage({ showToast, isAdmin = true, currentEmployee = null }) {
  const [leaves, setLeaves] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    employee_id: '',
    type: 'Izin',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const loadAll = async () => {
    const [l, e] = await Promise.all([api.getLeaves(), api.getEmployees()]);
    setLeaves(
      !isAdmin && currentEmployee
        ? l.filter((item) => Number(item.employee_id) === Number(currentEmployee.id))
        : l
    );
    setEmployees(e.filter((x) => x.status === 'Aktif'));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.createLeave({ ...form, employee_id: Number(form.employee_id) });
      showToast('Pengajuan izin/cuti berhasil dikirim.');
      setModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const changeStatus = async (id, status) => {
    await api.updateLeaveStatus(id, status);
    showToast(`Status pengajuan diubah menjadi ${status}.`);
    loadAll();
  };

  const handleDelete = async (id) => {
    if (!confirm('Hapus pengajuan ini?')) return;
    await api.deleteLeave(id);
    showToast('Pengajuan dihapus.');
    loadAll();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Pengajuan Izin, Sakit & Cuti</h2>
          <p className="text-sm text-slate-500">Ajukan ketidakhadiran dan kelola persetujuan HRD.</p>
        </div>
        <button
          onClick={() => {
            setForm({
              employee_id: currentEmployee?.id || employees[0]?.id || '',
              type: 'Izin',
              start_date: new Date().toISOString().slice(0, 10),
              end_date: new Date().toISOString().slice(0, 10),
              reason: '',
            });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs"
        >
          <Plus className="w-4 h-4" /> Ajukan Izin / Cuti
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3.5 px-4">Karyawan</th>
                <th className="py-3.5 px-4">Jenis</th>
                <th className="py-3.5 px-4">Tanggal</th>
                <th className="py-3.5 px-4">Alasan</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaves.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-10 text-center text-slate-400">Belum ada pengajuan izin/cuti.</td>
                </tr>
              ) : (
                leaves.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={l.employee_name} color={l.avatar_color} size="sm" />
                        <div>
                          <p className="font-medium text-slate-900">{l.employee_name}</p>
                          <p className="text-xs text-slate-400">{l.department_name || l.nip}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-700">{l.type}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      {l.start_date} {l.end_date !== l.start_date ? `s/d ${l.end_date}` : ''}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">{l.reason || '-'}</td>
                    <td className="py-3 px-4">
                      <StatusBadge status={l.status} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isAdmin ? (
                        <div className="inline-flex gap-1">
                          {l.status === 'Menunggu' && (
                            <>
                              <button
                                onClick={() => changeStatus(l.id, 'Disetujui')}
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                              title="Setujui"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => changeStatus(l.id, 'Ditolak')}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                              title="Tolak"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={() => handleDelete(l.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                          title="Hapus"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          {l.approved_by ? `Oleh ${l.approved_by}` : 'Menunggu HRD'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Pengajuan Izin / Cuti">
        <form onSubmit={handleSubmit} className="space-y-4">
          {isAdmin ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Karyawan</label>
              <select
                required
                value={form.employee_id}
                onChange={(e) => setForm({ ...form, employee_id: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.nip} — {e.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-700">
              Mengajukan sebagai: <b>{currentEmployee?.name}</b> ({currentEmployee?.nip})
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Jenis Ketidakhadiran</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            >
              <option value="Izin">Izin</option>
              <option value="Sakit">Sakit</option>
              <option value="Cuti Tahunan">Cuti Tahunan</option>
              <option value="Cuti Khusus">Cuti Khusus</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Mulai</label>
              <input
                type="date"
                required
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Selesai</label>
              <input
                type="date"
                required
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Alasan / Keterangan</label>
            <textarea
              rows="3"
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              placeholder="Jelaskan alasan izin/cuti..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Batal</button>
            <button type="submit" className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white font-semibold">Kirim Pengajuan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
