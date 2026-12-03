// Tiny JSON-file data store. Keeps everything in memory and writes the whole
// file atomically (temp file + rename) after each change.
// Swap this module for a real database (PostgreSQL, MySQL, MongoDB) later —
// services only use the functions exported here.

const fs = require('fs');
const path = require('path');
const { buildSeed } = require('./seedData');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'db.json');

let state = null;

function load() {
  if (state) return state;
  if (DB_FILE !== ':memory:' && fs.existsSync(DB_FILE)) {
    state = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } else {
    state = buildSeed();
    persist();
  }
  return state;
}

function persist() {
  if (DB_FILE === ':memory:') return;
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, DB_FILE);
}

function nextId(collection) {
  const db = load();
  db.counters[collection] = (db.counters[collection] || 0) + 1;
  return db.counters[collection];
}

function all(collection) {
  return load()[collection];
}

function findById(collection, id) {
  return all(collection).find((r) => r.id === Number(id)) || null;
}

function insert(collection, record) {
  const now = new Date().toISOString();
  const row = { id: nextId(collection), ...record, createdAt: now, updatedAt: now };
  all(collection).push(row);
  persist();
  return row;
}

function update(collection, id, changes) {
  const row = findById(collection, id);
  if (!row) return null;
  Object.assign(row, changes, { updatedAt: new Date().toISOString() });
  persist();
  return row;
}

function remove(collection, id) {
  const rows = all(collection);
  const idx = rows.findIndex((r) => r.id === Number(id));
  if (idx === -1) return false;
  rows.splice(idx, 1);
  persist();
  return true;
}

/** Reset to fresh seed data (used by `npm run seed` and tests). */
function reset() {
  state = buildSeed();
  persist();
}

module.exports = { all, findById, insert, update, remove, reset, nextId };
