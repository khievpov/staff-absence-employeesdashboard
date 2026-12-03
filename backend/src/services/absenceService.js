const db = require('../db');
const { validate } = require('../utils/validate');
const { Where, orderBy, paginated } = require('../utils/query');
const dates = require('../utils/dates');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const {
  ABSENCE_TYPES, ABSENCE_STATUSES, STATUS_TRANSITIONS, RULES,
} = require('../constants');

const schema = {
  employeeId: { type: 'integer', label: 'Employee', required: true, min: 1 },
  type: { type: 'string', label: 'Absence type', required: true, enum: ABSENCE_TYPES },
  startDate: { type: 'date', label: 'Start date', required: true },
  endDate: { type: 'date', label: 'End date', required: true },
  halfDay: { type: 'boolean', label: 'Half day', default: false },
  reason: { type: 'string', label: 'Reason', required: true, min: 5, max: 500 },
  medicalCertificate: { type: 'boolean', label: 'Medical certificate', default: false },
};

const statusSchema = {
  status: { type: 'string', label: 'Status', required: true, enum: ABSENCE_STATUSES },
  comment: { type: 'string', label: 'Comment', max: 300, default: '' },
};

const COLUMNS = {
  employeeId: 'employee_id', type: 'type', startDate: 'start_date', endDate: 'end_date',
  halfDay: 'half_day', reason: 'reason', medicalCertificate: 'medical_certificate', days: 'days',
};

// Absence row + the employee fields the table shows.
const SELECT_WITH_EMPLOYEE = `
  a.*, e.full_name AS employee_name, e.code AS employee_code, e.department`;
const FROM_WITH_EMPLOYEE = 'FROM absences a JOIN employees e ON e.id = a.employee_id';

/** Working days the absence uses: half day = 0.5, otherwise Mon–Fri count. */
function computeDays({ startDate, endDate, halfDay }) {
  if (halfDay) return 0.5;
  return dates.workingDaysBetween(startDate, endDate);
}

/**
 * All business rules for creating or editing a request. Runs inside a
 * transaction that has locked the employee row, so two requests for the
 * same person can't both pass the overlap/balance checks at once.
 */
async function checkBusinessRules(tx, data, { excludeId = 0, isNew }) {
  const errors = {};

  const emp = await tx.one('SELECT * FROM employees WHERE id = $1 FOR UPDATE', [data.employeeId]);
  if (!emp) throw new ValidationError({ employeeId: 'Selected employee does not exist' });
  if (emp.status !== 'Active') errors.employeeId = `${emp.fullName} is inactive and cannot request absences`;

  if (data.endDate < data.startDate) {
    errors.endDate = 'End date must be on or after the start date';
    throw new ValidationError(errors);
  }

  if (data.startDate < emp.hireDate) errors.startDate = `Start date is before the hire date (${emp.hireDate})`;

  if (isNew && data.startDate < dates.addDays(dates.today(), -RULES.MAX_BACKDATE_DAYS)) {
    errors.startDate = `Requests cannot start more than ${RULES.MAX_BACKDATE_DAYS} days in the past`;
  }

  if (dates.calendarDaysBetween(data.startDate, data.endDate) > RULES.MAX_ABSENCE_CALENDAR_DAYS) {
    errors.endDate = `An absence cannot be longer than ${RULES.MAX_ABSENCE_CALENDAR_DAYS} calendar days`;
  }

  if (data.halfDay && data.startDate !== data.endDate) {
    errors.halfDay = 'Half day is only allowed when start and end date are the same';
  }

  const days = computeDays(data);
  if (days === 0) errors.startDate = 'The selected dates fall on a weekend — no working days are covered';

  if (data.type === 'Sick Leave' && days > RULES.SICK_CERTIFICATE_AFTER_DAYS && !data.medicalCertificate) {
    errors.medicalCertificate = `Sick leave longer than ${RULES.SICK_CERTIFICATE_AFTER_DAYS} working days requires a medical certificate`;
  }

  if (Object.keys(errors).length) throw new ValidationError(errors);

  // Overlap with another request that still holds those dates.
  const clash = await tx.one(
    `SELECT id, type, status, start_date, end_date FROM absences
     WHERE employee_id = $1 AND id <> $2 AND status IN ('Pending', 'Approved')
       AND start_date <= $4 AND end_date >= $3
     ORDER BY start_date LIMIT 1`,
    [emp.id, excludeId, data.startDate, data.endDate],
  );
  if (clash) {
    throw new ConflictError(
      `${emp.fullName} already has ${clash.status === 'Approved' ? 'an approved' : 'a pending'} ${clash.type} from ${clash.startDate} to ${clash.endDate} that overlaps these dates`,
      { conflictingAbsenceId: clash.id },
    );
  }

  // Annual leave must fit in the yearly quota (approved + pending count).
  if (data.type === 'Annual Leave') {
    if (data.startDate.slice(0, 4) !== data.endDate.slice(0, 4)) {
      throw new ValidationError({ endDate: 'Annual leave cannot span two calendar years — split it into two requests' });
    }
    const year = Number(data.startDate.slice(0, 4));
    const { booked } = await tx.one(
      `SELECT COALESCE(SUM(days), 0) AS booked FROM absences
       WHERE employee_id = $1 AND id <> $2 AND type = 'Annual Leave'
         AND status IN ('Pending', 'Approved') AND EXTRACT(YEAR FROM start_date) = $3`,
      [emp.id, excludeId, year],
    );
    const remaining = emp.annualLeaveQuota - booked;
    if (days > remaining) {
      throw new ValidationError({
        type: `Not enough annual leave: ${days} day(s) requested but only ${remaining} of ${emp.annualLeaveQuota} left for ${year}`,
      });
    }
  }

  return days;
}

