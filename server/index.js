const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const {
  initDb,
  queryAll,
  queryOne,
  run,
  getLocalDateStr,
  hashPassword,
  verifyPassword,
  hashToken,
} = require('./db');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

function getClientIp(req) {
  return (
    (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    ''
  );
}

function logSecurityEvent(userId, username, eventType, detail, req) {
  run(
    `INSERT INTO security_logs (user_id, username, event_type, detail, ip_address, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      userId || null,
      username || '',
      eventType,
      detail || '',
      getClientIp(req),
      (req.headers['user-agent'] || '').slice(0, 255),
      new Date().toISOString(),
    ]
  );
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const reqDeviceId = (req.headers['x-device-id'] || '').toString().trim();
  const reqUa = (req.headers['user-agent'] || '').toString().slice(0, 255);

  if (!token) {
    return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
  }

  const session = queryOne(
    `SELECT s.*, u.username, u.role, u.employee_id, u.display_name, u.is_blocked, u.blocked_reason
     FROM auth_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?`,
    [hashToken(token)]
  );

  if (!session) {
    return res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
  }

  if (session.is_blocked) {
    return res.status(403).json({
      error: `Akun Anda diblokir: ${session.blocked_reason || 'Aktivitas mencurigakan'}. Hanya Admin yang dapat membuka blokir.`,
      code: 'ACCOUNT_BLOCKED',
    });
  }

  if (session.revoked) {
    return res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
  }

  // Anti-copy token check: token must match bound device_id & User-Agent
  if (!reqDeviceId || session.device_id !== reqDeviceId || session.user_agent !== reqUa) {
    run('UPDATE auth_sessions SET revoked = 1 WHERE user_id = ?', [session.user_id]);
    if (session.role !== 'admin') {
      run(
        `UPDATE users SET is_blocked = 1, blocked_reason = ?, blocked_at = ? WHERE id = ?`,
        [
          'Terdeteksi penyalinan/penggunaan token dari perangkat atau browser lain.',
          new Date().toISOString(),
          session.user_id,
        ]
      );
    }
    logSecurityEvent(
      session.user_id,
      session.username,
      'TOKEN_COPY_DETECTED',
      `Token dicoba dari perangkat/browser berbeda (expected device=${session.device_id.slice(0, 8)}..., got=${reqDeviceId.slice(0, 8) || 'none'})`,
      req
    );
    return res.status(403).json({
      error:
        'AKSES DIBLOKIR! Terdeteksi penggunaan token dari perangkat/browser lain (indikasi penyalinan token). Hanya Admin yang dapat membuka blokir akun ini.',
      code: 'TOKEN_THEFT_BLOCKED',
    });
  }

  run('UPDATE auth_sessions SET last_used_at = ? WHERE id = ?', [
    new Date().toISOString(),
    session.id,
  ]);

  req.user = {
    id: session.user_id,
    username: session.username,
    role: session.role,
    employee_id: session.employee_id,
    display_name: session.display_name,
  };
  req.sessionId = session.id;
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Akses ditolak. Fitur ini hanya untuk Admin.' });
  }
  next();
}

// ---------------- AUTH (PUBLIC & SESSION) ----------------
app.get('/api/auth/public-info', (req, res) => {
  const row = queryOne("SELECT value FROM settings WHERE key = 'company_name'");
  res.json({ company_name: row?.value || 'AbsenKu' });
});

app.post('/api/auth/login', (req, res) => {
  const { username, password, device_id } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Username/NIP dan password wajib diisi.' });
  }
  if (!device_id) {
    return res.status(400).json({ error: 'Identitas perangkat tidak valid.' });
  }

  let user = queryOne('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
  if (!user) {
    const empByEmail = queryOne('SELECT id FROM employees WHERE LOWER(email) = LOWER(?)', [
      username.trim(),
    ]);
    if (empByEmail) {
      user = queryOne('SELECT * FROM users WHERE employee_id = ? AND role = ?', [
        empByEmail.id,
        'employee',
      ]);
    }
  }

  if (!user) {
    return res.status(401).json({ error: 'Username/NIP atau password salah.' });
  }

  if (user.is_blocked) {
    return res.status(403).json({
      error: `Akun Anda sedang diblokir (${user.blocked_reason || 'Keamanan'}). Hanya Admin yang dapat membuka blokir.`,
      code: 'ACCOUNT_BLOCKED',
    });
  }

  if (!verifyPassword(password, user.password_hash)) {
    logSecurityEvent(user.id, user.username, 'LOGIN_FAILED', 'Password salah', req);
    return res.status(401).json({ error: 'Username/NIP atau password salah.' });
  }

  let employee = null;
  if (user.role === 'employee' && user.employee_id) {
    employee = queryOne(
      `SELECT e.*, d.name AS department_name, s.name AS shift_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       WHERE e.id = ?`,
      [user.employee_id]
    );
    if (!employee || employee.status !== 'Aktif') {
      return res.status(403).json({ error: 'Akun karyawan tidak aktif. Hubungi Admin.' });
    }
  }

  // Revoke previous active sessions so only 1 bound session is active
  run('UPDATE auth_sessions SET revoked = 1 WHERE user_id = ?', [user.id]);

  const token = crypto.randomBytes(32).toString('hex');
  const ua = (req.headers['user-agent'] || '').toString().slice(0, 255);
  const nowIso = new Date().toISOString();

  run(
    `INSERT INTO auth_sessions (user_id, token_hash, device_id, user_agent, ip_address, revoked, created_at, last_used_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    [user.id, hashToken(token), String(device_id), ua, getClientIp(req), nowIso, nowIso]
  );

  logSecurityEvent(user.id, user.username, 'LOGIN_SUCCESS', `Login berhasil (${user.role})`, req);

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      employee_id: user.employee_id,
      display_name: user.display_name,
    },
    employee,
  });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  let employee = null;
  if (req.user.role === 'employee' && req.user.employee_id) {
    employee = queryOne(
      `SELECT e.*, d.name AS department_name, s.name AS shift_name
       FROM employees e
       LEFT JOIN departments d ON d.id = e.department_id
       LEFT JOIN shifts s ON s.id = e.shift_id
       WHERE e.id = ?`,
      [req.user.employee_id]
    );
  }
  res.json({ user: req.user, employee });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  run('UPDATE auth_sessions SET revoked = 1 WHERE id = ?', [req.sessionId]);
  res.json({ message: 'Berhasil keluar.' });
});

