// Applies SQL files in db/migrations in name order, once each.
// Applied files are recorded in the schema_migrations table.
// Usage: npm run migrate
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

const DIR = path.join(__dirname, 'migrations');

/** Create the database in the URL if it doesn't exist yet. */
async function ensureDatabase(connectionString) {
  const url = new URL(connectionString);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = '/postgres';
  const admin = new Client({ connectionString: url.toString() });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (!rowCount) {
      await admin.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
      console.log(`Created database ${name}`);
    }
  } finally {
    await admin.end();
  }
}

const isLocal = (connectionString) =>
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(new URL(connectionString).hostname);

async function migrate(connectionString, { log = console.log } = {}) {
  // Hosted providers (Neon, Render...) create the database for you and often
  // don't allow connecting to the admin "postgres" database.
  if (isLocal(connectionString)) await ensureDatabase(connectionString);
  const client = new Client({ connectionString });
  await client.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (done.has(file)) continue;
      await client.query('BEGIN');
      try {
        await client.query(fs.readFileSync(path.join(DIR, file), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        log(`Applied ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} failed: ${err.message}`);
      }
    }
    log('Database schema is up to date.');
  } finally {
    await client.end();
  }
}

module.exports = { migrate, ensureDatabase };

if (require.main === module) {
  require('dotenv').config({ quiet: true, path: path.join(__dirname, '..', '.env') });
  migrate(process.env.DATABASE_URL)
    .then(() => (process.env.SEED_IF_EMPTY === 'true' ? seedIfEmpty() : null))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}

/** Load sample data only when there are no employees yet (first deploy). */
async function seedIfEmpty() {
  const db = require('../src/db');
  try {
    const { n } = await db.one('SELECT COUNT(*) AS n FROM employees');
    if (n) return;
    const { loadData } = require('./load');
    const { buildSeed } = require('../src/seedData');
    const r = await loadData(db, buildSeed());
    console.log(`Database was empty: loaded ${r.employees} sample employees and ${r.absences} absences.`);
  } finally {
    await db.pool.end();
  }
}
