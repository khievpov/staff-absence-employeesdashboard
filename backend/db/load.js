// Replaces all data in the database with the given employees and absences
// (keeping their ids), then moves the id sequences past the highest id.
// Shared by `npm run seed` and `npm run import-json`.

async function loadData(db, { employees, absences }) {
  return db.transaction(async (tx) => {
    await tx.query('TRUNCATE absences, employees RESTART IDENTITY CASCADE');

    for (const e of employees) {
      await tx.query(
        `INSERT INTO employees (id, code, full_name, email, phone, department, position,
           hire_date, annual_leave_quota, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11, now()),COALESCE($12, now()))`,
        [e.id, e.code, e.fullName, e.email, e.phone || '', e.department, e.position,
          e.hireDate, e.annualLeaveQuota, e.status, e.createdAt, e.updatedAt],
      );
    }
    for (const a of absences) {
      await tx.query(
        `INSERT INTO absences (id, employee_id, type, start_date, end_date, half_day, days, reason,
           medical_certificate, status, review_comment, reviewed_at, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,COALESCE($13, now()),COALESCE($14, now()))`,
        [a.id, a.employeeId, a.type, a.startDate, a.endDate, !!a.halfDay, a.days, a.reason,
          !!a.medicalCertificate, a.status, a.reviewComment || '', a.reviewedAt, a.createdAt, a.updatedAt],
      );
    }

    await tx.query(`SELECT setval('employees_id_seq', GREATEST((SELECT MAX(id) FROM employees), 1), (SELECT COUNT(*) > 0 FROM employees))`);
    await tx.query(`SELECT setval('absences_id_seq', GREATEST((SELECT MAX(id) FROM absences), 1), (SELECT COUNT(*) > 0 FROM absences))`);
    return { employees: employees.length, absences: absences.length };
  });
}

module.exports = { loadData };
