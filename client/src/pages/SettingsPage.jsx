import React, { useEffect, useState } from 'react';
import { Save, MapPin } from 'lucide-react';
import { api } from '../api';

export default function SettingsPage({ showToast, onSettingsUpdated }) {
  const [form, setForm] = useState({
    company_name: '',
    company_address: '',
    office_lat: '',
    office_lng: '',
    max_radius_meters: '500',
    allow_remote_checkin: 'true',
  });

  useEffect(() => {
    api.getSettings().then((s) => setForm((prev) => ({ ...prev, ...s })));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await api.updateSettings(form);
    showToast('Pengaturan instansi berhasil disimpan.');
    if (onSettingsUpdated) onSettingsUpdated();
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return showToast('Geolocation tidak didukung browser.', 'error');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm({
          ...form,
          office_lat: String(pos.coords.latitude.toFixed(6)),
          office_lng: String(pos.coords.longitude.toFixed(6)),
        });
        showToast('Koordinat lokasi saat ini berhasil diambil.');
      },
      () => showToast('Gagal mengambil lokasi GPS.', 'error')
    );
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-900">Pengaturan Sistem & Kantor</h2>
        <p className="text-sm text-slate-500">Sesuaikan identitas instansi, alamat, dan koordinat lokasi absensi.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Nama Perusahaan / Instansi</label>
          <input
            required
            value={form.company_name}
            onChange={(e) => setForm({ ...form, company_name: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Alamat Kantor</label>
          <textarea
            rows="2"
            value={form.company_address}
            onChange={(e) => setForm({ ...form, company_address: e.target.value })}
            className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Latitude Kantor</label>
            <input
              value={form.office_lat}
              onChange={(e) => setForm({ ...form, office_lat: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Longitude Kantor</label>
            <input
              value={form.office_lng}
              onChange={(e) => setForm({ ...form, office_lng: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Radius Maks (meter)</label>
            <input
              type="number"
              value={form.max_radius_meters}
              onChange={(e) => setForm({ ...form, max_radius_meters: e.target.value })}
              className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={useCurrentLocation}
            className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 hover:text-blue-700"
          >
            <MapPin className="w-4 h-4" /> Gunakan Lokasi Saya Saat Ini
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <div>
            <p className="text-sm font-medium text-slate-800">Izinkan Absen Remote / WFH</p>
            <p className="text-xs text-slate-500">Karyawan dapat absen dari luar radius kantor.</p>
          </div>
          <select
            value={form.allow_remote_checkin}
            onChange={(e) => setForm({ ...form, allow_remote_checkin: e.target.value })}
            className="border border-slate-300 rounded-xl px-3 py-1.5 text-sm"
          >
            <option value="true">Diizinkan</option>
            <option value="false">Hanya di Kantor</option>
          </select>
        </div>

        <div className="pt-3 flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs"
          >
            <Save className="w-4 h-4" /> Simpan Pengaturan
          </button>
        </div>
      </form>
    </div>
  );
}
