import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Building2, Clock, CalendarDays } from 'lucide-react';
import { api } from '../api';
import { Modal } from '../components/UI';

export default function MasterDataPage({ showToast }) {
  const [tab, setTab] = useState('departments');
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [holidays, setHolidays] = useState([]);

  // Department Modal
  const [deptModal, setDeptModal] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [deptForm, setDeptForm] = useState({ name: '', code: '', manager: '', description: '' });

  // Shift Modal
  const [shiftModal, setShiftModal] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [shiftForm, setShiftForm] = useState({
    name: '',
    start_time: '08:00',
    end_time: '17:00',
    late_tolerance_minutes: 15,
    color: '#2563eb',
  });

  // Holiday Modal
  const [holModal, setHolModal] = useState(false);
  const [holForm, setHolForm] = useState({ date: '', name: '', type: 'Libur Nasional' });

  const loadAll = async () => {
    const [d, s, h] = await Promise.all([api.getDepartments(), api.getShifts(), api.getHolidays()]);
    setDepartments(d);
    setShifts(s);
    setHolidays(h);
  };

  useEffect(() => {
    loadAll();
  }, []);

  // Dept handlers
  const saveDept = async (e) => {
    e.preventDefault();
    try {
      if (editingDept) {
        await api.updateDepartment(editingDept.id, deptForm);
        showToast('Departemen diperbarui.');
      } else {
        await api.createDepartment(deptForm);
        showToast('Departemen ditambahkan.');
      }
      setDeptModal(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteDept = async (id) => {
    if (!confirm('Hapus departemen ini?')) return;
    await api.deleteDepartment(id);
    showToast('Departemen dihapus.');
    loadAll();
  };

  // Shift handlers
  const saveShift = async (e) => {
    e.preventDefault();
    try {
      if (editingShift) {
        await api.updateShift(editingShift.id, shiftForm);
        showToast('Shift diperbarui.');
      } else {
        await api.createShift(shiftForm);
        showToast('Shift ditambahkan.');
      }
      setShiftModal(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteShift = async (id) => {
    if (!confirm('Hapus shift ini?')) return;
    await api.deleteShift(id);
    showToast('Shift dihapus.');
    loadAll();
  };

  // Holiday handlers
  const saveHol = async (e) => {
    e.preventDefault();
    try {
      await api.createHoliday(holForm);
      showToast('Hari libur ditambahkan.');
      setHolModal(false);
      loadAll();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const deleteHol = async (id) => {
    if (!confirm('Hapus hari libur ini?')) return;
    await api.deleteHoliday(id);
    showToast('Hari libur dihapus.');
    loadAll();
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Master Data</h2>
        <p className="text-sm text-slate-500">Tambah dan kelola departemen, shift kerja, serta kalender hari libur.</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'departments', label: 'Departemen / Divisi', icon: Building2 },
          { id: 'shifts', label: 'Shift Kerja', icon: Clock },
          { id: 'holidays', label: 'Hari Libur', icon: CalendarDays },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition ${
              tab === t.id
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* DEPARTMENTS TAB */}
      {tab === 'departments' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setEditingDept(null);
                setDeptForm({ name: '', code: '', manager: '', description: '' });
                setDeptModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Tambah Departemen
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {departments.map((d) => (
              <div key={d.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                      {d.code}
                    </span>
                    <h3 className="font-semibold text-slate-900 mt-2">{d.name}</h3>
                    <p className="text-xs text-slate-500 mt-1">{d.description || 'Tidak ada deskripsi'}</p>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingDept(d);
                        setDeptForm({
                          name: d.name,
                          code: d.code,
                          manager: d.manager || '',
                          description: d.description || '',
                        });
                        setDeptModal(true);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteDept(d.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between text-xs text-slate-500">
                  <span>Kepala: <b className="text-slate-700">{d.manager || '-'}</b></span>
                  <span>{d.employee_count} Karyawan</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SHIFTS TAB */}
      {tab === 'shifts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setEditingShift(null);
                setShiftForm({ name: '', start_time: '08:00', end_time: '17:00', late_tolerance_minutes: 15, color: '#2563eb' });
                setShiftModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Tambah Shift
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {shifts.map((s) => (
              <div key={s.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2.5">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }} />
                    <h3 className="font-semibold text-slate-900">{s.name}</h3>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => {
                        setEditingShift(s);
                        setShiftForm({
                          name: s.name,
                          start_time: s.start_time,
                          end_time: s.end_time,
                          late_tolerance_minutes: s.late_tolerance_minutes,
                          color: s.color,
                        });
                        setShiftModal(true);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => deleteShift(s.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5 text-sm">
                  <p className="text-slate-600">
                    Jam Kerja: <span className="font-mono font-semibold text-slate-900">{s.start_time} - {s.end_time}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Toleransi Keterlambatan: <b>{s.late_tolerance_minutes} menit</b>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HOLIDAYS TAB */}
      {tab === 'holidays' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setHolForm({ date: '', name: '', type: 'Libur Nasional' });
                setHolModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" /> Tambah Hari Libur
            </button>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama Hari Libur</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {holidays.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3 px-4 font-mono text-slate-700">{h.date}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{h.name}</td>
                    <td className="py-3 px-4 text-slate-500">{h.type}</td>
                    <td className="py-3 px-4 text-right">
                      <button onClick={() => deleteHol(h.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Dept Modal */}
      <Modal open={deptModal} onClose={() => setDeptModal(false)} title={editingDept ? 'Edit Departemen' : 'Tambah Departemen'}>
        <form onSubmit={saveDept} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Nama Departemen *</label>
              <input required value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Kode *</label>
              <input required value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm uppercase" placeholder="IT" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Kepala / Manager</label>
            <input value={deptForm.manager} onChange={(e) => setDeptForm({ ...deptForm, manager: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Deskripsi</label>
            <textarea rows="2" value={deptForm.description} onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeptModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Batal</button>
            <button type="submit" className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white font-semibold">Simpan</button>
          </div>
        </form>
      </Modal>

      {/* Shift Modal */}
      <Modal open={shiftModal} onClose={() => setShiftModal(false)} title={editingShift ? 'Edit Shift' : 'Tambah Shift'}>
        <form onSubmit={saveShift} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nama Shift *</label>
            <input required value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Jam Masuk *</label>
              <input type="time" required value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Jam Pulang *</label>
              <input type="time" required value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Toleransi Terlambat (menit)</label>
              <input type="number" min="0" value={shiftForm.late_tolerance_minutes} onChange={(e) => setShiftForm({ ...shiftForm, late_tolerance_minutes: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Warna Label</label>
              <input type="color" value={shiftForm.color} onChange={(e) => setShiftForm({ ...shiftForm, color: e.target.value })} className="w-full h-10 border border-slate-300 rounded-xl px-1 py-1" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShiftModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Batal</button>
            <button type="submit" className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white font-semibold">Simpan</button>
          </div>
        </form>
      </Modal>

      {/* Holiday Modal */}
      <Modal open={holModal} onClose={() => setHolModal(false)} title="Tambah Hari Libur">
        <form onSubmit={saveHol} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Tanggal *</label>
            <input type="date" required value={holForm.date} onChange={(e) => setHolForm({ ...holForm, date: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nama Hari Libur *</label>
            <input required value={holForm.name} onChange={(e) => setHolForm({ ...holForm, name: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm" placeholder="Contoh: Hari Raya Idul Fitri" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Jenis</label>
            <select value={holForm.type} onChange={(e) => setHolForm({ ...holForm, type: e.target.value })} className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm">
              <option value="Libur Nasional">Libur Nasional</option>
              <option value="Cuti Bersama">Cuti Bersama</option>
              <option value="Libur Perusahaan">Libur Perusahaan</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setHolModal(false)} className="px-4 py-2 text-sm rounded-xl border border-slate-300">Batal</button>
            <button type="submit" className="px-4 py-2 text-sm rounded-xl bg-blue-600 text-white font-semibold">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
