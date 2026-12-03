const db = require('../db');
const dates = require('../utils/dates');
const { ABSENCE_TYPES, DEPARTMENTS } = require('../constants');

async function stats() {
  const t = dates.today();
  const year = Number(t.slice(0, 4));

  const totals = await db.one(
    `SELECT
       (SELECT COUNT(*) FROM employees) AS employees,
       (SELECT COUNT(*) FROM employees WHERE status = 'Active') AS active_employees,
       (SELECT COUNT(*) FROM absences WHERE status = 'Pending') AS pending_requests,
       (SELECT COALESCE(SUM(days), 0) FROM absences
          WHERE status = 'Approved' AND EXTRACT(YEAR FROM start_date) = $1) AS approved_days_this_year`,
    [year],
  );

  const outToday = await db.query(
    `SELECT a.id, a.type, a.start_date, a.end_date, e.full_name AS employee_name, e.department
     FROM absences a JOIN employees e ON e.id = a.employee_id
     WHERE a.status = 'Approved' AND $1::date BETWEEN a.start_date AND a.end_date
     ORDER BY e.full_name`,
    [t],
  );

  const upcoming = await db.query(
    `SELECT a.id, a.type, a.start_date, a.end_date, e.full_name AS employee_name
     FROM absences a JOIN employees e ON e.id = a.employee_id
     WHERE a.status = 'Approved' AND a.start_date > $1::date AND a.start_date <= $1::date + 7
     ORDER BY a.start_date`,
    [t],
  );

  const byTypeRows = await db.query(
    `SELECT type, SUM(days) AS days FROM absences
     WHERE status = 'Approved' AND EXTRACT(YEAR FROM start_date) = $1 GROUP BY type`,
    [year],
  );
  const byDeptRows = await db.query(
    `SELECT e.department, SUM(a.days) AS days
     FROM absences a JOIN employees e ON e.id = a.employee_id
     WHERE a.status = 'Approved' AND EXTRACT(YEAR FROM a.start_date) = $1 GROUP BY e.department`,
    [year],
  );
  const monthlyRows = await db.query(
    `SELECT to_char(start_date, 'YYYY-MM') AS month, SUM(days) AS days FROM absences
     WHERE status = 'Approved' AND start_date >= date_trunc('month', $1::date) - interval '5 months'
     GROUP BY 1`,
    [t],
  );

  const typeDays = new Map(byTypeRows.map((r) => [r.type, r.days]));
  const deptDays = new Map(byDeptRows.map((r) => [r.department, r.days]));
  const monthDays = new Map(monthlyRows.map((r) => [r.month, r.days]));

  // Last 6 months, filling months with no absences with 0.
  const months = [];
  const now = new Date(`${t}T00:00:00Z`);
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = d.toISOString().slice(0, 7);
    months.push({
      month: key,
      label: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      days: monthDays.get(key) || 0,
    });
  }

  return {
    today: t,
    totals: {
      employees: totals.employees,
      activeEmployees: totals.activeEmployees,
      outToday: outToday.length,
      pendingRequests: totals.pendingRequests,
      approvedDaysThisYear: totals.approvedDaysThisYear,
      absenceRateToday: totals.activeEmployees
        ? Math.round((outToday.length / totals.activeEmployees) * 1000) / 10 : 0,
    },
    outToday,
    upcoming,
    byType: ABSENCE_TYPES.map((type) => ({ type, days: typeDays.get(type) || 0 })).filter((r) => r.days > 0),
    byDepartment: DEPARTMENTS.map((department) => ({ department, days: deptDays.get(department) || 0 })),
    monthly: months,
  };
}

module.exports = { stats };
