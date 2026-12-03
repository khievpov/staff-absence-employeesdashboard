// PostgreSQL connection pool and small query helpers.
// Rows come back with camelCase keys (full_name -> fullName) so the API
// returns the same JSON shape as before.
require('dotenv').config({ quiet: true });
const { Pool, types } = require('pg');

types.setTypeParser(1082, (v) => v); // DATE -> 'YYYY-MM-DD' string, no time zone shifts
types.setTypeParser(1700, (v) => parseFloat(v)); // NUMERIC -> number (e.g. 0.5 days)
types.setTypeParser(20, (v) => parseInt(v, 10)); // COUNT(*) -> number

const toCamel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

function camelRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) out[toCamel(k)] = v;
  return out;
}

/**
 * Creates { pool, query, one, transaction } for one database.
 * Hosted databases (Neon, Render, Supabase...) need SSL: add
 * ?sslmode=require to the URL, as their dashboards already do.
 */
function createDb(connectionString) {
  const pool = new Pool({ connectionString, max: 10 });

  /** Run a query; returns camelCase rows. */
  async function query(text, params = [], client = pool) {
    const res = await client.query(text, params);
    return res.rows.map(camelRow);
  }

  async function one(text, params, client) {
    const rows = await query(text, params, client);
    return rows[0] || null;
  }

  /**
   * Run fn inside a transaction. fn receives { query, one } bound to the
   * transaction's connection. Rolls back if fn throws.
   */
  async function transaction(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: (t, p) => query(t, p, client),
        one: (t, p) => one(t, p, client),
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return { pool, query, one, transaction };
}

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set. Copy backend/.env.example to backend/.env.');
}

module.exports = { ...createDb(process.env.DATABASE_URL), createDb };
