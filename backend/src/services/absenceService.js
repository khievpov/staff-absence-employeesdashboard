const db = require('../db');
const { validate } = require('../utils/validate');
const { matchesSearch, sortRows, paginate } = require('../utils/query');
const dates = require('../utils/dates');
const { NotFoundError, ConflictError, ValidationError } = require('../utils/errors');
const {
  ABSENCE_TYPES, ABSENCE_STATUSES, STATUS_TRANSITIONS, ACTIVE_ABSENCE_STATUSES, RULES,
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

/** Attach employee info so the table can show names without a second request. */
function withEmployee(absence) {
  const emp = db.findById('employees', absence.employeeId);
  return {
    ...absence,
    employeeName: emp ? emp.fullName : 'Unknown',
    employeeCode: emp ? emp.code : '',
    department: emp ? emp.department : '',
  };
}

/** Working days the absence uses: half day = 0.5, otherwise Mon–Fri count. */
function computeDays({ startDate, endDate, halfDay }) {
  if (halfDay) return 0.5;
  return dates.workingDaysBetween(startDate, endDate);
}

/**
 * All business rules for creating or editing a request.
 * @param {object} data the full (merged) absence record
 * @param {{ excludeId?: number, isNew: boolean }} ctx
 */
function checkBusinessRules(data, { excludeId = null, isNew }) {
  const errors = {};

  const emp = db.findById('employees', data.employeeId);
  if (!emp) {
    errors.employeeId = 'Selected employee does not exist';
    throw new ValidationError(errors);
  }
  if (emp.status !== 'Active') errors.employeeId = `${emp.fullName} is inactive and cannot request absences`;

  if (data.endDate < data.startDate) {
    errors.endDate = 'End date must be on or after the start date';
    throw new ValidationError(errors);
  }

  if (data.startDate < emp.hireDate) errors.startDate = `Start date is before the hire date (${emp.hireDate})`;

  if (isNew && data.startDate < dates.addDays(dates.today(), -RULES.MAX_BACKDATE_DAYS)) {
    errors.startDate = `Requests cannot start more than ${RULES.MAX_BACKDATE_DAYS} days in the past`;
  }

  const calendarDays = dates.calendarDaysBetween(data.startDate, data.endDate);
  if (calendarDays > RULES.MAX_ABSENCE_CALENDAR_DAYS) {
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
  const clash = db.all('absences').find((a) =>
    a.id !== excludeId &&
    a.employeeId === data.employeeId &&
    ACTIVE_ABSENCE_STATUSES.includes(a.status) &&
    dates.rangesOverlap(a.startDate, a.endDate, data.startDate, data.endDate));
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
    const year = data.startDate.slice(0, 4);
    const booked = db.all('absences')
      .filter((a) => a.id !== excludeId && a.employeeId === emp.id && a.type === 'Annual Leave' &&
        ACTIVE_ABSENCE_STATUSES.includes(a.status) && a.startDate.startsWith(year))
      .reduce((s, a) => s + a.days, 0);
    const remaining = emp.annualLeaveQuota - booked;
    if (days > remaining) {
      throw new ValidationError({
        type: `Not enough annual leave: ${days} day(s) requested but only ${remaining} of ${emp.annualLeaveQuota} left for ${year}`,
      });
    }
  }

  return days;
}

function list(query = {}) {
  let rows = db.all('absences').map(withEmployee);
  rows = rows.filter((a) => matchesSearch(a, query.search, ['employeeName', 'employeeCode', 'type', 'reason', 'department', 'status']));
  if (query.type) rows = rows.filter((a) => a.type === query.type);
  if (query.status) rows = rows.filter((a) => a.status === query.status);
  if (query.department) rows = rows.filter((a) => a.department === query.department);
  if (query.employeeId) rows = rows.filter((a) => a.employeeId === Number(query.employeeId));
  if (query.from && dates.isValidDate(query.from)) rows = rows.filter((a) => a.endDate >= query.from);
  if (query.to && dates.isValidDate(query.to)) rows = rows.filter((a) => a.startDate <= query.to);
  rows = sortRows(rows, query.sortBy, query.order || 'desc',
    ['startDate', 'endDate', 'employeeName', 'type', 'status', 'days', 'createdAt', 'department'], 'startDate');
  return paginate(rows, query.page, query.limit);
}

function getRaw(id) {
  const a = db.findById('absences', id);
  if (!a) throw new NotFoundError('Absence');
  return a;
}

function get(id) {
  return withEmployee(getRaw(id));
}

function create(body) {
  const data = validate(body, schema);
  const days = checkBusinessRules(data, { isNew: true });
  const row = db.insert('absences', {
    ...data, days, status: 'Pending', reviewComment: '', reviewedAt: null,
  });
  return withEmployee(row);
}

function update(id, body) {
  const existing = getRaw(id);
  if (existing.status !== 'Pending') {
    throw new ConflictError(`Only pending requests can be edited (this one is ${existing.status})`);
  }
  const changes = validate(body, schema, { partial: true });
  const merged = { ...existing, ...changes };
  const days = checkBusinessRules(merged, { excludeId: existing.id, isNew: false });
  return withEmployee(db.update('absences', existing.id, { ...changes, days }));
}

function changeStatus(id, body) {
  const existing = getRaw(id);
  const { status, comment } = validate(body, statusSchema);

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
    const emp = db.findById('employees', existing.employeeId);
    if (!emp || emp.status !== 'Active') throw new ConflictError('Cannot approve: employee is not active');
  }

  return withEmployee(db.update('absences', existing.id, {
    status, reviewComment: comment, reviewedAt: new Date().toISOString(),
  }));
}

function remove(id) {
  const existing = getRaw(id);
  if (existing.status === 'Approved') {
    throw new ConflictError('Approved absences cannot be deleted — cancel it first to keep an audit trail');
  }
  db.remove('absences', existing.id);
}

module.exports = { list, get, create, update, changeStatus, remove, computeDays };