// Protect all other /api routes
app.use('/api', (req, res, next) => {
  if (req.path === '/auth/login' || req.path === '/auth/public-info') {
    return next();
  }
  return requireAuth(req, res, next);
});

// ---------------- SECURITY (ADMIN ONLY) ----------------
app.get('/api/security/overview', requireAdmin, (req, res) => {
  const blockedUsers = queryAll(
    `SELECT u.id, u.username, u.role, u.display_name, u.employee_id, u.is_blocked, u.blocked_reason, u.blocked_at,
            e.nip, d.name AS department_name
     FROM users u
     LEFT JOIN employees e ON e.id = u.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE u.is_blocked = 1
     ORDER BY u.blocked_at DESC`
  );
  const logs = queryAll('SELECT * FROM security_logs ORDER BY id DESC LIMIT 50');
  res.json({ blockedUsers, logs });
});

app.post('/api/security/unblock/:userId', requireAdmin, (req, res) => {
  const target = queryOne('SELECT * FROM users WHERE id = ?', [req.params.userId]);
  if (!target) return res.status(404).json({ error: 'Akun tidak ditemukan.' });

  run('UPDATE users SET is_blocked = 0, blocked_reason = ?, blocked_at = ? WHERE id = ?', [
    '',
    '',
    target.id,
  ]);
  run('UPDATE auth_sessions SET revoked = 1 WHERE user_id = ?', [target.id]);
  logSecurityEvent(
    target.id,
    target.username,
    'ADMIN_UNBLOCK',
    `Blokir dibuka oleh ${req.user.display_name}`,
    req
  );
  res.json({ message: `Blokir akun ${target.display_name} berhasil dibuka.` });
});

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
}

function calcWorkMinutes(checkIn, checkOut) {
  if (!checkIn || !checkOut) return 0;
  let diff = parseTimeToMinutes(checkOut) - parseTimeToMinutes(checkIn);
  if (diff < 0) diff += 24 * 60;
  return diff;
}

