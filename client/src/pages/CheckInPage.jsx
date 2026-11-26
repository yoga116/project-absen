import React, { useEffect, useRef, useState } from 'react';
import {
  MapPin,
  Camera,
  Upload,
  LogIn,
  LogOut,
  Clock,
  RefreshCw,
  CheckCircle,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../api';
import { Avatar, StatusBadge } from '../components/UI';

export default function CheckInPage({ showToast, currentEmployee }) {
  const [shifts, setShifts] = useState([]);
  const [myAttendances, setMyAttendances] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState(
    currentEmployee?.shift_id ? String(currentEmployee.shift_id) : ''
  );
  const [notes, setNotes] = useState('');
  const [locationText, setLocationText] = useState('Mendeteksi lokasi...');
  const [photoData, setPhotoData] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(new Date());

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const loadData = async () => {
    if (!currentEmployee?.id) return;
    const [shfs, atts] = await Promise.all([
      api.getShifts(),
      api.getAttendances({ employee_id: currentEmployee.id }),
    ]);
    setShifts(shfs);
    setMyAttendances(atts);
    if (!selectedShiftId && currentEmployee.shift_id) {
      setSelectedShiftId(String(currentEmployee.shift_id));
    }
  };

  useEffect(() => {
    loadData();
    detectLocation();
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => {
      clearInterval(timer);
      stopCamera();
    };
  }, [currentEmployee?.id]);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setLocationText('Kantor Pusat (Geolocation tidak didukung)');
      return;
    }
    setLocationText('Mendeteksi lokasi...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setLocationText(`GPS (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`);
      },
      () => {
        setLocationText('Kantor Pusat (Lokasi Manual)');
      },
      { timeout: 6000 }
    );
  };

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setCameraOn(true);
      setTimeout(() => {
        if (videoRef.current) videoRef.current.srcObject = stream;
      }, 100);
    } catch {
      showToast('Kamera tidak tersedia atau izin ditolak. Silakan gunakan Upload Foto.', 'error');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  };

  const takePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 360;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0, 480, 360);
    setPhotoData(canvas.toDataURL('image/jpeg', 0.75));
    stopCamera();
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG/PNG).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxW = 640;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhotoData(canvas.toDataURL('image/jpeg', 0.75));
        stopCamera();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCheckIn = async () => {
    if (!currentEmployee?.id) return;
    if (!photoData) {
      return showToast('Bukti foto wajib disertakan sebelum absen masuk.', 'error');
    }
    setSubmitting(true);
    try {
      const res = await api.checkIn({
        employee_id: Number(currentEmployee.id),
        shift_id: selectedShiftId ? Number(selectedShiftId) : undefined,
        location: locationText,
        photo: photoData,
        notes,
      });
      showToast(res.message);
      setNotes('');
      setPhotoData('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    if (!currentEmployee?.id) return;
    if (!photoData) {
      return showToast('Bukti foto wajib disertakan sebelum absen pulang.', 'error');
    }
    setSubmitting(true);
    try {
      const res = await api.checkOut({
        employee_id: Number(currentEmployee.id),
        location: locationText,
        photo: photoData,
        notes,
      });
      showToast(res.message);
      setNotes('');
      setPhotoData('');
      await loadData();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const todayRecord = myAttendances.find((a) => a.date === todayStr);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Form Absen Karyawan */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs space-y-5">
        <div className="text-center pb-4 border-b border-slate-100">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-medium mb-2">
            <Clock className="w-3.5 h-3.5" />
            {now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <div className="text-4xl font-bold tracking-tight text-slate-900 font-mono">
            {now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        </div>

        {/* Info Karyawan Login */}
        <div className="flex items-center gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <Avatar name={currentEmployee?.name} color={currentEmployee?.avatar_color} size="md" />
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{currentEmployee?.name}</p>
            <p className="text-xs text-slate-500">
              {currentEmployee?.nip} • {currentEmployee?.department_name || 'Tanpa Divisi'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Shift Kerja</label>
            <select
              value={selectedShiftId}
              onChange={(e) => setSelectedShiftId(e.target.value)}
              disabled={Boolean(todayRecord?.check_in)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
            >
              <option value="">-- Default Karyawan --</option>
              {shifts.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.start_time} - {s.end_time})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Lokasi Absensi</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="truncate">{locationText}</span>
              </div>
              <button
                type="button"
                onClick={detectLocation}
                className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
                title="Deteksi ulang lokasi"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Bukti Foto Wajib */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-sm font-medium text-slate-700">
                Bukti Foto <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] text-slate-400">Wajib untuk verifikasi Admin</span>
            </div>

            {!cameraOn && !photoData && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={startCamera}
                  className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40 text-xs font-medium text-slate-700 transition"
                >
                  <Camera className="w-4 h-4 text-emerald-600" /> Buka Kamera
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 text-xs font-medium text-slate-700 transition"
                >
                  <Upload className="w-4 h-4 text-blue-600" /> Upload Foto
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="user"
              onChange={handleFileUpload}
              className="hidden"
            />

            {cameraOn && (
              <div className="space-y-2">
                <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl bg-black h-48 object-cover" />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={takePhoto}
                    className="flex-1 py-2 bg-emerald-600 text-white rounded-xl text-xs font-medium hover:bg-emerald-700"
                  >
                    Ambil Foto
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-medium"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {photoData && (
              <div className="relative">
                <img src={photoData} alt="Bukti Absen" className="w-full h-44 object-cover rounded-xl border border-slate-200" />
                <button
                  type="button"
                  onClick={() => setPhotoData('')}
                  className="absolute top-2 right-2 px-2.5 py-1 bg-slate-900/75 text-white text-xs rounded-lg hover:bg-slate-900"
                >
                  Ganti Foto
                </button>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: WFO, meeting klien, dll."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          {todayRecord && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-100 text-xs text-blue-900 space-y-1.5">
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Masuk: <b>{todayRecord.check_in}</b> ({todayRecord.status})
                  {todayRecord.check_out ? ` • Pulang: ${todayRecord.check_out}` : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-600">Status Approval Admin:</span>
                <StatusBadge status={todayRecord.approval_status || 'Menunggu'} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              onClick={handleCheckIn}
              disabled={submitting || Boolean(todayRecord?.check_in)}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition"
            >
              <LogIn className="w-4 h-4" />
              Absen Masuk
            </button>
            <button
              onClick={handleCheckOut}
              disabled={submitting || !todayRecord?.check_in || Boolean(todayRecord?.check_out)}
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm shadow-sm disabled:opacity-50 transition"
            >
              <LogOut className="w-4 h-4" />
              Absen Pulang
            </button>
          </div>
        </div>
      </div>

      {/* Riwayat Absen Terbaru Milik Karyawan */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Absensi Terbaru Saya</h3>
            <p className="text-xs text-slate-500">Status persetujuan Admin & bukti foto absensi Anda</p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 text-xs uppercase">
                <th className="py-3 px-3">Tanggal</th>
                <th className="py-3 px-3">Masuk</th>
                <th className="py-3 px-3">Pulang</th>
                <th className="py-3 px-3">Kehadiran</th>
                <th className="py-3 px-3">Foto</th>
                <th className="py-3 px-3">Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {myAttendances.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-10 text-center text-slate-400">
                    Belum ada riwayat absensi.
                  </td>
                </tr>
              ) : (
                myAttendances.slice(0, 10).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 font-mono text-xs text-slate-600">{row.date}</td>
                    <td className="py-3 px-3 font-mono text-slate-700">{row.check_in || '-'}</td>
                    <td className="py-3 px-3 font-mono text-slate-700">{row.check_out || '-'}</td>
                    <td className="py-3 px-3">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="py-3 px-3">
                      {row.check_in_photo ? (
                        <img
                          src={row.check_in_photo}
                          alt="Bukti"
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                          <ImageIcon className="w-3.5 h-3.5" /> -
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={row.approval_status || 'Menunggu'} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
