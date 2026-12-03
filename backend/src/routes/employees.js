const express = require('express');
const service = require('../services/employeeService');

const router = express.Router();

router.get('/', (req, res) => res.json(service.list(req.query)));
router.get('/next-code', (req, res) => res.json({ code: service.suggestNextCode() }));
router.get('/:id', (req, res) => res.json(service.get(req.params.id)));
router.get('/:id/balance', (req, res) => res.json(service.balance(req.params.id, req.query.year)));
router.post('/', (req, res) => res.status(201).json(service.create(req.body)));
router.put('/:id', (req, res) => res.json(service.update(req.params.id, req.body)));
router.delete('/:id', (req, res) => {
  service.remove(req.params.id);
  res.status(204).end();
});

module.exports = router;
