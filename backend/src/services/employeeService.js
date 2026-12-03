const db = require('../db');
const { validate } = require('../utils/validate');
const { matchesSearch, sortRows, paginate } = require('../utils/query');
const { today } = require('../utils/dates');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { DEPARTMENTS, EMPLOYEE_STATUSES, ACTIVE_ABSENCE_STATUSES, RULES } = require('../constants');

const schema = {
  code: { type: 'string', label: 'Employee code', required: true, uppercase: true, pattern: /^[A-Za-z]{2,5}-\d{3,6}$/, patternMessage: 'Employee code must look like EMP-001' },
  fullName: { type: 'string', label: 'Full name', required: true, min: 2, max: 100 },
  email: { type: 'string', label: 'Email', required: true, format: 'email', max: 120, lowercase: true },
  phone: { type: 'string', label: 'Phone', format: 'phone', default: '' },
  department: { type: 'string', label: 'Department', required: true, enum: DEPARTMENTS },
  position: { type: 'string', label: 'Position', required: true, min: 2, max: 80 },
  hireDate: { type: 'date', label: 'Hire date', required: true },
  annualLeaveQuota: { type: 'integer', label: 'Annual leave quota', min: 0, max: RULES.MAX_ANNUAL_QUOTA, default: RULES.DEFAULT_ANNUAL_QUOTA },
  status: { type: 'string', label: 'Status', enum: EMPLOYEE_STATUSES, default: 'Active' },
};

function checkBusinessRules(data, excludeId = null) {
  const errors = {};
  const others = db.all('employees').filter((e) => e.id !== excludeId);

  if (data.code && others.some((e) => e.code === data.code)) errors.code = 'Employee code is already in use';
  if (data.email && others.some((e) => e.email === data.email)) errors.email = 'Email is already registered to another employee';
  if (data.hireDate && data.hireDate > today()) errors.hireDate = 'Hire date cannot be in the future';

  if (Object.keys(errors).length) throw new ValidationError(errors);
}

function suggestNextCode() {
  const max = db.all('employees').reduce((m, e) => {
    const n = parseInt(String(e.code).split('-')[1], 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `EMP-${String(max + 1).padStart(3, '0')}`;
}

function list(query = {}) {
  let rows = db.all('employees').filter((e) =>
    matchesSearch(e, query.search, ['code', 'fullName', 'email', 'position', 'department', 'phone']));
  if (query.department) rows = rows.filter((e) => e.department === query.department);
  if (query.status) rows = rows.filter((e) => e.status === query.status);
  rows = sortRows(rows, query.sortBy, query.order || 'asc',
    ['code', 'fullName', 'email', 'department', 'position', 'hireDate', 'status', 'annualLeaveQuota'], 'code');
  return paginate(rows, query.page, query.limit);
}

function get(id) {
  const emp = db.findById('employees', id);
  if (!emp) throw new NotFoundError('Employee');
  return emp;
}

function create(body) {
  const data = validate(body, schema);
  checkBusinessRules(data);
  return db.insert('employees', data);
}

function update(id, body) {
  const existing = get(id);
  const data = validate(body, schema, { partial: true });
  checkBusinessRules(data, existing.id);

  if (data.status === 'Inactive' && existing.status === 'Active') {
    const upcoming = db.all('absences').filter((a) =>
      a.employeeId === existing.id && a.status === 'Pending');
    if (upcoming.length) {
      throw new ConflictError(`Cannot deactivate: employee has ${upcoming.length} pending absence request(s). Approve, reject or cancel them first.`);
    }
  }
  return db.update('employees', existing.id, data);
}

function remove(id) {
  const existing = get(id);
  const records = db.all('absences').filter((a) => a.employeeId === existing.id);
  if (records.length) {
    throw new ConflictError(
      `Cannot delete ${existing.fullName}: they have ${records.length} absence record(s). Set the employee to Inactive instead to keep history.`,
      { absenceCount: records.length },
    );
  }
  db.remove('employees', existing.id);
}

/** Leave balance for one employee in a given year. */
function balance(id, year = new Date().getFullYear()) {
  const emp = get(id);
  const y = String(year);
  const annual = db.all('absences').filter((a) =>
    a.employeeId === emp.id && a.type === 'Annual Leave' &&
    ACTIVE_ABSENCE_STATUSES.includes(a.status) && a.startDate.startsWith(y));
  const used = annual.filter((a) => a.status === 'Approved').reduce((s, a) => s + a.days, 0);
  const pending = annual.filter((a) => a.status === 'Pending').reduce((s, a) => s + a.days, 0);
  return {
    employeeId: emp.id,
    year: Number(y),
    quota: emp.annualLeaveQuota,
    used,
    pending,
    remaining: emp.annualLeaveQuota - used - pending,
  };
}

module.exports = { list, get, create, update, remove, balance, suggestNextCode };
