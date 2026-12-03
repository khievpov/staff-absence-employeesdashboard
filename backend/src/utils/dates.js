// Date helpers. All dates are plain 'YYYY-MM-DD' strings, computed in UTC
// so results never shift with the server's time zone.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(value) {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function toDate(value) {
  return new Date(`${value}T00:00:00Z`);
}

function format(date) {
  return date.toISOString().slice(0, 10);
}

function today() {
  const now = new Date();
  return format(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

function addDays(value, n) {
  const d = toDate(value);
  d.setUTCDate(d.getUTCDate() + n);
  return format(d);
}

function isWeekend(value) {
  const day = toDate(value).getUTCDay();
  return day === 0 || day === 6;
}

/** Working days (Mon–Fri) between two dates, inclusive. */
function workingDaysBetween(start, end) {
  let count = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (!isWeekend(d)) count += 1;
  }
  return count;
}

/** Calendar days between two dates, inclusive. */
function calendarDaysBetween(start, end) {
  return Math.round((toDate(end) - toDate(start)) / 86400000) + 1;
}

function rangesOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

module.exports = {
  isValidDate,
  today,
  addDays,
  isWeekend,
  workingDaysBetween,
  calendarDaysBetween,
  rangesOverlap,
};
