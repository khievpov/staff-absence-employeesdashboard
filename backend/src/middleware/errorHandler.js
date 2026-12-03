const { AppError } = require('../utils/errors');

// Database constraint errors that slip past the service checks (e.g. two
// requests at the same moment) become the same friendly errors.
function fromPostgres(err) {
  switch (err.code) {
    case '23505': // unique_violation
      if (err.constraint === 'employees_code_key') return new AppError(422, 'Validation failed', { code: 'Employee code is already in use' });
      if (err.constraint === 'employees_email_lower_key') return new AppError(422, 'Validation failed', { email: 'Email is already registered to another employee' });
      return new AppError(409, 'This record already exists');
    case '23P01': // exclusion_violation (absences_no_overlap)
      return new AppError(409, 'These dates overlap another pending or approved absence for this employee');
    case '23503': // foreign_key_violation
      return new AppError(409, 'This record is referenced by other data and cannot be changed or deleted');
    case '23514': // check_violation
      return new AppError(422, `Invalid data (${err.constraint})`);
    case 'ECONNREFUSED':
    case '57P01':
    case '3D000':
      return new AppError(503, 'Database is unavailable. Is PostgreSQL running?');
    default:
      return null;
  }
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const appErr = err instanceof AppError ? err : fromPostgres(err);
  if (appErr) {
    return res.status(appErr.status).json({ error: appErr.message, details: appErr.details || null });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON', details: null });
  }
  console.error(err);
  return res.status(500).json({ error: 'Internal server error', details: null });
}

function notFound(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found`, details: null });
}

module.exports = { errorHandler, notFound };
