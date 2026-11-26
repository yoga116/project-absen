import React, { useEffect, useState } from 'react';
import { Download, Printer, User, Users, Building2 } from 'lucide-react';
import ExcelJS from 'exceljs';
import { api } from '../api';
import { Avatar } from '../components/UI';

const MODES = [
  { id: 'person', label: 'Rekap Per Orang', icon: User },
  { id: 'team', label: 'Rekap Per Tim (Shift)', icon: Users },
  { id: 'department', label: 'Rekap Per Departemen', icon: Building2 },
];

export default function ReportsPage() {
  const today = new Date().toISOString().slice(0, 10);
  const firstDay = today.slice(0, 8) + '01';

  const [mode, setMode] = useState('person');
  const [startDate, setStartDate] = useState(firstDay);
  const [endDate, setEndDate] = useState(today);
  const [departmentId, setDepartmentId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [employeeId, setEmployeeId] = useState('');

  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [reportData, setReportData] = useState({ rows: [], by_team: [], by_department: [] });

  useEffect(() => {
    Promise.all([api.getDepartments(), api.getShifts(), api.getEmployees()])
      .then(([depts, shfs, emps]) => {
        setDepartments(depts);
        setShifts(shfs);
        setEmployees(emps.filter((e) => e.status === 'Aktif'));
      })
      .catch(() => {});
  }, []);

  const load = async () => {
    const rep = await api.getReports({
      start_date: startDate,
      end_date: endDate,
      department_id: departmentId,
      shift_id: shiftId,
      employee_id: mode === 'person' ? employeeId : '',
    });
    setReportData({
      rows: rep.rows || [],
      by_team: rep.by_team || [],
      by_department: rep.by_department || [],
    });
  };

  useEffect(() => {
    load();
  }, [startDate, endDate, departmentId, shiftId, employeeId, mode]);

  const buildExportData = () => {
    const modeLabel = MODES.find((m) => m.id === mode)?.label || 'Rekap Absensi';
    const prefix =
      mode === 'person'
        ? 'rekap-per-orang'
        : mode === 'team'
        ? 'rekap-per-tim'
        : 'rekap-per-departemen';

    if (mode === 'person') {
      return {
        modeLabel,
        prefix,
        columns: [
          { header: 'NIP', width: 14, align: 'left' },
          { header: 'Nama Karyawan', width: 24, align: 'left' },
          { header: 'Jabatan', width: 22, align: 'left' },
          { header: 'Departemen', width: 24, align: 'left' },
          { header: 'Tim / Shift', width: 20, align: 'left' },
          { header: 'Hadir', width: 10, align: 'center', sum: true },
          { header: 'Terlambat', width: 12, align: 'center', sum: true },
          { header: 'Izin', width: 10, align: 'center', sum: true },
          { header: 'Sakit', width: 10, align: 'center', sum: true },
          { header: 'Cuti', width: 10, align: 'center', sum: true },
          { header: 'Total Hadir', width: 14, align: 'center', sum: true },
          { header: 'Terlambat (Menit)', width: 18, align: 'center', sum: true },
          { header: 'Total Jam Kerja', width: 16, align: 'right', sum: true, numFmt: '0.0' },
        ],
        bodyRows: reportData.rows.map((r) => [
          r.nip,
          r.name,
          r.position || '-',
          r.department_name || '-',
          r.shift_name || '-',
          r.hadir,
          r.terlambat,
          r.izin,
          r.sakit,
          r.cuti,
          r.total_kehadiran,
          r.total_late_minutes,
          r.total_work_hours,
        ]),
      };
    }

    const groupList = mode === 'team' ? reportData.by_team : reportData.by_department;
    return {
      modeLabel,
      prefix,
      columns: [
        { header: mode === 'team' ? 'Tim / Shift' : 'Departemen', width: 28, align: 'left' },
        { header: 'Jumlah Anggota', width: 16, align: 'center', sum: true },
        { header: 'Hadir', width: 11, align: 'center', sum: true },
        { header: 'Terlambat', width: 12, align: 'center', sum: true },
        { header: 'Izin', width: 10, align: 'center', sum: true },
        { header: 'Sakit', width: 10, align: 'center', sum: true },
        { header: 'Cuti', width: 10, align: 'center', sum: true },
        { header: 'Total Kehadiran', width: 17, align: 'center', sum: true },
        { header: 'Total Terlambat (Menit)', width: 22, align: 'center', sum: true },
        { header: 'Total Jam Kerja', width: 17, align: 'right', sum: true, numFmt: '0.0' },
      ],
      bodyRows: groupList.map((g) => [
        g.name,
        g.member_count,
        g.hadir,
        g.terlambat,
        g.izin,
        g.sakit,
        g.cuti,
        g.total_kehadiran,
        g.total_late_minutes,
        g.total_work_hours,
      ]),
    };
  };

  const exportCsv = () => {
    const { prefix, columns, bodyRows } = buildExportData();
    const escapeCell = (val) => {
      const str = String(val ?? '');
      return /[;"\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const lines = [
      columns.map((c) => escapeCell(c.header)).join(';'),
      ...bodyRows.map((row) => row.map(escapeCell).join(';')),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}-${startDate}-sd-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportExcel = async () => {
    const { modeLabel, prefix, columns, bodyRows } = buildExportData();

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(modeLabel.slice(0, 31));
    ws.views = [{ state: 'frozen', ySplit: 4 }];

    const colCount = columns.length;
    const lastColLetter = ws.getColumn(colCount).letter;

    // Title & Period
    ws.mergeCells(`A1:${lastColLetter}1`);
    const titleCell = ws.getCell('A1');
    titleCell.value = `LAPORAN ABSENSI — ${modeLabel.toUpperCase()}`;
    titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FF0F172A' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
    ws.getRow(1).height = 26;

    ws.mergeCells(`A2:${lastColLetter}2`);
    const subCell = ws.getCell('A2');
    subCell.value = `Periode: ${startDate} s/d ${endDate}`;
    subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
    ws.getRow(2).height = 18;
    ws.getRow(3).height = 8;

    // Header Row (row 4)
    const headerRow = ws.getRow(4);
    headerRow.height = 28;
    columns.forEach((col, idx) => {
      ws.getColumn(idx + 1).width = col.width;
      const cell = headerRow.getCell(idx + 1);
      cell.value = col.header;
      cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } };
      cell.alignment = { vertical: 'middle', horizontal: col.align === 'left' ? 'left' : 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
        bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
        left: { style: 'thin', color: { argb: 'FF3B82F6' } },
        right: { style: 'thin', color: { argb: 'FF3B82F6' } },
      };
    });

    // Data Rows
    const thinBorder = {
      top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    };

    bodyRows.forEach((rowVals, rIdx) => {
      const row = ws.getRow(5 + rIdx);
      row.height = 22;
      const isEven = rIdx % 2 === 1;
      rowVals.forEach((val, cIdx) => {
        const col = columns[cIdx];
        const cell = row.getCell(cIdx + 1);
        cell.value = val;
        cell.font = { name: 'Calibri', size: 10.5, color: { argb: 'FF1E293B' } };
        if (isEven) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        }
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
        if (col.numFmt) cell.numFmt = col.numFmt;
        cell.border = thinBorder;
      });
    });

    // Summary Total Row
    if (bodyRows.length > 0) {
      const totalRow = ws.getRow(5 + bodyRows.length);
      totalRow.height = 24;
      columns.forEach((col, cIdx) => {
        const cell = totalRow.getCell(cIdx + 1);
        if (cIdx === 0) {
          cell.value = 'TOTAL';
        } else if (col.sum) {
          const sumVal = bodyRows.reduce((acc, r) => acc + (Number(r[cIdx]) || 0), 0);
          cell.value = col.numFmt ? +sumVal.toFixed(1) : sumVal;
        } else {
          cell.value = '';
        }
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
        cell.alignment = { vertical: 'middle', horizontal: col.align || 'left' };
        if (col.numFmt) cell.numFmt = col.numFmt;
        cell.border = {
          top: { style: 'medium', color: { argb: 'FF93C5FD' } },
          bottom: { style: 'double', color: { argb: 'FF93C5FD' } },
          left: { style: 'thin', color: { argb: 'FFBFDBFE' } },
          right: { style: 'thin', color: { argb: 'FFBFDBFE' } },
        };
      });
    }

    const buffer = await wb.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}-${startDate}-sd-${endDate}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeGroupRows = mode === 'team' ? reportData.by_team : reportData.by_department;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Laporan & Rekapitulasi Absensi</h2>
          <p className="text-sm text-slate-500">
            Rekap absensi per orang, per tim (shift), maupun per departemen, siap ekspor CSV atau cetak.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={exportExcel}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-xs"
          >
            <Download className="w-4 h-4" /> Export Excel (.xlsx)
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold rounded-xl shadow-xs"
          >
            <Printer className="w-4 h-4" /> Cetak
          </button>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-2 no-print">
        {MODES.map((m) => {
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition ${
                active
                  ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <m.icon className="w-4 h-4" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div
        className={`bg-white p-4 rounded-2xl border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 ${
          mode === 'person' ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
        } gap-3 no-print`}
      >
        <div>
          <label className="block text-xs text-slate-500 mb-1">Dari Tanggal</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Sampai Tanggal</label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          />
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Departemen</label>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          >
            <option value="">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Tim / Shift</label>
          <select
            value={shiftId}
            onChange={(e) => setShiftId(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
          >
            <option value="">Semua Tim / Shift</option>
            {shifts.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        {mode === 'person' && (
          <div>
            <label className="block text-xs text-slate-500 mb-1">Karyawan</label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            >
              <option value="">Semua Karyawan</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.nip} — {emp.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Print Header */}
      <div className="hidden print:block mb-4">
        <h1 className="text-lg font-bold">
          {MODES.find((m) => m.id === mode)?.label}
        </h1>
        <p className="text-sm text-slate-600">Periode: {startDate} s/d {endDate}</p>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          {mode === 'person' ? (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Karyawan</th>
                  <th className="py-3.5 px-4">Departemen</th>
                  <th className="py-3.5 px-4">Tim / Shift</th>
                  <th className="py-3.5 px-3 text-center">Hadir</th>
                  <th className="py-3.5 px-3 text-center">Terlambat</th>
                  <th className="py-3.5 px-3 text-center">Izin</th>
                  <th className="py-3.5 px-3 text-center">Sakit</th>
                  <th className="py-3.5 px-3 text-center">Cuti</th>
                  <th className="py-3.5 px-3 text-center">Total Hadir</th>
                  <th className="py-3.5 px-4 text-right">Jam Kerja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.length === 0 ? (
                  <tr>
                    <td colSpan="10" className="py-10 text-center text-slate-400">
                      Tidak ada data pada periode/filter ini.
                    </td>
                  </tr>
                ) : (
                  reportData.rows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={r.name} color={r.avatar_color} size="sm" />
                          <div>
                            <p className="font-medium text-slate-900">{r.name}</p>
                            <p className="text-xs text-slate-400">{r.nip}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{r.department_name || '-'}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{r.shift_name || '-'}</td>
                      <td className="py-3 px-3 text-center font-semibold text-emerald-600">{r.hadir}</td>
                      <td className="py-3 px-3 text-center font-semibold text-amber-600">
                        {r.terlambat}
                        {r.total_late_minutes > 0 && (
                          <span className="block text-[10px] font-normal text-slate-400">
                            ({r.total_late_minutes}m)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center text-sky-600">{r.izin}</td>
                      <td className="py-3 px-3 text-center text-rose-600">{r.sakit}</td>
                      <td className="py-3 px-3 text-center text-purple-600">{r.cuti}</td>
                      <td className="py-3 px-3 text-center font-bold text-slate-900">{r.total_kehadiran}</td>
                      <td className="py-3 px-4 text-right font-mono text-slate-700">{r.total_work_hours} jam</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">{mode === 'team' ? 'Tim / Shift' : 'Departemen'}</th>
                  <th className="py-3.5 px-3 text-center">Anggota</th>
                  <th className="py-3.5 px-3 text-center">Hadir</th>
                  <th className="py-3.5 px-3 text-center">Terlambat</th>
                  <th className="py-3.5 px-3 text-center">Izin</th>
                  <th className="py-3.5 px-3 text-center">Sakit</th>
                  <th className="py-3.5 px-3 text-center">Cuti</th>
                  <th className="py-3.5 px-3 text-center">Total Hadir</th>
                  <th className="py-3.5 px-4 text-right">Total Jam Kerja</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeGroupRows.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="py-10 text-center text-slate-400">
                      Tidak ada data rekap pada periode/filter ini.
                    </td>
                  </tr>
                ) : (
                  activeGroupRows.map((g) => (
                    <tr key={g.key} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">{g.name}</td>
                      <td className="py-3.5 px-3 text-center text-slate-600">{g.member_count} org</td>
                      <td className="py-3.5 px-3 text-center font-semibold text-emerald-600">{g.hadir}</td>
                      <td className="py-3.5 px-3 text-center font-semibold text-amber-600">
                        {g.terlambat}
                        {g.total_late_minutes > 0 && (
                          <span className="block text-[10px] font-normal text-slate-400">
                            ({g.total_late_minutes}m)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center text-sky-600">{g.izin}</td>
                      <td className="py-3.5 px-3 text-center text-rose-600">{g.sakit}</td>
                      <td className="py-3.5 px-3 text-center text-purple-600">{g.cuti}</td>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-900">{g.total_kehadiran}</td>
                      <td className="py-3.5 px-4 text-right font-mono text-slate-700">{g.total_work_hours} jam</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
