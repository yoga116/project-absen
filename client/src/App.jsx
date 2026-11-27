import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Fingerprint,
  ClipboardList,
  Users,
  Layers,
  CalendarOff,
  FileBarChart2,
  Settings,
  Menu,
  X,
  ShieldCheck,
  ShieldAlert,
  LogOut,
  History,
  Lock,
  User,
  AlertTriangle,
  KeyRound,
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api';
import { Avatar, Toast } from './components/UI';
import DashboardPage from './pages/DashboardPage';
import CheckInPage from './pages/CheckInPage';
import AttendanceListPage from './pages/AttendanceListPage';
import EmployeesPage from './pages/EmployeesPage';
import MasterDataPage from './pages/MasterDataPage';
import LeavesPage from './pages/LeavesPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import SecurityPage from './pages/SecurityPage';
import ChangePasswordPage from './pages/ChangePasswordPage';

const ADMIN_NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'attendances', label: 'Approval & Absensi', icon: ClipboardList },
  { id: 'employees', label: 'Karyawan', icon: Users },
  { id: 'leaves', label: 'Izin & Cuti', icon: CalendarOff },
  { id: 'master', label: 'Departemen & Shift', icon: Layers },
  { id: 'reports', label: 'Laporan & Ekspor', icon: FileBarChart2 },
  { id: 'security', label: 'Keamanan & Blokir', icon: ShieldAlert },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

const EMPLOYEE_NAV = [
  { id: 'checkin', label: 'Absen Masuk / Pulang', icon: Fingerprint },
  { id: 'my-history', label: 'Riwayat Absensi Saya', icon: History },
  { id: 'leaves', label: 'Pengajuan Izin & Cuti', icon: CalendarOff },
  { id: 'change-password', label: 'Ganti Password', icon: KeyRound },
];

