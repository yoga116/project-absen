import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Mail, Phone, KeyRound } from 'lucide-react';
import { api } from '../api';
import { Avatar, Modal, StatusBadge } from '../components/UI';

const AVATAR_COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#e11d48'];

export default function EmployeesPage({ showToast }) {
  // Data state
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    nip: '',
    name: '',
    email: '',
    phone: '',
    department_id: '',
    position: '',
    shift_id: '',
    status: 'Aktif',
    join_date: new Date().toISOString().slice(0, 10),
    avatar_color: AVATAR_COLORS[0],
    password: '',
  });

  // Load initial data
  const loadAll = async () => {
    const [emps, depts, shfs] = await Promise.all([
      api.getEmployees(),
      api.getDepartments(),
      api.getShifts(),
    ]);
    setEmployees(emps);
    setDepartments(depts);
    setShifts(shfs);
  };

  useEffect(() => loadAll(), []);

  // Open modal for adding
  const openAdd = () => {
    setEditing(null);
    const nextNum = String(employees.length + 1).padStart(3, '0');
    setForm({
      nip: `EMP-${nextNum}`,
      name: '',
      email: '',
      phone: '',
      department_id: departments[0]?.id || '',
      position: '',
      shift_id: shifts[0]?.id || '',
      status: 'Aktif',
      join_date: new Date().toISOString().slice(0, 10),
      avatar_color: AVATAR_COLORS[employees.length % AVATAR_COLORS.length],
      password: '123456',
    });
    setModalOpen(true);
  };

  // Open modal for editing
  const openEdit = (emp) => {
    setEditing(emp);
    setForm({
      nip: emp.nip,
      name: emp.name,
      email: emp.email || '',
      phone: emp.phone || '',
      department_id: emp.department_id || '',
      position: emp.position || '',
      shift_id: emp.shift_id || '',
      status: emp.status,
      join_date: emp.join_date || '',
      avatar_color: emp.avatar_color || AVATAR_COLORS[0],
      password: '', // leave empty, only set if admin wants to reset
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      department_id: form.department_id ? Number(form.department_id) : null,
      shift_id: form.shift_id ? Number(form.shift_id) : null,
    };
    try {
      if (editing) {
        await api.updateEmployee(editing.id, payload);
        showToast('Data karyawan berhasil diperbarui.');
      } else {
        await api.createEmployee(payload);
        showToast('Karyawan baru berhasil ditambahkan.');
      }
      setModalOpen(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (emp) => {
    if (!confirm(`Hapus karyawan ${emp.name}? Semua riwayat absensi akan dihapus.`)) return;
    await api.deleteEmployee(emp.id);
    showToast('Karyawan dihapus.');
    loadAll();
  };

  // Filtered list
  const filtered = employees.filter((e) => {
    const matchSearch =
      e.name.toLowerCase().includes(search.toLowerCase()) ||
      e.nip.toLowerCase().includes(search.toLowerCase()) ||
      (e.position || '').toLowerCase().includes(search.toLowerCase());
    const matchDept = !deptFilter || String(e.department_id) === String(deptFilter);
    return matchSearch && matchDept;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Data Karyawan / Anggota</h2>
          <p className="text-sm text-slate-500">Tambah, ubah, atau kelola seluruh data karyawan dan shift default mereka.</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs transition"
        >
          <Plus className="w-4 h-4" /> Tambah Karyawan
        </button>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Cari nama, NIP, atau jabatan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="sm:w-60 px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
        >
          <option value="">Semua Departemen</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((emp) => (
          <div key={emp.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs hover:shadow-sm transition flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={emp.name} color={emp.avatar_color} size="lg" />
                  <div>
                    <h3 className="font-semibold text-slate-900">{emp.name}</h3>
                    <p className="text-xs font-mono text-slate-500">{emp.nip}</p>
                    <p className="text-xs text-blue-600 font-medium mt-0.5">{emp.position || 'Anggota'}</p>
                  </div>
                </div>
                <StatusBadge status={emp.status} />
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span className="text-slate-400">Departemen:</span>
                  <span className="font-medium text-slate-700">{emp.department_name || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Shift Default:</span>
                  <span className="font-medium text-slate-700">{emp.shift_name || '-'}</span>
                </div>
                {emp.email && (
                  <div className="flex items-center gap-1.5 text-slate-500 pt-1">
                    <Mail className="w-3.5 h-3.5" /> {emp.email}
                  </div>
                )}
                {emp.phone && (
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Phone className="w-3.5 h-3.5" /> {emp.phone}
                  </div>
                )}
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                onClick={() => openEdit(emp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <Pencil className="w-3.5 h-3.5" /> Edit
              </button>
              <button
                onClick={() => handleDelete(emp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> Hapus
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Modal for Add / Edit */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Karyawan' : 'Tambah Karyawan Baru'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* NIP */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">NIP / ID *</label>
            <input
              required
              value={form.nip}
              onChange={(e) => setForm({ ...form, nip: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          {/* Status */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            >
              <option value="Aktif">Aktif</option>
              <option value="Nonaktif">Nonaktif</option>
            </select>
          </div>

          {/* Nama */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nama Lengkap *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>

          {/* Email & Telepon */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">No. Telepon</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Departemen & Jabatan */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Departemen</label>
              <select
                value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Departemen --</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Jabatan</label>
              <input
                value={form.position}
                onChange={(e) => setForm({ ...form, position: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
                placeholder="Contoh: Staff IT"
              />
            </div>
          </div>

          {/* Shift & Tanggal Bergabung */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Shift Default</label>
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
              <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal Bergabung</label>
              <input
                type="date"
                value={form.join_date}
                onChange={(e) => setForm({ ...form, join_date: e.target.value })}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Password */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> {editing ? 'Reset Password' : 'Password Login'}
              </span>
            </label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder={editing ? 'Kosongkan jika tidak ingin mengubah password' : 'Default: 123456'}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
              required={!editing}
            />
            {!editing && (
              <p className="text-xs text-slate-400 mt-1">Karyawan bisa ganti password sendiri setelah login.</p>
            )}
          </div>

          {/* Buttons */}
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
    </div>
  );
}