// ---------------- DASHBOARD ----------------
app.get('/api/dashboard', requireAdmin, (req, res) => {
  const today = req.query.date || getLocalDateStr();
  const totalEmployees = queryOne("SELECT COUNT(*) AS cnt FROM employees WHERE status = 'Aktif'").cnt;

  const todayAttendances = queryAll(
    `SELECT a.*, e.name AS employee_name, e.nip, e.avatar_color, e.position,
            d.name AS department_name, s.name AS shift_name, s.start_time, s.end_time
     FROM attendances a
     JOIN employees e ON e.id = a.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     LEFT JOIN shifts s ON s.id = a.shift_id
     WHERE a.date = ?
     ORDER BY a.created_at DESC`,
    [today]
  );

  const approvedLeavesToday = queryAll(
    `SELECT l.*, e.name AS employee_name, e.nip, d.name AS department_name
     FROM leave_requests l
     JOIN employees e ON e.id = l.employee_id
     LEFT JOIN departments d ON d.id = e.department_id
     WHERE l.status = 'Disetujui' AND l.start_date <= ? AND l.end_date >= ?`,
    [today, today]
  );

  const pendingLeaves = queryOne("SELECT COUNT(*) AS cnt FROM leave_requests WHERE status = 'Menunggu'").cnt;
  const pendingApprovals = queryOne("SELECT COUNT(*) AS cnt FROM attendances WHERE approval_status = 'Menunggu'").cnt;
  const blockedUsersCount = queryOne('SELECT COUNT(*) AS cnt FROM users WHERE is_blocked = 1').cnt;

  const hadirCount = todayAttendances.filter((a) => a.status === 'Hadir').length;
  const terlambatCount = todayAttendances.filter((a) => a.status === 'Terlambat').length;
  const leaveAttendanceCount = todayAttendances.filter((a) => ['Izin', 'Sakit', 'Cuti'].includes(a.status)).length;
  const izinCount = approvedLeavesToday.length + leaveAttendanceCount;
  const checkedInIds = new Set([
    ...todayAttendances.map((a) => a.employee_id),
    ...approvedLeavesToday.map((l) => l.employee_id),
  ]);
  const belumAbsenCount = Math.max(0, totalEmployees - checkedInIds.size);

  // Weekly trend (last 7 days)
  const weekly = [];
  const baseDate = new Date(today + 'T00:00:00');
  for (let i = 6; i >= 0; i--) {
    const d = new Date(baseDate);
    d.setDate(baseDate.getDate() - i);
    const dStr = getLocalDateStr(d);
    const rows = queryAll('SELECT status FROM attendances WHERE date = ?', [dStr]);
    weekly.push({
      date: dStr,
      label: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
      hadir: rows.filter((r) => r.status === 'Hadir').length,
      terlambat: rows.filter((r) => r.status === 'Terlambat').length,
      izin: rows.filter((r) => ['Izin', 'Sakit', 'Cuti'].includes(r.status)).length,
    });
  }

  res.json({
    date: today,
    stats: {
      totalEmployees,
      hadir: hadirCount,
      terlambat: terlambatCount,
      izin: izinCount,
      belumAbsen: belumAbsenCount,
      pendingLeaves,
      pendingApprovals,
      blockedUsersCount,
    },
    recentAttendances: todayAttendances.slice(0, 8),
    weekly,
  });
});

// ---------------- ATTENDANCES ----------------
app.get('/api/attendances', (req, res) => {
  const { date, start_date, end_date, department_id, employee_id, status, approval_status } = req.query;
  let sql = `
    SELECT a.*, e.name AS employee_name, e.nip, e.avatar_color, e.position,
           d.id AS department_id, d.name AS department_name,
           s.name AS shift_name, s.start_time AS shift_start, s.end_time AS shift_end
    FROM attendances a
    JOIN employees e ON e.id = a.employee_id
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN shifts s ON s.id = a.shift_id
    WHERE 1=1
  `;
  const params = [];

  if (date) {
    sql += ' AND a.date = ?';
    params.push(date);
  }
  if (start_date) {
    sql += ' AND a.date >= ?';
    params.push(start_date);
  }
  if (end_date) {
    sql += ' AND a.date <= ?';
    params.push(end_date);
  }
  if (department_id) {
    sql += ' AND e.department_id = ?';
    params.push(Number(department_id));
  }
  if (req.user.role !== 'admin') {
    sql += ' AND a.employee_id = ?';
    params.push(Number(req.user.employee_id));
  } else if (employee_id) {
    sql += ' AND a.employee_id = ?';
    params.push(Number(employee_id));
  }
  if (status) {
    sql += ' AND a.status = ?';
    params.push(status);
  }
  if (approval_status) {
    sql += ' AND a.approval_status = ?';
    params.push(approval_status);
  }

  sql += ' ORDER BY a.date DESC, a.check_in DESC';
  res.json(queryAll(sql, params));
});

