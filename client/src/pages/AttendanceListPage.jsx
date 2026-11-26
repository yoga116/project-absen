import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Check, X, Image as ImageIcon, MapPin } from 'lucide-react';
import { api } from '../api';
import { Avatar, Modal, StatusBadge } from '../components/UI';

export default function AttendanceListPage({
  showToast,
  isAdmin = true,
  currentEmployee = null,
  onApprovalChanged,
}) {
  const [rows, setRows] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);

  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    department_id: '',
    status: '',
    approval_status: '',
    search: '',
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [photoModalRow, setPhotoModalRow] = useState(null);
  const [form, setForm] = useState({
    employee_id: '',
    date: new Date().toISOString().slice(0, 10),
    shift_id: '',
    check_in: '08:00',
    check_out: '17:00',
    status: 'Hadir',
    notes: '',
  });

  const loadAll = async () => {
    const queryParams = {
      start_date: filters.start_date,
      end_date: filters.end_date,
      department_id: isAdmin ? filters.department_id : '',
      status: filters.status,
      approval_status: filters.approval_status,
      employee_id: !isAdmin && currentEmployee ? currentEmployee.id : '',
    };

    const [att, emp, dept, shf] = await Promise.all([
      api.getAttendances(queryParams),
      isAdmin ? api.getEmployees() : Promise.resolve([]),
      isAdmin ? api.getDepartments() : Promise.resolve([]),
      isAdmin ? api.getShifts() : Promise.resolve([]),
    ]);
    setRows(att);
    setEmployees(emp);
    setDepartments(dept);
    setShifts(shf);
  };

  useEffect(() => {
    loadAll();
  }, [
    filters.start_date,
    filters.end_date,
    filters.department_id,
    filters.status,
    filters.approval_status,
    isAdmin,
    currentEmployee?.id,
  ]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      employee_id: employees[0]?.id || '',
      date: new Date().toISOString().slice(0, 10),
      shift_id: shifts[0]?.id || '',
      check_in: '08:00',
      check_out: '17:00',
      status: 'Hadir',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (row) => {
    setEditing(row);
    setForm({
      employee_id: row.employee_id,
      date: row.date,
      shift_id: row.shift_id || '',
      check_in: row.check_in || '',
      check_out: row.check_out || '',
      status: row.status,
      notes: row.notes || '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editing) {
        await api.updateAttendance(editing.id, form);
        showToast('Data absensi berhasil diperbarui.');
      } else {
        await api.createAttendance(form);
        showToast('Data absensi berhasil ditambahkan.');
      }
      setModalOpen(false);
      loadAll();
      onApprovalChanged?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleApproval = async (id, approval_status) => {
    try {
      const res = await api.approveAttendance(id, {
        approval_status,
        approved_by: 'Admin HRD',
      });
      showToast(res.message);
      setPhotoModalRow(null);
      await loadAll();
      onApprovalChanged?.();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Hapus data absensi ini?')) return;
    await api.deleteAttendance(id);
    showToast('Data absensi dihapus.');
    loadAll();
    onApprovalChanged?.();
  };

  const filtered = rows.filter(
    (r) =>
      r.employee_name.toLowerCase().includes(filters.search.toLowerCase()) ||
      r.nip.toLowerCase().includes(filters.search.toLowerCase())
  );

  const pendingCount = rows.filter((r) => (r.approval_status || 'Menunggu') === 'Menunggu').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {isAdmin ? 'Approval & Data Absensi' : 'Riwayat Absensi Saya'}
          </h2>
          <p className="text-sm text-slate-500">
            {isAdmin
              ? 'Verifikasi bukti foto absensi karyawan, setujui/tolak absensi, atau kelola data manual.'
              : 'Pantau catatan absensi pribadi Anda beserta bukti foto dan status persetujuan Admin.'}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            Tambah Absensi Manual
          </button>
        )}
      </div>

      {/* Quick Approval Tabs for Admin */}
      {isAdmin && (
        <div className="flex flex-wrap gap-2">
          {[
            { value: '', label: 'Semua' },
            { value: 'Menunggu', label: `Menunggu Approval${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
            { value: 'Disetujui', label: 'Disetujui' },
            { value: 'Ditolak', label: 'Ditolak' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setFilters({ ...filters, approval_status: tab.value })}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ${
                filters.approval_status === tab.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className={`bg-white p-4 rounded-2xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
        {isAdmin && (
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Cari nama / NIP..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
        <input
          type="date"
          value={filters.start_date}
          onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
          className="px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
          title="Dari Tanggal"
        />
        <input
          type="date"
          value={filters.end_date}
          onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
          className="px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
          title="Sampai Tanggal"
        />
        {isAdmin && (
          <select
            value={filters.department_id}
            onChange={(e) => setFilters({ ...filters, department_id: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        )}
        <select
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          className="px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Semua Status</option>
          {['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpha'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        {!isAdmin && (
          <select
            value={filters.approval_status}
            onChange={(e) => setFilters({ ...filters, approval_status: e.target.value })}
            className="px-3 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Semua Approval</option>
            {['Menunggu', 'Disetujui', 'Ditolak'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-3.5 px-4">Tanggal</th>
                {isAdmin && <th className="py-3.5 px-4">Karyawan</th>}
                <th className="py-3.5 px-4">Masuk</th>
                <th className="py-3.5 px-4">Pulang</th>
                <th className="py-3.5 px-4">Bukti Foto</th>
                <th className="py-3.5 px-4">Kehadiran</th>
                <th className="py-3.5 px-4">Approval</th>
                {isAdmin && <th className="py-3.5 px-4 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={isAdmin ? 8 : 6} className="py-10 text-center text-slate-400">
                    Tidak ada data absensi ditemukan.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const approvalStatus = r.approval_status || 'Menunggu';
                  const hasPhoto = Boolean(r.check_in_photo || r.check_out_photo);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{r.date}</td>
                      {isAdmin && (
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <Avatar name={r.employee_name} color={r.avatar_color} size="sm" />
                            <div>
                              <p className="font-medium text-slate-900">{r.employee_name}</p>
                              <p className="text-xs text-slate-400">{r.nip} • {r.department_name || '-'}</p>
                            </div>
                          </div>
                        </td>
                      )}
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {r.check_in || '-'}
                        {r.late_minutes > 0 && (
                          <span className="block text-[11px] text-amber-600">+{r.late_minutes}m</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {r.check_out || '-'}
                        {r.work_minutes > 0 && (
                          <span className="block text-[11px] text-slate-400">
                            {Math.floor(r.work_minutes / 60)}j {r.work_minutes % 60}m
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {hasPhoto ? (
                          <button
                            type="button"
                            onClick={() => setPhotoModalRow(r)}
                            className="inline-flex items-center gap-2 px-2 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 transition"
                            title="Lihat bukti foto"
                          >
                            <img
                              src={r.check_in_photo || r.check_out_photo}
                              alt="Bukti"
                              className="w-7 h-7 rounded object-cover"
                            />
                            <span className="text-xs font-medium text-blue-600">Lihat</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <ImageIcon className="w-3.5 h-3.5" /> Tidak ada
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={approvalStatus} />
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex gap-1">
                            {approvalStatus === 'Menunggu' && (
                              <>
                                <button
                                  onClick={() => handleApproval(r.id, 'Disetujui')}
                                  className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                                  title="Setujui Absen"
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                                <button
                                  onClick={() => handleApproval(r.id, 'Ditolak')}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                                  title="Tolak Absen"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => openEdit(r)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50"
                              title="Edit"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(r.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Photo Proof & Approval Modal */}
      <Modal
        open={Boolean(photoModalRow)}
        onClose={() => setPhotoModalRow(null)}
        title={`Bukti Foto Absensi — ${photoModalRow?.employee_name || ''}`}
        maxWidth="max-w-xl"
      >
        {photoModalRow && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-3 rounded-xl">
              <span>Tanggal: <b className="text-slate-800">{photoModalRow.date}</b></span>
              <StatusBadge status={photoModalRow.approval_status || 'Menunggu'} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Foto Masuk ({photoModalRow.check_in || '-'})
                </p>
                {photoModalRow.check_in_photo ? (
                  <img
                    src={photoModalRow.check_in_photo}
                    alt="Foto Masuk"
                    className="w-full h-48 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-48 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Tidak ada foto masuk
                  </div>
                )}
                {photoModalRow.check_in_location && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" /> {photoModalRow.check_in_location}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Foto Pulang ({photoModalRow.check_out || '-'})
                </p>
                {photoModalRow.check_out_photo ? (
                  <img
                    src={photoModalRow.check_out_photo}
                    alt="Foto Pulang"
                    className="w-full h-48 object-cover rounded-xl border border-slate-200"
                  />
                ) : (
                  <div className="w-full h-48 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                    Belum / tidak ada foto pulang
                  </div>
                )}
                {photoModalRow.check_out_location && (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" /> {photoModalRow.check_out_location}
                  </p>
                )}
              </div>
            </div>

            {photoModalRow.notes && (
              <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl">
                <b>Catatan:</b> {photoModalRow.notes}
              </p>
            )}

            {isAdmin && (photoModalRow.approval_status || 'Menunggu') === 'Menunggu' && (
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  onClick={() => handleApproval(photoModalRow.id, 'Ditolak')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-sm font-semibold"
                >
                  <X className="w-4 h-4" /> Tolak
                </button>
                <button
                  onClick={() => handleApproval(photoModalRow.id, 'Disetujui')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-sm font-semibold"
                >
                  <Check className="w-4 h-4" /> Setujui Absen
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Add/Edit Modal */}
      {isAdmin && (
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editing ? 'Edit Data Absensi' : 'Tambah Absensi Manual'}
        >
          <form onSubmit={handleSubmit} className="space-y-4">
            {!editing && (
              <>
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
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Shift</label>
                <select
                  value={form.shift_id}
                  onChange={(e) => setForm({ ...form, shift_id: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                >
                  <option value="">-- Pilih Shift --</option>
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                >
                  {['Hadir', 'Terlambat', 'Izin', 'Sakit', 'Cuti', 'Alpha'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Jam Masuk</label>
                <input
                  type="time"
                  value={form.check_in}
                  onChange={(e) => setForm({ ...form, check_in: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Jam Pulang</label>
                <input
                  type="time"
                  value={form.check_out}
                  onChange={(e) => setForm({ ...form, check_out: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Catatan</label>
              <input
                type="text"
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                placeholder="Keterangan tambahan..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">
                Batal
              </button>
              <button type="submit" className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700">
                Simpan
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