async function list(query = {}) {
  const where = new Where()
    .search(query.search, ['e.full_name', 'e.code', 'a.type', 'a.reason', 'e.department', 'a.status'])
    .add('a.type = ?', query.type)
    .add('a.status = ?', query.status)
    .add('e.department = ?', query.department)
    .add('a.employee_id = ?', /^\d+$/.test(String(query.employeeId ?? '')) ? Number(query.employeeId) : undefined)
    .add('a.end_date >= ?', dates.isValidDate(query.from) ? query.from : undefined)
    .add('a.start_date <= ?', dates.isValidDate(query.to) ? query.to : undefined);

  return paginated(db, {
    select: SELECT_WITH_EMPLOYEE,
    from: FROM_WITH_EMPLOYEE,
    where,
    order: orderBy(query.sortBy, query.order, {
      startDate: 'a.start_date', endDate: 'a.end_date', employeeName: 'e.full_name', type: 'a.type',
      status: 'a.status', days: 'a.days', createdAt: 'a.created_at', department: 'e.department',
    }, 'startDate', 'desc', 'a.id'),
    page: query.page,
    limit: query.limit,
  });
}

async function get(id, client = db) {
  const row = Number.isInteger(Number(id))
    ? await client.one(`SELECT ${SELECT_WITH_EMPLOYEE} ${FROM_WITH_EMPLOYEE} WHERE a.id = $1`, [Number(id)])
    : null;
  if (!row) throw new NotFoundError('Absence');
  return row;
}

async function create(body) {
  const data = validate(body, schema);
  return db.transaction(async (tx) => {
    const days = await checkBusinessRules(tx, data, { isNew: true });
    const record = { ...data, days };
    const fields = Object.keys(record);
    const { id } = await tx.one(
      `INSERT INTO absences (${fields.map((f) => COLUMNS[f]).join(', ')})
       VALUES (${fields.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
      fields.map((f) => record[f]),
    );
    return get(id, tx);
  });
}

async function update(id, body) {
  const changes = validate(body, schema, { partial: true });
  return db.transaction(async (tx) => {
    const existing = await tx.one('SELECT * FROM absences WHERE id = $1 FOR UPDATE', [Number(id) || 0]);
    if (!existing) throw new NotFoundError('Absence');
    if (existing.status !== 'Pending') {
      throw new ConflictError(`Only pending requests can be edited (this one is ${existing.status})`);
    }
    const merged = { ...existing, ...changes };
    const days = await checkBusinessRules(tx, merged, { excludeId: existing.id, isNew: false });
    const record = { ...changes, days };
    const fields = Object.keys(record);
    await tx.query(
      `UPDATE absences SET ${fields.map((f, i) => `${COLUMNS[f]} = $${i + 1}`).join(', ')}
       WHERE id = $${fields.length + 1}`,
      [...fields.map((f) => record[f]), existing.id],
    );
    return get(existing.id, tx);
  });
}

async function changeStatus(id, body) {
  const { status, comment } = validate(body, statusSchema);
  return db.transaction(async (tx) => {
    const existing = await tx.one('SELECT * FROM absences WHERE id = $1 FOR UPDATE', [Number(id) || 0]);
    if (!existing) throw new NotFoundError('Absence');

    if (status === existing.status) throw new ConflictError(`Absence is already ${status}`);
    if (!STATUS_TRANSITIONS[existing.status].includes(status)) {
      throw new ConflictError(`Cannot change status from ${existing.status} to ${status}`);
    }
    if (status === 'Rejected' && !comment) {
      throw new ValidationError({ comment: 'A comment is required when rejecting a request' });
    }
    if (status === 'Cancelled' && existing.status === 'Approved' && existing.endDate < dates.today()) {
      throw new ConflictError('This absence has already ended and can no longer be cancelled');
    }
    if (status === 'Approved') {
      const emp = await tx.one('SELECT status FROM employees WHERE id = $1', [existing.employeeId]);
      if (!emp || emp.status !== 'Active') throw new ConflictError('Cannot approve: employee is not active');
    }

    await tx.query(
      'UPDATE absences SET status = $1, review_comment = $2, reviewed_at = now() WHERE id = $3',
      [status, comment, existing.id],
    );
    return get(existing.id, tx);
  });
}

async function remove(id) {
  const existing = await get(id);
  if (existing.status === 'Approved') {
    throw new ConflictError('Approved absences cannot be deleted — cancel it first to keep an audit trail');
  }
  await db.query('DELETE FROM absences WHERE id = $1', [existing.id]);
}

module.exports = { list, get, create, update, changeStatus, remove, computeDays };
