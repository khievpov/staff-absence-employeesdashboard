const db = require('../db');
const dates = require('../utils/dates');
const { ABSENCE_TYPES, DEPARTMENTS } = require('../constants');

function stats() {
  const t = dates.today();
  const year = t.slice(0, 4);
  const employees = db.all('employees');
  const active = employees.filter((e) => e.status === 'Active');
  const absences = db.all('absences');
  const empById = new Map(employees.map((e) => [e.id, e]));

  const approved = absences.filter((a) => a.status === 'Approved');
  const outToday = approved
    .filter((a) => a.startDate <= t && a.endDate >= t)
    .map((a) => ({
      id: a.id, type: a.type, startDate: a.startDate, endDate: a.endDate,
      employeeName: empById.get(a.employeeId)?.fullName || 'Unknown',
      department: empById.get(a.employeeId)?.department || '',
    }));

  const in7 = dates.addDays(t, 7);
  const upcoming = approved
    .filter((a) => a.startDate > t && a.startDate <= in7)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((a) => ({
      id: a.id, type: a.type, startDate: a.startDate, endDate: a.endDate,
      employeeName: empById.get(a.employeeId)?.fullName || 'Unknown',
    }));

  const thisYear = approved.filter((a) => a.startDate.startsWith(year));

  const byType = ABSENCE_TYPES.map((type) => ({
    type, days: thisYear.filter((a) => a.type === type).reduce((s, a) => s + a.days, 0),
  })).filter((r) => r.days > 0);

  const byDepartment = DEPARTMENTS.map((department) => ({
    department,
    days: thisYear.filter((a) => empById.get(a.employeeId)?.department === department).reduce((s, a) => s + a.days, 0),
  }));

  // Last 6 months of approved absence days, by start month.
  const months = [];
  const now = new Date(`${t}T00:00:00Z`);
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    months.push({
      month: key,
      label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      days: approved.filter((a) => a.startDate.startsWith(key)).reduce((s, a) => s + a.days, 0),
    });
  }

  return {
    today: t,
    totals: {
      employees: employees.length,
      activeEmployees: active.length,
      outToday: outToday.length,
      pendingRequests: absences.filter((a) => a.status === 'Pending').length,
      approvedDaysThisYear: thisYear.reduce((s, a) => s + a.days, 0),
      absenceRateToday: active.length ? Math.round((outToday.length / active.length) * 1000) / 10 : 0,
    },
    outToday,
    upcoming,
    byType,
    byDepartment,
    monthly: months,
  };
}

module.exports = { stats };
