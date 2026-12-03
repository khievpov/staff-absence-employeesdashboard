const express = require('express');
const C = require('../constants');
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
router.get('/dashboard', (req, res) => res.json(dashboard.stats()));
router.get('/health', (req, res) => res.json({ ok: true }));

module.exports = router;