app.post('/api/attendances/check-in', (req, res) => {
  const { shift_id, location, photo, notes, custom_time, custom_date } = req.body;
  const employee_id = req.user.role === 'admin' ? req.body.employee_id : req.user.employee_id;
  if (!employee_id) return res.status(400).json({ error: 'Karyawan wajib dipilih.' });
  if (!photo) return res.status(400).json({ error: 'Bukti foto wajib disertakan saat absen masuk.' });

  const emp = queryOne('SELECT * FROM employees WHERE id = ?', [employee_id]);
  if (!emp) return res.status(404).json({ error: 'Karyawan tidak ditemukan.' });

  const now = new Date();
  const dateStr = custom_date || getLocalDateStr(now);
  const timeStr =
    custom_time ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const existing = queryOne('SELECT * FROM attendances WHERE employee_id = ? AND date = ?', [
    employee_id,
    dateStr,
  ]);
  if (existing && existing.check_in) {
    return res.status(400).json({ error: `${emp.name} sudah melakukan absen masuk hari ini (${existing.check_in}).` });
  }

  const usedShiftId = shift_id || emp.shift_id || 1;
  const shift = queryOne('SELECT * FROM shifts WHERE id = ?', [usedShiftId]);

  let status = 'Hadir';
  let lateMinutes = 0;
  if (shift) {
    const startMins = parseTimeToMinutes(shift.start_time);
    const checkInMins = parseTimeToMinutes(timeStr);
    const diff = checkInMins - startMins;
    if (diff > (shift.late_tolerance_minutes || 0)) {
      status = 'Terlambat';
      lateMinutes = diff;
    }
  }

  const result = run(
    `INSERT INTO attendances
     (employee_id, date, shift_id, check_in, status, late_minutes, check_in_location, check_in_photo, approval_status, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu', ?, ?)`,
    [
      employee_id,
      dateStr,
      usedShiftId,
      timeStr,
      status,
      lateMinutes,
      location || 'Kantor Pusat',
      photo,
      notes || '',
      new Date().toISOString(),
    ]
  );

  res.status(201).json({
    id: result.id,
    message: `Absen masuk ${emp.name} berhasil dicatat (${status}) dan menunggu persetujuan Admin.`,
    status,
    approval_status: 'Menunggu',
    late_minutes: lateMinutes,
    check_in: timeStr,
  });
});

app.post('/api/attendances/check-out', (req, res) => {
  const { location, photo, notes, custom_time, custom_date } = req.body;
  const employee_id = req.user.role === 'admin' ? req.body.employee_id : req.user.employee_id;
  if (!employee_id) return res.status(400).json({ error: 'Karyawan wajib dipilih.' });
  if (!photo) return res.status(400).json({ error: 'Bukti foto wajib disertakan saat absen pulang.' });

  const now = new Date();
  const dateStr = custom_date || getLocalDateStr(now);
  const timeStr =
    custom_time ||
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const existing = queryOne('SELECT * FROM attendances WHERE employee_id = ? AND date = ?', [
    employee_id,
    dateStr,
  ]);
  if (!existing) {
    return res.status(400).json({ error: 'Belum ada data absen masuk hari ini.' });
  }
  if (existing.check_out) {
    return res.status(400).json({ error: `Sudah melakukan absen pulang hari ini (${existing.check_out}).` });
  }

  const workMinutes = calcWorkMinutes(existing.check_in, timeStr);
  const mergedNotes = notes ? (existing.notes ? `${existing.notes} | Pulang: ${notes}` : notes) : existing.notes;

  run(
    `UPDATE attendances SET check_out = ?, work_minutes = ?, check_out_location = ?, check_out_photo = ?, notes = ? WHERE id = ?`,
    [timeStr, workMinutes, location || 'Kantor Pusat', photo, mergedNotes, existing.id]
  );

  res.json({
    message: 'Absen pulang berhasil dicatat beserta bukti foto.',
    check_out: timeStr,
    work_minutes: workMinutes,
  });
});

app.post('/api/attendances', requireAdmin, (req, res) => {
  const { employee_id, date, shift_id, check_in, check_out, status, notes, check_in_location } = req.body;
  if (!employee_id || !date || !status) {
    return res.status(400).json({ error: 'Karyawan, tanggal, dan status wajib diisi.' });
  }

  const existing = queryOne('SELECT id FROM attendances WHERE employee_id = ? AND date = ?', [
    employee_id,
    date,
  ]);
  if (existing) {
    return res.status(400).json({ error: 'Data absensi untuk karyawan dan tanggal tersebut sudah ada.' });
  }

  let lateMinutes = 0;
  if (shift_id && check_in && (status === 'Hadir' || status === 'Terlambat')) {
    const shift = queryOne('SELECT * FROM shifts WHERE id = ?', [shift_id]);
    if (shift) {
      const diff = parseTimeToMinutes(check_in) - parseTimeToMinutes(shift.start_time);
      if (diff > (shift.late_tolerance_minutes || 0)) lateMinutes = diff;
    }
  }
  const workMinutes = calcWorkMinutes(check_in, check_out);

  const result = run(
    `INSERT INTO attendances
     (employee_id, date, shift_id, check_in, check_out, status, late_minutes, work_minutes, check_in_location, approval_status, approved_by, approved_at, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Disetujui', 'Admin', ?, ?, ?)`,
    [
      employee_id,
      date,
      shift_id || null,
      check_in || null,
      check_out || null,
      status,
      lateMinutes,
      workMinutes,
      check_in_location || 'Input Manual Admin',
      new Date().toISOString(),
      notes || '',
      new Date().toISOString(),
    ]
  );
  res.status(201).json({ id: result.id, message: 'Data absensi berhasil ditambahkan.' });
});

