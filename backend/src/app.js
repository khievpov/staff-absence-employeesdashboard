const express = require('express');
const cors = require('cors');
const { errorHandler, notFound } = require('./middleware/errorHandler');

function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', require('./routes/meta'));
  app.use('/api/employees', require('./routes/employees'));
  app.use('/api/absences', require('./routes/absences'));

  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
