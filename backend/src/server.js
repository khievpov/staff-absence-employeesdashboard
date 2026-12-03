const { createApp } = require('./app');
const db = require('./db');

const PORT = process.env.PORT || 3000;

async function start() {
  try {
    await db.query('SELECT 1');
  } catch (err) {
    console.error(`Cannot connect to PostgreSQL (${err.message}).`);
    console.error('Start it with `docker compose up -d` in the project folder and check DATABASE_URL in backend/.env.');
    process.exit(1);
  }
  createApp().listen(PORT, () => {
    console.log(`Staff Absence API running on http://localhost:${PORT}/api (PostgreSQL connected)`);
  });
}

start();
