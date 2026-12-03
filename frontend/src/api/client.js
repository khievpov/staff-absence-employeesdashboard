// Thin fetch wrapper. Throws ApiError with the server's field errors
// (`details`) so forms can show them next to each input.
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Is the API running on port 3000?');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`, data.details);
  return data;
}

const qs = (params = {}) => {
  const entries = Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return entries.length ? `?${new URLSearchParams(entries)}` : '';
};

export const api = {
  meta: () => request('GET', '/meta'),
  dashboard: () => request('GET', '/dashboard'),

  listEmployees: (params) => request('GET', `/employees${qs(params)}`),
  nextEmployeeCode: () => request('GET', '/employees/next-code'),
  employeeBalance: (id, year) => request('GET', `/employees/${id}/balance${qs({ year })}`),
  createEmployee: (body) => request('POST', '/employees', body),
  updateEmployee: (id, body) => request('PUT', `/employees/${id}`, body),
  deleteEmployee: (id) => request('DELETE', `/employees/${id}`),

  listAbsences: (params) => request('GET', `/absences${qs(params)}`),
  createAbsence: (body) => request('POST', '/absences', body),
  updateAbsence: (id, body) => request('PUT', `/absences/${id}`, body),
  setAbsenceStatus: (id, status, comment) => request('PATCH', `/absences/${id}/status`, { status, comment }),
  deleteAbsence: (id) => request('DELETE', `/absences/${id}`),
};
