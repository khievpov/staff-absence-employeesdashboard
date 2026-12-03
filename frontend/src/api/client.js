// Thin fetch wrapper. Throws ApiError with the server's field errors
// (`details`) so forms can show them next to each input.
export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details || {};
  }
}

// Where the Express API lives. In development it's empty, so requests go to
// /api and Vite forwards them to localhost:3000. For a hosted build (GitHub
// Pages), set VITE_API_URL to the API's address, e.g. https://my-api.onrender.com
const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const API_BASE = `${API_ORIGIN}/api`;
const NOT_REACHABLE = API_ORIGIN
  ? `Cannot reach the API at ${API_ORIGIN}. It may be starting up — try again in a minute.`
  : import.meta.env.PROD
    ? 'This site has no API configured. Build it with VITE_API_URL set to your hosted API address.'
    : 'Cannot reach the server. Is the API running on port 3000?';

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, NOT_REACHABLE);
  }
  if (res.status === 204) return null;
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  if (!isJson) throw new ApiError(res.status, NOT_REACHABLE); // e.g. an HTML 404 page, not our API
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
