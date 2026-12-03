const express = require('express');
const ah = require('../utils/asyncHandler');
const service = require('../services/employeeService');

const router = express.Router();

router.get('/', ah(async (req, res) => res.json(await service.list(req.query))));
router.get('/next-code', ah(async (req, res) => res.json({ code: await service.suggestNextCode() })));
router.get('/:id', ah(async (req, res) => res.json(await service.get(req.params.id))));
router.get('/:id/balance', ah(async (req, res) => res.json(await service.balance(req.params.id, req.query.year))));
router.post('/', ah(async (req, res) => res.status(201).json(await service.create(req.body))));
router.put('/:id', ah(async (req, res) => res.json(await service.update(req.params.id, req.body))));
router.delete('/:id', ah(async (req, res) => {
  await service.remove(req.params.id);
  res.status(204).end();
}));

module.exports = router;
