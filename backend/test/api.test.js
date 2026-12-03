// Runs against TEST_DATABASE_URL (never the dev database). It is created,
// migrated and reloaded with sample data before every test.
require('dotenv').config({ quiet: true });

if (!process.env.TEST_DATABASE_URL) throw new Error('Set TEST_DATABASE_URL in backend/.env');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;

const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { migrate } = require('../db/migrate');
const { loadData } = require('../db/load');
const { buildSeed } = require('../src/seedData');
const { createApp } = require('../src/app');
const db = require('../src/db');
const { today, addDays, isWeekend } = require('../src/utils/dates');

let server;
let base;

before(async () => {
  await migrate(process.env.TEST_DATABASE_URL, { log: () => {} });
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => {
  server.close();
  await db.pool.end();
});
beforeEach(() => loadData(db, buildSeed()));

async function api(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** Next Monday at least `weeksAhead` weeks from today. */
function nextMonday(weeksAhead = 8) {
  let d = addDays(today(), weeksAhead * 7);
  while (new Date(`${d}T00:00:00Z`).getUTCDay() !== 1) d = addDays(d, 1);
  return d;
}

const newEmployee = {
  code: 'EMP-100', fullName: 'Test Person', email: 'test.person@company.com',
  department: 'Engineering', position: 'Developer', hireDate: '2020-01-01',
};

test('lists employees with search and pagination', async () => {
  const r = await api('GET', '/employees?search=engineering&limit=2');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.length, 2);
  assert.equal(r.body.pagination.total, 3);
});

test('creates employee and rejects duplicate email/code', async () => {
  const ok = await api('POST', '/employees', newEmployee);
  assert.equal(ok.status, 201);
  assert.equal(ok.body.annualLeaveQuota, 18);

  const dup = await api('POST', '/employees', newEmployee);
  assert.equal(dup.status, 422);
  assert.ok(dup.body.details.code);
  assert.ok(dup.body.details.email);
});

test('reports every invalid employee field at once', async () => {
  const r = await api('POST', '/employees', { email: 'nope', department: 'Space', hireDate: '2099-01-01' });
  assert.equal(r.status, 422);
  for (const f of ['code', 'fullName', 'email', 'department', 'position']) assert.ok(r.body.details[f], f);
});

test('blocks deleting an employee who has absence history', async () => {
  const r = await api('DELETE', '/employees/1');
  assert.equal(r.status, 409);
  const created = await api('POST', '/employees', newEmployee);
  assert.equal((await api('DELETE', `/employees/${created.body.id}`)).status, 204);
});

test('creates absence, counts only working days, starts Pending', async () => {
  const mon = nextMonday();
  const r = await api('POST', '/absences', {
    employeeId: 3, type: 'Personal Leave', startDate: mon, endDate: addDays(mon, 6), reason: 'Family matters',
  });
  assert.equal(r.status, 201);
  assert.equal(r.body.days, 5); // Mon..Sun = 5 working days
  assert.equal(r.body.status, 'Pending');
  assert.equal(r.body.employeeName, 'Maly Sok');
});

test('rejects end before start and weekend-only requests', async () => {
  const mon = nextMonday();
  const r1 = await api('POST', '/absences', { employeeId: 3, type: 'Other', startDate: mon, endDate: addDays(mon, -1), reason: 'Something' });
  assert.equal(r1.status, 422);
  assert.ok(r1.body.details.endDate);

  const sat = addDays(mon, 5);
  assert.ok(isWeekend(sat));
  const r2 = await api('POST', '/absences', { employeeId: 3, type: 'Other', startDate: sat, endDate: addDays(sat, 1), reason: 'Something' });
  assert.equal(r2.status, 422);
});

test('rejects overlapping absence for same employee', async () => {
  const mon = nextMonday();
  const body = { employeeId: 3, type: 'Training', startDate: mon, endDate: addDays(mon, 2), reason: 'Conference' };
  assert.equal((await api('POST', '/absences', body)).status, 201);
  const r = await api('POST', '/absences', { ...body, startDate: addDays(mon, 1), endDate: addDays(mon, 1) });
  assert.equal(r.status, 409);
});

test('enforces annual leave quota', async () => {
  await api('PUT', '/employees/3', { annualLeaveQuota: 3 });
  const mon = nextMonday();
  const r = await api('POST', '/absences', { employeeId: 3, type: 'Annual Leave', startDate: mon, endDate: addDays(mon, 4), reason: 'Long holiday' });
  assert.equal(r.status, 422);
  assert.match(r.body.details.type, /Not enough annual leave/);
});

test('long sick leave requires a medical certificate', async () => {
  const mon = nextMonday();
  const body = { employeeId: 3, type: 'Sick Leave', startDate: mon, endDate: addDays(mon, 3), reason: 'Surgery recovery' };
  const r = await api('POST', '/absences', body);
  assert.equal(r.status, 422);
  assert.ok(r.body.details.medicalCertificate);
  assert.equal((await api('POST', '/absences', { ...body, medicalCertificate: true })).status, 201);
});

test('half day only for single-day requests and counts 0.5', async () => {
  const mon = nextMonday();
  const bad = await api('POST', '/absences', { employeeId: 3, type: 'Other', startDate: mon, endDate: addDays(mon, 1), halfDay: true, reason: 'Appointment' });
  assert.equal(bad.status, 422);
  const ok = await api('POST', '/absences', { employeeId: 3, type: 'Other', startDate: mon, endDate: mon, halfDay: true, reason: 'Appointment' });
  assert.equal(ok.body.days, 0.5);
});

test('inactive employees cannot request absences', async () => {
  const mon = nextMonday();
  const r = await api('POST', '/absences', { employeeId: 12, type: 'Other', startDate: mon, endDate: mon, reason: 'Anything' });
  assert.equal(r.status, 422);
  assert.ok(r.body.details.employeeId);
});

test('status workflow: approve, no edit after approval, reject needs comment', async () => {
  const mon = nextMonday();
  const a = (await api('POST', '/absences', { employeeId: 3, type: 'Training', startDate: mon, endDate: mon, reason: 'Course day' })).body;

  assert.equal((await api('PATCH', `/absences/${a.id}/status`, { status: 'Approved' })).status, 200);
  assert.equal((await api('PUT', `/absences/${a.id}`, { reason: 'Changed it' })).status, 409);
  assert.equal((await api('DELETE', `/absences/${a.id}`)).status, 409);
  assert.equal((await api('PATCH', `/absences/${a.id}/status`, { status: 'Rejected', comment: 'x' })).status, 409);
  assert.equal((await api('PATCH', `/absences/${a.id}/status`, { status: 'Cancelled' })).status, 200);

  const b = (await api('POST', '/absences', { employeeId: 3, type: 'Training', startDate: mon, endDate: mon, reason: 'Course day' })).body;
  const noComment = await api('PATCH', `/absences/${b.id}/status`, { status: 'Rejected' });
  assert.equal(noComment.status, 422);
  assert.equal((await api('PATCH', `/absences/${b.id}/status`, { status: 'Rejected', comment: 'Busy week' })).status, 200);
  assert.equal((await api('DELETE', `/absences/${b.id}`)).status, 204);
});

test('dashboard returns totals', async () => {
  const r = await api('GET', '/dashboard');
  assert.equal(r.status, 200);
  assert.equal(r.body.totals.employees, 12);
  assert.equal(r.body.monthly.length, 6);
});

test('unknown ids return 404', async () => {
  assert.equal((await api('GET', '/employees/999')).status, 404);
  assert.equal((await api('GET', '/absences/999')).status, 404);
});

test('database itself blocks overlapping active absences', async () => {
  const mon = nextMonday();
  const insert = (status) => db.query(
    `INSERT INTO absences (employee_id, type, start_date, end_date, days, reason, status)
     VALUES (3, 'Other', $1, $1, 1, 'Direct insert', $2)`, [mon, status]);
  await insert('Approved');
  await insert('Rejected'); // rejected requests don't hold the dates
  await assert.rejects(insert('Pending'), { code: '23P01' });
});

test('concurrent requests for the same dates: only one succeeds', async () => {
  const mon = nextMonday();
  const body = { employeeId: 3, type: 'Training', startDate: mon, endDate: mon, reason: 'Same day twice' };
  const results = await Promise.all([api('POST', '/absences', body), api('POST', '/absences', body)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
});

test('search treats % and _ literally', async () => {
  const r = await api('GET', '/employees?search=%25');
  assert.equal(r.body.pagination.total, 0);
});