app.put('/api/attendances/:id/approval', requireAdmin, (req, res) => {
  const { approval_status, approved_by, approval_note } = req.body;
  if (!['Menunggu', 'Disetujui', 'Ditolak'].includes(approval_status)) {
    return res.status(400).json({ error: 'Status persetujuan tidak valid.' });
  }
  const existing = queryOne('SELECT * FROM attendances WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Data absensi tidak ditemukan.' });

  const approvedAt = approval_status === 'Menunggu' ? '' : new Date().toISOString();
  run(
    `UPDATE attendances SET approval_status = ?, approved_by = ?, approved_at = ?, approval_note = ? WHERE id = ?`,
    [approval_status, approved_by || 'Admin', approvedAt, approval_note || '', req.params.id]
  );
  res.json({ message: `Absensi berhasil di-${approval_status === 'Disetujui' ? 'setujui' : approval_status === 'Ditolak' ? 'tolak' : 'reset'}.` });
});

app.put('/api/attendances/:id', requireAdmin, (req, res) => {
  const { check_in, check_out, status, shift_id, notes } = req.body;
  const existing = queryOne('SELECT * FROM attendances WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Data absensi tidak ditemukan.' });

  const newIn = check_in !== undefined ? check_in : existing.check_in;
  const newOut = check_out !== undefined ? check_out : existing.check_out;
  const newShift = shift_id !== undefined ? shift_id : existing.shift_id;
  const newStatus = status || existing.status;

  let lateMinutes = 0;
  if (newShift && newIn && (newStatus === 'Hadir' || newStatus === 'Terlambat')) {
    const shift = queryOne('SELECT * FROM shifts WHERE id = ?', [newShift]);
    if (shift) {
      const diff = parseTimeToMinutes(newIn) - parseTimeToMinutes(shift.start_time);
      if (diff > (shift.late_tolerance_minutes || 0)) lateMinutes = diff;
    }
  }
  const workMinutes = calcWorkMinutes(newIn, newOut);

  run(
    `UPDATE attendances SET check_in = ?, check_out = ?, status = ?, shift_id = ?, late_minutes = ?, work_minutes = ?, notes = ? WHERE id = ?`,
    [newIn, newOut, newStatus, newShift, lateMinutes, workMinutes, notes !== undefined ? notes : existing.notes, req.params.id]
  );
  res.json({ message: 'Data absensi berhasil diperbarui.' });
});

app.delete('/api/attendances/:id', requireAdmin, (req, res) => {
  run('DELETE FROM attendances WHERE id = ?', [req.params.id]);
  res.json({ message: 'Data absensi berhasil dihapus.' });
});

// ---------------- EMPLOYEES ----------------
app.get('/api/employees', requireAdmin, (req, res) => {
  const rows = queryAll(`
    SELECT e.*, d.name AS department_name, d.code AS department_code,
           s.name AS shift_name, s.start_time AS shift_start, s.end_time AS shift_end,
           u.id AS user_id, u.is_blocked, u.blocked_reason
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN shifts s ON s.id = e.shift_id
    LEFT JOIN users u ON u.employee_id = e.id AND u.role = 'employee'
    ORDER BY e.id DESC
  `);
  res.json(rows);
});

