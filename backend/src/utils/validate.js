// Minimal schema validator: collects every field error at once so the UI
// can show them next to the right inputs.
const { isValidDate } = require('./dates');
const { ValidationError } = require('./errors');

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+\d][\d\s-]{5,19}$/;

/**
 * @param {object} input request body
 * @param {Record<string, object>} schema field -> rules
 * @param {{ partial?: boolean }} opts partial: only validate fields that are present
 * @returns {object} cleaned values (trimmed strings, coerced numbers/booleans)
 */
function validate(input, schema, { partial = false } = {}) {
  const errors = {};
  const out = {};
  const body = input && typeof input === 'object' ? input : {};

  for (const [field, rules] of Object.entries(schema)) {
    let value = body[field];
    const label = rules.label || field;
    const missing = value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

    if (missing) {
      if (partial && value === undefined) continue;
      if (rules.required) errors[field] = `${label} is required`;
      else if (rules.default !== undefined) out[field] = rules.default;
      else if (value !== undefined) out[field] = rules.type === 'string' ? '' : null;
      continue;
    }

    switch (rules.type) {
      case 'string':
        if (typeof value !== 'string') { errors[field] = `${label} must be text`; continue; }
        value = value.trim();
        if (rules.min && value.length < rules.min) { errors[field] = `${label} must be at least ${rules.min} characters`; continue; }
        if (rules.max && value.length > rules.max) { errors[field] = `${label} must be at most ${rules.max} characters`; continue; }
        if (rules.format === 'email' && !EMAIL.test(value)) { errors[field] = `${label} must be a valid email`; continue; }
        if (rules.format === 'phone' && !PHONE.test(value)) { errors[field] = `${label} must be a valid phone number`; continue; }
        if (rules.pattern && !rules.pattern.test(value)) { errors[field] = rules.patternMessage || `${label} has an invalid format`; continue; }
        if (rules.lowercase) value = value.toLowerCase();
        if (rules.uppercase) value = value.toUpperCase();
        break;
      case 'integer': {
        const n = typeof value === 'string' ? Number(value) : value;
        if (!Number.isInteger(n)) { errors[field] = `${label} must be a whole number`; continue; }
        if (rules.min !== undefined && n < rules.min) { errors[field] = `${label} must be at least ${rules.min}`; continue; }
        if (rules.max !== undefined && n > rules.max) { errors[field] = `${label} must be at most ${rules.max}`; continue; }
        value = n;
        break;
      }
      case 'boolean':
        if (typeof value === 'string' && ['true', 'false'].includes(value)) value = value === 'true';
        if (typeof value !== 'boolean') { errors[field] = `${label} must be true or false`; continue; }
        break;
      case 'date':
        if (!isValidDate(value)) { errors[field] = `${label} must be a valid date (YYYY-MM-DD)`; continue; }
        break;
      default:
        break;
    }

    if (rules.enum && !rules.enum.includes(value)) {
      errors[field] = `${label} must be one of: ${rules.enum.join(', ')}`;
      continue;
    }
    out[field] = value;
  }

  if (Object.keys(errors).length) throw new ValidationError(errors);
  return out;
}

module.exports = { validate };
