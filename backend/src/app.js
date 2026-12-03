const express = require('express');
const cors = require('cors');
const { errorHandler, notFound } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  // CORS_ORIGIN: comma-separated list of sites allowed to call the API
  // (e.g. https://khievpov.github.io). Unset = allow any origin (local dev).
  const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  app.use(cors({ origin: origins.length ? origins : true }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', require('./routes/meta'));
  app.use('/api/employees', require('./routes/employees'));
  app.use('/api/absences', require('./routes/absences'));

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
