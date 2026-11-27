const BASE = '/api';

export function getDeviceId() {
  let id = localStorage.getItem('absenku_device_id');
  if (!id) {
    id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem('absenku_device_id', id);
  }
  return id;
}

export function getStoredToken() {
  return localStorage.getItem('absenku_token') || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem('absenku_token', token);
  } else {
    localStorage.removeItem('absenku_token');
  }
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    'X-Device-Id': getDeviceId(),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (
      path !== '/auth/login' &&
      (res.status === 401 || data.code === 'ACCOUNT_BLOCKED' || data.code === 'TOKEN_THEFT_BLOCKED')
    ) {
      setStoredToken('');
      window.dispatchEvent(
        new CustomEvent('absenku:auth-error', {
          detail: { message: data.error || 'Sesi berakhir.', code: data.code },
        })
      );
    }
    throw new Error(data.error || 'Terjadi kesalahan pada server.');
  }
  return data;
}

export const api = {
  // Auth
  getPublicInfo: () => request('/auth/public-info'),
  login: (username, password) =>
    request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, device_id: getDeviceId() }),
    }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (body) => request('/auth/change-password', { method: 'POST', body: JSON.stringify(body) }),

  // Security (Admin)
  getSecurityOverview: () => request('/security/overview'),
  unblockUser: (userId) => request(`/security/unblock/${userId}`, { method: 'POST' }),

  getDashboard: (date) => request(`/dashboard${date ? `?date=${date}` : ''}`),

  // Attendances
  getAttendances: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/attendances${qs ? `?${qs}` : ''}`);
  },
  checkIn: (body) => request('/attendances/check-in', { method: 'POST', body: JSON.stringify(body) }),
  checkOut: (body) => request('/attendances/check-out', { method: 'POST', body: JSON.stringify(body) }),
  createAttendance: (body) => request('/attendances', { method: 'POST', body: JSON.stringify(body) }),
  updateAttendance: (id, body) => request(`/attendances/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  approveAttendance: (id, body) =>
    request(`/attendances/${id}/approval`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteAttendance: (id) => request(`/attendances/${id}`, { method: 'DELETE' }),

  // Employees
  getEmployees: () => request('/employees'),
  createEmployee: (body) => request('/employees', { method: 'POST', body: JSON.stringify(body) }),
  updateEmployee: (id, body) => request(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteEmployee: (id) => request(`/employees/${id}`, { method: 'DELETE' }),

  // Departments
  getDepartments: () => request('/departments'),
  createDepartment: (body) => request('/departments', { method: 'POST', body: JSON.stringify(body) }),
  updateDepartment: (id, body) => request(`/departments/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteDepartment: (id) => request(`/departments/${id}`, { method: 'DELETE' }),

  // Shifts
  getShifts: () => request('/shifts'),
  createShift: (body) => request('/shifts', { method: 'POST', body: JSON.stringify(body) }),
  updateShift: (id, body) => request(`/shifts/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteShift: (id) => request(`/shifts/${id}`, { method: 'DELETE' }),

  // Leaves
  getLeaves: () => request('/leaves'),
  createLeave: (body) => request('/leaves', { method: 'POST', body: JSON.stringify(body) }),
  updateLeaveStatus: (id, status, approved_by = 'Admin HRD') =>
    request(`/leaves/${id}/status`, { method: 'PUT', body: JSON.stringify({ status, approved_by }) }),
  deleteLeave: (id) => request(`/leaves/${id}`, { method: 'DELETE' }),

  // Holidays
  getHolidays: () => request('/holidays'),
  createHoliday: (body) => request('/holidays', { method: 'POST', body: JSON.stringify(body) }),
  deleteHoliday: (id) => request(`/holidays/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (body) => request('/settings', { method: 'PUT', body: JSON.stringify(body) }),

  // Reports
  getReports: (params = {}) => {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
    ).toString();
    return request(`/reports${qs ? `?${qs}` : ''}`);
  },
};
