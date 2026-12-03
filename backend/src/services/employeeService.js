const db = require('../db');
const { validate } = require('../utils/validate');
const { Where, orderBy, paginated } = require('../utils/query');
const { today } = require('../utils/dates');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const { DEPARTMENTS, EMPLOYEE_STATUSES, RULES } = require('../constants');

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

// API field -> column
const COLUMNS = {
  code: 'code', fullName: 'full_name', email: 'email', phone: 'phone', department: 'department',
  position: 'position', hireDate: 'hire_date', annualLeaveQuota: 'annual_leave_quota', status: 'status',
};

async function checkBusinessRules(data, excludeId = 0) {
  const errors = {};
  if (data.code && await db.one('SELECT 1 FROM employees WHERE code = $1 AND id <> $2', [data.code, excludeId])) {
    errors.code = 'Employee code is already in use';
  }
  if (data.email && await db.one('SELECT 1 FROM employees WHERE lower(email) = lower($1) AND id <> $2', [data.email, excludeId])) {
    errors.email = 'Email is already registered to another employee';
  }
  if (data.hireDate && data.hireDate > today()) errors.hireDate = 'Hire date cannot be in the future';
  if (Object.keys(errors).length) throw new ValidationError(errors);
}

async function suggestNextCode() {
  const row = await db.one(
    `SELECT COALESCE(MAX(NULLIF(regexp_replace(code, '^.*-', ''), '')::int), 0) + 1 AS next
     FROM employees WHERE code ~ '-[0-9]+$'`,
  );
  return `EMP-${String(row.next).padStart(3, '0')}`;
}

async function list(query = {}) {
  const where = new Where()
    .search(query.search, ['code', 'full_name', 'email', 'position', 'department', 'phone'])
    .add('department = ?', query.department)
    .add('status = ?', query.status);
  return paginated(db, {
    select: '*',
    from: 'FROM employees',
    where,
    order: orderBy(query.sortBy, query.order, COLUMNS, 'code', 'asc'),
    page: query.page,
    limit: query.limit,
  });
}

async function get(id) {
  const emp = Number.isInteger(Number(id)) ? await db.one('SELECT * FROM employees WHERE id = $1', [Number(id)]) : null;
  if (!emp) throw new NotFoundError('Employee');
  return emp;
}

async function create(body) {
  const data = validate(body, schema);
  await checkBusinessRules(data);
  const fields = Object.keys(data);
  return db.one(
    `INSERT INTO employees (${fields.map((f) => COLUMNS[f]).join(', ')})
     VALUES (${fields.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`,
    fields.map((f) => data[f]),
  );
}

async function update(id, body) {
  const existing = await get(id);
  const data = validate(body, schema, { partial: true });
  await checkBusinessRules(data, existing.id);

  if (data.status === 'Inactive' && existing.status === 'Active') {
    const { n } = await db.one(`SELECT COUNT(*) AS n FROM absences WHERE employee_id = $1 AND status = 'Pending'`, [existing.id]);
    if (n) {
      throw new ConflictError(`Cannot deactivate: employee has ${n} pending absence request(s). Approve, reject or cancel them first.`);
    }
  }

  const fields = Object.keys(data);
  if (!fields.length) return existing;
  return db.one(
    `UPDATE employees SET ${fields.map((f, i) => `${COLUMNS[f]} = $${i + 1}`).join(', ')}
     WHERE id = $${fields.length + 1} RETURNING *`,
    [...fields.map((f) => data[f]), existing.id],
  );
}

async function remove(id) {
  const existing = await get(id);
  const { n } = await db.one('SELECT COUNT(*) AS n FROM absences WHERE employee_id = $1', [existing.id]);
  if (n) {
    throw new ConflictError(
      `Cannot delete ${existing.fullName}: they have ${n} absence record(s). Set the employee to Inactive instead to keep history.`,
      { absenceCount: n },
    );
  }
  await db.query('DELETE FROM employees WHERE id = $1', [existing.id]);
}

/** Leave balance for one employee in a given year. */
async function balance(id, year) {
  const emp = await get(id);
  const y = /^\d{4}$/.test(String(year)) ? Number(year) : new Date().getFullYear();
  const row = await db.one(
    `SELECT COALESCE(SUM(days) FILTER (WHERE status = 'Approved'), 0) AS used,
            COALESCE(SUM(days) FILTER (WHERE status = 'Pending'), 0)  AS pending
     FROM absences
     WHERE employee_id = $1 AND type = 'Annual Leave' AND EXTRACT(YEAR FROM start_date) = $2`,
    [emp.id, y],
  );
  return {
    employeeId: emp.id,
    year: y,
    quota: emp.annualLeaveQuota,
    used: row.used,
    pending: row.pending,
    remaining: emp.annualLeaveQuota - row.used - row.pending,
  };
}

module.exports = { list, get, create, update, remove, balance, suggestNextCode };
