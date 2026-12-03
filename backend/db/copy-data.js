// Copies all employees and absences from the database in DATABASE_URL
// (your local one, from .env) into another database, e.g. your hosted one.
// The target must already have the tables (run migrate against it first,
// or deploy once). ALL existing data in the target is replaced.
//
// Usage: npm run copy-data -- "postgres://user:pass@host/db?sslmode=require"
const db = require('../src/db');
const { loadData } = require('./load');

const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run copy-data -- "<target DATABASE_URL>"');
  process.exit(1);
}
if (target === process.env.DATABASE_URL) {
  console.error('Target is the same as DATABASE_URL — nothing to do.');
  process.exit(1);
}

(async () => {
  const dest = db.createDb(target);
  try {
    const employees = await db.query('SELECT * FROM employees ORDER BY id');
    const absences = await db.query('SELECT * FROM absences ORDER BY id');
    const n = await loadData(dest, { employees, absences });
    console.log(`Copied ${n.employees} employees and ${n.absences} absences to ${new URL(target).host}.`);
  } catch (err) {
    console.error(err.message);
    process.exitCode = 1;
  } finally {
    await Promise.all([db.pool.end(), dest.pool.end()]);
  }
})();
