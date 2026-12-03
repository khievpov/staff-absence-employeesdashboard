// Replaces ALL data with the sample employees and absences.
// Usage: npm run seed
const db = require('../src/db');
const { buildSeed } = require('../src/seedData');
const { loadData } = require('./load');

loadData(db, buildSeed())
  .then((n) => console.log(`Seeded ${n.employees} employees and ${n.absences} absences.`))
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => db.pool.end());
