class AppError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

class ValidationError extends AppError {
  /** @param {Record<string,string>} fields field -> message */
  constructor(fields, message = 'Validation failed') {
    super(422, message, fields);
  }
}

class NotFoundError extends AppError {
  constructor(what = 'Resource') {
    super(404, `${what} not found`);
  }
}

class ConflictError extends AppError {
  constructor(message, details) {
    super(409, message, details);
  }
}

module.exports = { AppError, ValidationError, NotFoundError, ConflictError };
