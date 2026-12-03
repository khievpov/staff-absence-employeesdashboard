const express = require('express');
const ah = require('../utils/asyncHandler');
const C = require('../constants');
const db = require('../db');
const dashboard = require('../services/dashboardService');

const router = express.Router();

router.get('/meta', (req, res) => res.json({
  departments: C.DEPARTMENTS,
  employeeStatuses: C.EMPLOYEE_STATUSES,
  absenceTypes: C.ABSENCE_TYPES,
  absenceStatuses: C.ABSENCE_STATUSES,
  statusTransitions: C.STATUS_TRANSITIONS,
  rules: C.RULES,
}));
router.get('/dashboard', ah(async (req, res) => res.json(await dashboard.stats())));
router.get('/health', ah(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ ok: true, database: 'up' });
}));

module.exports = router;
