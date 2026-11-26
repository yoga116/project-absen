const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'absensi.sqlite');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, key] = stored.split(':');
  const hashBuf = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (hashBuf.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, keyBuf);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

let db = null;

function saveDb() {
  if (!db) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function run(sql, params = []) {
  db.run(sql, params);
  const res = queryOne('SELECT last_insert_rowid() AS id, changes() AS changes');
  saveDb();
  return res;
}

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function seedIfEmpty() {
  const deptCount = queryOne('SELECT COUNT(*) AS cnt FROM departments').cnt;
  if (deptCount > 0) return;

  // Settings
  const defaultSettings = [
    ['company_name', 'PT Nusantara Digital Kreatif'],
    ['company_address', 'Jl. Jend. Sudirman Kav. 52-53, Jakarta Selatan'],
    ['office_lat', '-6.225014'],
    ['office_lng', '106.809647'],
    ['max_radius_meters', '500'],
    ['allow_remote_checkin', 'true'],
  ];
  for (const [k, v] of defaultSettings) {
    db.run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v]);
  }

  // Departments
  const depts = [
    ['IT & Engineering', 'IT', 'Budi Santoso', 'Pengembangan sistem, infrastruktur, dan keamanan data'],
    ['Human Resources', 'HRD', 'Siti Rahayu', 'Rekrutmen, administrasi kepegawaian, dan budaya kerja'],
    ['Keuangan & Akuntansi', 'FIN', 'Ahmad Fauzi', 'Pengelolaan anggaran, payroll, dan laporan keuangan'],
    ['Pemasaran & Penjualan', 'MKT', 'Dewi Lestari', 'Strategi pemasaran digital, branding, dan akuisisi klien'],
    ['Operasional', 'OPS', 'Hendra Wijaya', 'Logistik, fasilitas kantor, dan operasional harian'],
  ];
  for (const d of depts) {
    db.run(
      'INSERT INTO departments (name, code, manager, description, created_at) VALUES (?, ?, ?, ?, ?)',
      [...d, new Date().toISOString()]
    );
  }

  // Shifts
  const shifts = [
    ['Shift Pagi (Reguler)', '08:00', '17:00', 15, '#2563eb'],
    ['Shift Siang', '13:00', '21:00', 15, '#7c3aed'],
    ['Shift Malam', '21:00', '06:00', 15, '#0f766e'],
  ];
  for (const s of shifts) {
    db.run(
      'INSERT INTO shifts (name, start_time, end_time, late_tolerance_minutes, color) VALUES (?, ?, ?, ?, ?)',
      s
    );
  }

  // Employees
  const emps = [
    ['EMP-001', 'Budi Santoso', 'budi.santoso@nusantara.id', '081234567801', 1, 'Lead Software Engineer', 1, 'Aktif', '2022-03-15', '#2563eb'],
    ['EMP-002', 'Siti Rahayu', 'siti.rahayu@nusantara.id', '081234567802', 2, 'HR Manager', 1, 'Aktif', '2021-07-01', '#db2777'],
    ['EMP-003', 'Ahmad Fauzi', 'ahmad.fauzi@nusantara.id', '081234567803', 3, 'Senior Accountant', 1, 'Aktif', '2023-01-10', '#059669'],
    ['EMP-004', 'Dewi Lestari', 'dewi.lestari@nusantara.id', '081234567804', 4, 'Marketing Strategist', 1, 'Aktif', '2023-05-20', '#d97706'],
    ['EMP-005', 'Hendra Wijaya', 'hendra.wijaya@nusantara.id', '081234567805', 5, 'Operations Supervisor', 2, 'Aktif', '2022-11-03', '#7c3aed'],
    ['EMP-006', 'Rina Kusuma', 'rina.kusuma@nusantara.id', '081234567806', 1, 'UI/UX Designer', 1, 'Aktif', '2024-02-12', '#0891b2'],
    ['EMP-007', 'Dimas Pratama', 'dimas.pratama@nusantara.id', '081234567807', 1, 'Backend Developer', 1, 'Aktif', '2024-06-01', '#4f46e5'],
    ['EMP-008', 'Nadia Putri', 'nadia.putri@nusantara.id', '081234567808', 4, 'Content Creator', 2, 'Aktif', '2024-08-19', '#e11d48'],
  ];
  for (const e of emps) {
    db.run(
      'INSERT INTO employees (nip, name, email, phone, department_id, position, shift_id, status, join_date, avatar_color, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [...e, new Date().toISOString()]
    );
  }

  // Sample attendance for the past 6 days + today
  const today = new Date();
  const samplePatterns = [
    { empId: 1, in: '07:52', out: '17:05', status: 'Hadir', late: 0, work: 553 },
    { empId: 2, in: '07:58', out: '17:10', status: 'Hadir', late: 0, work: 552 },
    { empId: 3, in: '08:22', out: '17:20', status: 'Terlambat', late: 22, work: 538 },
    { empId: 4, in: '08:05', out: '17:02', status: 'Hadir', late: 0, work: 537 },
    { empId: 5, in: '12:55', out: '21:05', status: 'Hadir', late: 0, work: 490 },
    { empId: 6, in: '08:35', out: '17:30', status: 'Terlambat', late: 35, work: 535 },
  ];

  for (let offset = 6; offset >= 1; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    const dateStr = getLocalDateStr(d);
    for (const p of samplePatterns) {
      db.run(
        `INSERT OR IGNORE INTO attendances
         (employee_id, date, shift_id, check_in, check_out, status, late_minutes, work_minutes, check_in_location, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [p.empId, dateStr, p.empId === 5 ? 2 : 1, p.in, p.out, p.status, p.late, p.work, 'Kantor Pusat (-6.2250, 106.8096)', 'Absensi reguler', new Date().toISOString()]
      );
    }
  }

  // Today's partial attendance so user can still test check-in/check-out
  const todayStr = getLocalDateStr(today);
  db.run(
    `INSERT OR IGNORE INTO attendances (employee_id, date, shift_id, check_in, status, late_minutes, check_in_location, notes, created_at)
     VALUES (1, ?, 1, '07:54', 'Hadir', 0, 'Kantor Pusat (-6.2250, 106.8096)', 'Tepat waktu', ?)`,
    [todayStr, new Date().toISOString()]
  );
  db.run(
    `INSERT OR IGNORE INTO attendances (employee_id, date, shift_id, check_in, status, late_minutes, check_in_location, notes, created_at)
     VALUES (2, ?, 1, '08:02', 'Hadir', 0, 'Kantor Pusat (-6.2250, 106.8096)', '', ?)`,
    [todayStr, new Date().toISOString()]
  );
  db.run(
    `INSERT OR IGNORE INTO attendances (employee_id, date, shift_id, check_in, status, late_minutes, check_in_location, notes, created_at)
     VALUES (3, ?, 1, '08:27', 'Terlambat', 27, 'Kantor Pusat (-6.2250, 106.8096)', 'Macet di perjalanan', ?)`,
    [todayStr, new Date().toISOString()]
  );

  // Sample leave requests
  db.run(
    `INSERT INTO leave_requests (employee_id, type, start_date, end_date, reason, status, approved_by, created_at)
     VALUES (7, 'Sakit', ?, ?, 'Demam dan perlu istirahat sesuai anjuran dokter', 'Disetujui', 'Siti Rahayu', ?)`,
    [todayStr, todayStr, new Date().toISOString()]
  );
  db.run(
    `INSERT INTO leave_requests (employee_id, type, start_date, end_date, reason, status, created_at)
     VALUES (8, 'Cuti Tahunan', ?, ?, 'Keperluan acara keluarga di luar kota', 'Menunggu', ?)`,
    [todayStr, todayStr, new Date().toISOString()]
  );

  // Sample holidays
  const year = today.getFullYear();
  const holidays = [
    [`${year}-01-01`, 'Tahun Baru Masehi', 'Libur Nasional'],
    [`${year}-08-17`, 'Hari Kemerdekaan RI', 'Libur Nasional'],
    [`${year}-12-25`, 'Hari Raya Natal', 'Libur Nasional'],
  ];
  for (const h of holidays) {
    db.run('INSERT OR IGNORE INTO holidays (date, name, type) VALUES (?, ?, ?)', h);
  }

  saveDb();
}

async function initDb() {
  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      code TEXT NOT NULL,
      manager TEXT DEFAULT '',
      description TEXT DEFAULT '',
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS shifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      late_tolerance_minutes INTEGER DEFAULT 15,
      color TEXT DEFAULT '#2563eb'
    );
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nip TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      department_id INTEGER,
      position TEXT DEFAULT '',
      shift_id INTEGER,
      status TEXT DEFAULT 'Aktif',
      join_date TEXT,
      avatar_color TEXT DEFAULT '#2563eb',
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS attendances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      shift_id INTEGER,
      check_in TEXT,
      check_out TEXT,
      status TEXT NOT NULL,
      late_minutes INTEGER DEFAULT 0,
      work_minutes INTEGER DEFAULT 0,
      check_in_location TEXT DEFAULT '',
      check_out_location TEXT DEFAULT '',
      check_in_photo TEXT DEFAULT '',
      check_out_photo TEXT DEFAULT '',
      approval_status TEXT DEFAULT 'Menunggu',
      approved_by TEXT DEFAULT '',
      approved_at TEXT DEFAULT '',
      approval_note TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT,
      UNIQUE(employee_id, date)
    );
    CREATE TABLE IF NOT EXISTS leave_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT DEFAULT 'Menunggu',
      approved_by TEXT DEFAULT '',
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS holidays (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      type TEXT DEFAULT 'Libur Nasional'
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      employee_id INTEGER,
      display_name TEXT NOT NULL,
      is_blocked INTEGER DEFAULT 0,
      blocked_reason TEXT DEFAULT '',
      blocked_at TEXT DEFAULT '',
      created_at TEXT
    );
    CREATE TABLE IF NOT EXISTS auth_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      device_id TEXT NOT NULL,
      user_agent TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      revoked INTEGER DEFAULT 0,
      created_at TEXT,
      last_used_at TEXT
    );
    CREATE TABLE IF NOT EXISTS security_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      username TEXT DEFAULT '',
      event_type TEXT NOT NULL,
      detail TEXT DEFAULT '',
      ip_address TEXT DEFAULT '',
      user_agent TEXT DEFAULT '',
      created_at TEXT
    );
  `);

  // Safe migrations for existing SQLite databases
  const attCols = queryAll('PRAGMA table_info(attendances)').map((c) => c.name);
  const migrations = [
    ['check_out_photo', "TEXT DEFAULT ''"],
    ['approval_status', "TEXT DEFAULT 'Disetujui'"],
    ['approved_by', "TEXT DEFAULT ''"],
    ['approved_at', "TEXT DEFAULT ''"],
    ['approval_note', "TEXT DEFAULT ''"],
  ];
  for (const [col, def] of migrations) {
    if (!attCols.includes(col)) {
      db.run(`ALTER TABLE attendances ADD COLUMN ${col} ${def}`);
    }
  }

  seedIfEmpty();
  syncUsers();
  return db;
}

function syncUsers() {
  const adminExists = queryOne("SELECT id FROM users WHERE username = 'admin'");
  if (!adminExists) {
    db.run(
      `INSERT INTO users (username, password_hash, role, employee_id, display_name, created_at)
       VALUES (?, ?, 'admin', NULL, 'Admin HRD', ?)`,
      ['admin', hashPassword('admin123'), new Date().toISOString()]
    );
  }

  const emps = queryAll('SELECT * FROM employees');
  for (const emp of emps) {
    const existingUser = queryOne('SELECT id FROM users WHERE employee_id = ? AND role = ?', [
      emp.id,
      'employee',
    ]);
    if (!existingUser) {
      db.run(
        `INSERT OR IGNORE INTO users (username, password_hash, role, employee_id, display_name, created_at)
         VALUES (?, ?, 'employee', ?, ?, ?)`,
        [emp.nip, hashPassword('123456'), emp.id, emp.name, new Date().toISOString()]
      );
    }
  }
  saveDb();
}

module.exports = {
  initDb,
  queryAll,
  queryOne,
  run,
  getLocalDateStr,
  hashPassword,
  verifyPassword,
  hashToken,
};