app.post('/api/employees', requireAdmin, (req, res) => {
  const { nip, name, email, phone, department_id, position, shift_id, status, join_date, avatar_color, password } = req.body;
  if (!nip || !name) return res.status(400).json({ error: 'NIP/ID dan Nama wajib diisi.' });

  const dup = queryOne('SELECT id FROM employees WHERE nip = ?', [nip]);
  if (dup) return res.status(400).json({ error: `NIP ${nip} sudah terdaftar.` });

  const colors = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#e11d48'];
  const pickedColor = avatar_color || colors[Math.floor(Math.random() * colors.length)];

  const result = run(
    `INSERT INTO employees (nip, name, email, phone, department_id, position, shift_id, status, join_date, avatar_color, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      nip,
      name,
      email || '',
      phone || '',
      department_id || null,
      position || '',
      shift_id || null,
      status || 'Aktif',
      join_date || getLocalDateStr(),
      pickedColor,
      new Date().toISOString(),
    ]
  );
  run(
    `INSERT OR IGNORE INTO users (username, password_hash, role, employee_id, display_name, created_at)
     VALUES (?, ?, 'employee', ?, ?, ?)`,
    [nip, hashPassword(password || '123456'), result.id, name, new Date().toISOString()]
  );
  res.status(201).json({ id: result.id, message: 'Karyawan berhasil ditambahkan.' });
});

app.put('/api/employees/:id', requireAdmin, (req, res) => {
  const { nip, name, email, phone, department_id, position, shift_id, status, join_date, avatar_color, password } = req.body;
  const existing = queryOne('SELECT * FROM employees WHERE id = ?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: 'Karyawan tidak ditemukan.' });

  run(
    `UPDATE employees SET nip = ?, name = ?, email = ?, phone = ?, department_id = ?, position = ?, shift_id = ?, status = ?, join_date = ?, avatar_color = ? WHERE id = ?`,
    [
      nip || existing.nip,
      name || existing.name,
      email ?? existing.email,
      phone ?? existing.phone,
      department_id ?? existing.department_id,
      position ?? existing.position,
      shift_id ?? existing.shift_id,
      status || existing.status,
      join_date || existing.join_date,
      avatar_color || existing.avatar_color,
      req.params.id,
    ]
  );
  if (password) {
    run(
      'UPDATE users SET username = ?, display_name = ?, password_hash = ? WHERE employee_id = ? AND role = ?',
      [nip || existing.nip, name || existing.name, hashPassword(password), req.params.id, 'employee']
    );
  } else {
    run(
      'UPDATE users SET username = ?, display_name = ? WHERE employee_id = ? AND role = ?',
      [nip || existing.nip, name || existing.name, req.params.id, 'employee']
    );
  }
  res.json({ message: 'Data karyawan berhasil diperbarui.' });
});

app.delete('/api/employees/:id', requireAdmin, (req, res) => {
  const user = queryOne('SELECT id FROM users WHERE employee_id = ? AND role = ?', [req.params.id, 'employee']);
  if (user) {
    run('DELETE FROM auth_sessions WHERE user_id = ?', [user.id]);
    run('DELETE FROM users WHERE id = ?', [user.id]);
  }
  run('DELETE FROM attendances WHERE employee_id = ?', [req.params.id]);
  run('DELETE FROM leave_requests WHERE employee_id = ?', [req.params.id]);
  run('DELETE FROM employees WHERE id = ?', [req.params.id]);
  res.json({ message: 'Karyawan berhasil dihapus.' });
});

// ---------------- DEPARTMENTS ----------------
app.get('/api/departments', (req, res) => {
  const rows = queryAll(`
    SELECT d.*, (SELECT COUNT(*) FROM employees e WHERE e.department_id = d.id) AS employee_count
    FROM departments d
    ORDER BY d.name ASC
  `);
  res.json(rows);
});

app.post('/api/departments', requireAdmin, (req, res) => {
  const { name, code, manager, description } = req.body;
  if (!name || !code) return res.status(400).json({ error: 'Nama dan kode departemen wajib diisi.' });
  try {
    const result = run(
      'INSERT INTO departments (name, code, manager, description, created_at) VALUES (?, ?, ?, ?, ?)',
      [name, code.toUpperCase(), manager || '', description || '', new Date().toISOString()]
    );
    res.status(201).json({ id: result.id, message: 'Departemen berhasil ditambahkan.' });
  } catch (err) {
    res.status(400).json({ error: 'Nama departemen sudah ada.' });
  }
});

app.put('/api/departments/:id', requireAdmin, (req, res) => {
  const { name, code, manager, description } = req.body;
  run('UPDATE departments SET name = ?, code = ?, manager = ?, description = ? WHERE id = ?', [
    name,
    code.toUpperCase(),
    manager || '',
    description || '',
    req.params.id,
  ]);
  res.json({ message: 'Departemen berhasil diperbarui.' });
});

app.delete('/api/departments/:id', requireAdmin, (req, res) => {
  run('UPDATE employees SET department_id = NULL WHERE department_id = ?', [req.params.id]);
  run('DELETE FROM departments WHERE id = ?', [req.params.id]);
  res.json({ message: 'Departemen berhasil dihapus.' });
});

// ---------------- SHIFTS ----------------
app.get('/api/shifts', (req, res) => {
  res.json(queryAll('SELECT * FROM shifts ORDER BY start_time ASC'));
});

app.post('/api/shifts', requireAdmin, (req, res) => {
  const { name, start_time, end_time, late_tolerance_minutes, color } = req.body;
  if (!name || !start_time || !end_time) {
    return res.status(400).json({ error: 'Nama, jam masuk, dan jam pulang wajib diisi.' });
  }
  try {
    const result = run(
      'INSERT INTO shifts (name, start_time, end_time, late_tolerance_minutes, color) VALUES (?, ?, ?, ?, ?)',
      [name, start_time, end_time, Number(late_tolerance_minutes ?? 15), color || '#2563eb']
    );
    res.status(201).json({ id: result.id, message: 'Shift berhasil ditambahkan.' });
  } catch (err) {
    res.status(400).json({ error: 'Nama shift sudah ada.' });
  }
});

app.put('/api/shifts/:id', requireAdmin, (req, res) => {
  const { name, start_time, end_time, late_tolerance_minutes, color } = req.body;
  run(
    'UPDATE shifts SET name = ?, start_time = ?, end_time = ?, late_tolerance_minutes = ?, color = ? WHERE id = ?',
    [name, start_time, end_time, Number(late_tolerance_minutes ?? 15), color || '#2563eb', req.params.id]
  );
  res.json({ message: 'Shift berhasil diperbarui.' });
});

app.delete('/api/shifts/:id', requireAdmin, (req, res) => {
  run('UPDATE employees SET shift_id = NULL WHERE shift_id = ?', [req.params.id]);
  run('DELETE FROM shifts WHERE id = ?', [req.params.id]);
  res.json({ message: 'Shift berhasil dihapus.' });
});

// ---------------- LEAVE REQUESTS ----------------
app.get('/api/leaves', (req, res) => {
  let sql = `
    SELECT l.*, e.name AS employee_name, e.nip, e.avatar_color, d.name AS department_name
    FROM leave_requests l
    JOIN employees e ON e.id = l.employee_id
    LEFT JOIN departments d ON d.id = e.department_id
  `;
  const params = [];
  if (req.user.role !== 'admin') {
    sql += ' WHERE l.employee_id = ?';
    params.push(Number(req.user.employee_id));
  }
  sql += ' ORDER BY l.id DESC';
  res.json(queryAll(sql, params));
});

app.post('/api/leaves', (req, res) => {
  const { type, start_date, end_date, reason } = req.body;
  const employee_id = req.user.role === 'admin' ? req.body.employee_id : req.user.employee_id;
  if (!employee_id || !type || !start_date || !end_date) {
    return res.status(400).json({ error: 'Semua field wajib diisi.' });
  }
  const result = run(
    `INSERT INTO leave_requests (employee_id, type, start_date, end_date, reason, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'Menunggu', ?)`,
    [employee_id, type, start_date, end_date, reason || '', new Date().toISOString()]
  );
  res.status(201).json({ id: result.id, message: 'Pengajuan izin/cuti berhasil dikirim.' });
});

app.put('/api/leaves/:id/status', requireAdmin, (req, res) => {
  const { status, approved_by } = req.body;
  if (!['Disetujui', 'Ditolak', 'Menunggu'].includes(status)) {
    return res.status(400).json({ error: 'Status tidak valid.' });
  }
  run('UPDATE leave_requests SET status = ?, approved_by = ? WHERE id = ?', [
    status,
    approved_by || 'Admin HRD',
    req.params.id,
  ]);
  res.json({ message: `Pengajuan berhasil diubah menjadi ${status}.` });
});

app.delete('/api/leaves/:id', requireAdmin, (req, res) => {
  run('DELETE FROM leave_requests WHERE id = ?', [req.params.id]);
  res.json({ message: 'Pengajuan berhasil dihapus.' });
});

// ---------------- HOLIDAYS ----------------
app.get('/api/holidays', (req, res) => {
  res.json(queryAll('SELECT * FROM holidays ORDER BY date ASC'));
});

app.post('/api/holidays', requireAdmin, (req, res) => {
  const { date, name, type } = req.body;
  if (!date || !name) return res.status(400).json({ error: 'Tanggal dan nama libur wajib diisi.' });
  try {
    const result = run('INSERT INTO holidays (date, name, type) VALUES (?, ?, ?)', [
      date,
      name,
      type || 'Libur Nasional',
    ]);
    res.status(201).json({ id: result.id, message: 'Hari libur berhasil ditambahkan.' });
  } catch (err) {
    res.status(400).json({ error: 'Tanggal hari libur sudah terdaftar.' });
  }
});

app.delete('/api/holidays/:id', requireAdmin, (req, res) => {
  run('DELETE FROM holidays WHERE id = ?', [req.params.id]);
  res.json({ message: 'Hari libur berhasil dihapus.' });
});

// ---------------- SETTINGS ----------------
app.get('/api/settings', (req, res) => {
  const rows = queryAll('SELECT * FROM settings');
  const obj = {};
  for (const r of rows) obj[r.key] = r.value;
  res.json(obj);
});

app.put('/api/settings', requireAdmin, (req, res) => {
  const entries = Object.entries(req.body || {});
  for (const [k, v] of entries) {
    run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [k, String(v)]);
  }
  res.json({ message: 'Pengaturan berhasil disimpan.' });
});

// ---------------- REPORTS ----------------
app.get('/api/reports', requireAdmin, (req, res) => {
  const today = getLocalDateStr();
  const firstDay = today.slice(0, 8) + '01';
  const startDate = req.query.start_date || firstDay;
  const endDate = req.query.end_date || today;
  const departmentId = req.query.department_id;
  const shiftId = req.query.shift_id;
  const employeeId = req.query.employee_id;

  let empSql = `
    SELECT e.id, e.nip, e.name, e.position, e.avatar_color,
           e.department_id, d.name AS department_name,
           e.shift_id, s.name AS shift_name
    FROM employees e
    LEFT JOIN departments d ON d.id = e.department_id
    LEFT JOIN shifts s ON s.id = e.shift_id
    WHERE e.status = 'Aktif'
  `;
  const empParams = [];
  if (departmentId) {
    empSql += ' AND e.department_id = ?';
    empParams.push(Number(departmentId));
  }
  if (shiftId) {
    empSql += ' AND e.shift_id = ?';
    empParams.push(Number(shiftId));
  }
  if (employeeId) {
    empSql += ' AND e.id = ?';
    empParams.push(Number(employeeId));
  }
  empSql += ' ORDER BY e.name ASC';
  const employees = queryAll(empSql, empParams);

  const report = employees.map((emp) => {
    const rows = queryAll(
      'SELECT * FROM attendances WHERE employee_id = ? AND date >= ? AND date <= ?',
      [emp.id, startDate, endDate]
    );
    const leaves = queryAll(
      "SELECT * FROM leave_requests WHERE employee_id = ? AND status = 'Disetujui' AND start_date <= ? AND end_date >= ?",
      [emp.id, endDate, startDate]
    );

    const hadir = rows.filter((r) => r.status === 'Hadir').length;
    const terlambat = rows.filter((r) => r.status === 'Terlambat').length;
    const izin = rows.filter((r) => r.status === 'Izin').length + leaves.filter((l) => l.type === 'Izin').length;
    const sakit = rows.filter((r) => r.status === 'Sakit').length + leaves.filter((l) => l.type === 'Sakit').length;
    const cuti = rows.filter((r) => r.status === 'Cuti').length + leaves.filter((l) => l.type.includes('Cuti')).length;
    const totalLateMinutes = rows.reduce((sum, r) => sum + (r.late_minutes || 0), 0);
    const totalWorkMinutes = rows.reduce((sum, r) => sum + (r.work_minutes || 0), 0);

    return {
      ...emp,
      hadir,
      terlambat,
      izin,
      sakit,
      cuti,
      total_kehadiran: hadir + terlambat,
      total_late_minutes: totalLateMinutes,
      total_work_hours: +(totalWorkMinutes / 60).toFixed(1),
    };
  });

  const aggregateBy = (items, getKey, getLabel) => {
    const map = new Map();
    for (const r of items) {
      const key = getKey(r);
      if (!map.has(key)) {
        map.set(key, {
          key,
          name: getLabel(r),
          member_count: 0,
          hadir: 0,
          terlambat: 0,
          izin: 0,
          sakit: 0,
          cuti: 0,
          total_kehadiran: 0,
          total_late_minutes: 0,
          total_work_hours: 0,
        });
      }
      const acc = map.get(key);
      acc.member_count += 1;
      acc.hadir += r.hadir;
      acc.terlambat += r.terlambat;
      acc.izin += r.izin;
      acc.sakit += r.sakit;
      acc.cuti += r.cuti;
      acc.total_kehadiran += r.total_kehadiran;
      acc.total_late_minutes += r.total_late_minutes;
      acc.total_work_hours = +(acc.total_work_hours + r.total_work_hours).toFixed(1);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  };

  const byDepartment = aggregateBy(
    report,
    (r) => String(r.department_id || 'none'),
    (r) => r.department_name || 'Tanpa Departemen'
  );

  const byTeam = aggregateBy(
    report,
    (r) => String(r.shift_id || 'none'),
    (r) => r.shift_name || 'Tanpa Tim / Shift'
  );

  res.json({
    start_date: startDate,
    end_date: endDate,
    rows: report,
    by_department: byDepartment,
    by_team: byTeam,
  });
});

// Serve built frontend in production
const distPath = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(distPath, 'index.html'));
    }
  });
}

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server AbsenKu berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Gagal menginisialisasi database:', err);
    process.exit(1);
  });
