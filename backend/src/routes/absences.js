const express = require('express');
const service = require('../services/absenceService');

const router = express.Router();

router.get('/', (req, res) => res.json(service.list(req.query)));
router.get('/:id', (req, res) => res.json(service.get(req.params.id)));
router.post('/', (req, res) => res.status(201).json(service.create(req.body)));
router.put('/:id', (req, res) => res.json(service.update(req.params.id, req.body)));
router.patch('/:id/status', (req, res) => res.json(service.changeStatus(req.params.id, req.body)));
router.delete('/:id', (req, res) => {
  service.remove(req.params.id);
  res.status(204).end();
});

module.exports = router;
