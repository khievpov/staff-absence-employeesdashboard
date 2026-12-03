const DEPARTMENTS = ['Engineering', 'Finance', 'Human Resources', 'Marketing', 'Operations', 'Sales', 'Support'];

const EMPLOYEE_STATUSES = ['Active', 'Inactive'];

const ABSENCE_TYPES = ['Annual Leave', 'Sick Leave', 'Personal Leave', 'Unpaid Leave', 'Maternity/Paternity', 'Training', 'Other'];

const ABSENCE_STATUSES = ['Pending', 'Approved', 'Rejected', 'Cancelled'];

// Which status changes are allowed. Rejected and Cancelled are final.
const STATUS_TRANSITIONS = {
  Pending: ['Approved', 'Rejected', 'Cancelled'],
  Approved: ['Cancelled'],
  Rejected: [],
  Cancelled: [],
};

// Statuses that still "hold" the dates (block overlaps and count against balance).
const ACTIVE_ABSENCE_STATUSES = ['Pending', 'Approved'];

const RULES = {
  DEFAULT_ANNUAL_QUOTA: 18,
  MAX_ANNUAL_QUOTA: 40,
  MAX_ABSENCE_CALENDAR_DAYS: 120,
  SICK_CERTIFICATE_AFTER_DAYS: 2, // sick leave longer than this needs a medical certificate
  MAX_BACKDATE_DAYS: 30, // how far in the past a new request may start
};

module.exports = {
  DEPARTMENTS,
  EMPLOYEE_STATUSES,
  ABSENCE_TYPES,
  ABSENCE_STATUSES,
  STATUS_TRANSITIONS,
  ACTIVE_ABSENCE_STATUSES,
  RULES,
};