function LoginScreen({ companyName, onLoginSuccess, initialAlert }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialAlert || '');

  useEffect(() => {
    if (initialAlert) setErrorMsg(initialAlert);
  }, [initialAlert]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setStoredToken(res.token);
      onLoginSuccess({
        role: res.user.role,
        user: res.user,
        employee: res.employee,
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/50 to-indigo-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-7 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center mx-auto shadow-md">
            <Fingerprint className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">AbsenKu</h1>
          <p className="text-xs text-slate-500">{companyName} — Masuk dengan akun Admin atau Karyawan</p>
        </div>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Username / NIP / Email
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: admin atau EMP-001"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>

        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600 space-y-1">
          <p className="font-semibold text-slate-700">Akun Default:</p>
          <p>• <b>Admin:</b> <code className="bg-white px-1.5 py-0.5 rounded border">admin</code> / <code className="bg-white px-1.5 py-0.5 rounded border">admin123</code></p>
          <p>• <b>Karyawan:</b> <code className="bg-white px-1.5 py-0.5 rounded border">EMP-001</code> (NIP) / <code className="bg-white px-1.5 py-0.5 rounded border">123456</code></p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authAlert, setAuthAlert] = useState('');
  const [page, setPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [companyName, setCompanyName] = useState('AbsenKu');
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [blockedCount, setBlockedCount] = useState(0);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadSettings = () => {
    api.getPublicInfo().then((s) => {
      if (s.company_name) setCompanyName(s.company_name);
    }).catch(() => {});
  };

  const loadAdminBadges = () => {
    api.getDashboard().then((d) => {
      setPendingApprovals(d?.stats?.pendingApprovals || 0);
      setBlockedCount(d?.stats?.blockedUsersCount || 0);
    }).catch(() => {});
  };

  useEffect(() => {
    loadSettings();

    const handleAuthError = (e) => {
      setSession(null);
      setAuthAlert(e.detail?.message || 'Sesi berakhir. Silakan login kembali.');
    };
    window.addEventListener('absenku:auth-error', handleAuthError);

    const token = getStoredToken();
    if (!token) {
      setCheckingAuth(false);
    } else {
      api
        .me()
        .then((res) => {
          setSession({ role: res.user.role, user: res.user, employee: res.employee });
          setPage(res.user.role === 'employee' ? 'checkin' : 'dashboard');
          if (res.user.role === 'admin') loadAdminBadges();
        })
        .catch(() => {
          setStoredToken('');
          setSession(null);
        })
        .finally(() => setCheckingAuth(false));
    }

    return () => window.removeEventListener('absenku:auth-error', handleAuthError);
  }, []);

  const handleLoginSuccess = (newSession) => {
    setAuthAlert('');
    setSession(newSession);
    setPage(newSession.role === 'employee' ? 'checkin' : 'dashboard');
    if (newSession.role === 'admin') loadAdminBadges();
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken('');
    setSession(null);
    setSidebarOpen(false);
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Memuat sesi...
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <LoginScreen
          companyName={companyName}
          onLoginSuccess={handleLoginSuccess}
          initialAlert={authAlert}
        />
        <Toast toast={toast} onClose={() => setToast(null)} />
      </>
    );
  }

  const isAdmin = session.role === 'admin';
  const navItems = isAdmin ? ADMIN_NAV : EMPLOYEE_NAV;

  const renderPage = () => {
    if (!isAdmin) {
      switch (page) {
        case 'checkin':
          return <CheckInPage showToast={showToast} currentEmployee={session.employee} />;
        case 'my-history':
          return (
            <AttendanceListPage
              showToast={showToast}
              isAdmin={false}
              currentEmployee={session.employee}
            />
          );
        case 'leaves':
          return (
            <LeavesPage
              showToast={showToast}
              isAdmin={false}
              currentEmployee={session.employee}
            />
          );
        case 'change-password':
          return <ChangePasswordPage showToast={showToast} />;
        default:
          return <CheckInPage showToast={showToast} currentEmployee={session.employee} />;
      }
    }

    switch (page) {
      case 'dashboard':
        return <DashboardPage onNavigate={setPage} />;
      case 'attendances':
        return (
          <AttendanceListPage
            showToast={showToast}
            isAdmin={true}
            onApprovalChanged={loadAdminBadges}
          />
        );
      case 'employees':
        return <EmployeesPage showToast={showToast} />;
      case 'leaves':
        return <LeavesPage showToast={showToast} isAdmin={true} />;
      case 'master':
        return <MasterDataPage showToast={showToast} />;
      case 'reports':
        return <ReportsPage />;
      case 'security':
        return <SecurityPage showToast={showToast} onSecurityChanged={loadAdminBadges} />;
      case 'settings':
        return <SettingsPage showToast={showToast} onSettingsUpdated={loadSettings} />;
      default:
        return <DashboardPage onNavigate={setPage} />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shadow-xs ${isAdmin ? 'bg-blue-600' : 'bg-emerald-600'}`}>
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 leading-tight">AbsenKu</h1>
              <p className="text-[11px] text-slate-400 truncate max-w-[140px]">
                {isAdmin ? 'Panel Admin' : 'Portal Karyawan'}
              </p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden p-1 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = page === item.id;
            const badgeCount =
              isAdmin && item.id === 'attendances'
                ? pendingApprovals
                : isAdmin && item.id === 'security'
                ? blockedCount
                : 0;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setPage(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? isAdmin
                      ? 'bg-blue-50 text-blue-700'
                      : 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <item.icon
                    className={`w-4 h-4 ${
                      active ? (isAdmin ? 'text-blue-600' : 'text-emerald-600') : 'text-slate-400'
                    }`}
                  />
                  {item.label}
                </span>
                {badgeCount > 0 && (
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${
                      item.id === 'security'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-slate-50">
            {isAdmin ? (
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
            ) : (
              <Avatar
                name={session.employee?.name}
                color={session.employee?.avatar_color}
                size="sm"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-800 truncate">
                {isAdmin ? session.user?.display_name : session.employee?.name}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {isAdmin ? companyName : session.employee?.nip}
              </p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-semibold text-slate-700">
              {navItems.find((n) => n.id === page)?.label}
            </span>
          </div>
          <div className="text-xs text-slate-500 hidden sm:block">
            {new Date().toLocaleDateString('id-ID', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">{renderPage()}</main>
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
