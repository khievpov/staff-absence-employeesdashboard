// One-time import of the old JSON-file data (data/db.json) into PostgreSQL.
// Replaces whatever is in the database. Usage: npm run import-json [path]
const fs = require('fs');
const path = require('path');
const db = require('../src/db');
const { loadData } = require('./load');

const file = process.argv[2] || path.join(__dirname, '..', 'data', 'db.json');
if (!fs.existsSync(file)) {
  console.error(`No JSON data found at ${file}`);
  process.exit(1);
}

loadData(db, JSON.parse(fs.readFileSync(file, 'utf8')))
  .then((n) => console.log(`Imported ${n.employees} employees and ${n.absences} absences from ${file}.`))
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => db.pool.end());
