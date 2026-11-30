const express = require('express');
const Supplier = require('../models/Supplier');
const requireAuth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginate } = require('../utils/paginate');

const router = express.Router();

router.use(requireAuth);

// Admin + Buyer can browse the supplier directory; Supplier accounts only ever
// see their own record, via GET /:id below.
router.get(
  '/',
  requireRole('Admin', 'Buyer'),
  asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.q) filter.$text = { $search: req.query.q };

    const { items, meta } = await paginate(Supplier, filter, parsePagination(req.query));
    res.json({ suppliers: items, meta });
  })
);

router.post(
  '/',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const { name, contactEmail, phone, address, status } = req.body;
    if (!name || !contactEmail) {
      return res.status(400).json({ error: 'name and contactEmail are required' });
    }
    const supplier = await Supplier.create({ name, contactEmail, phone, address, status });
    res.status(201).json(supplier);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (req.user.role === 'Supplier' && req.user.supplierId !== req.params.id) {
      return res.status(403).json({ error: 'You can only view your own supplier record' });
    }

    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
    res.json(supplier);
  })
);

router.put(
  '/:id',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const { name, contactEmail, phone, address, status } = req.body;
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });

    if (name !== undefined) supplier.name = name;
    if (contactEmail !== undefined) supplier.contactEmail = contactEmail;
    if (phone !== undefined) supplier.phone = phone;
    if (address !== undefined) supplier.address = address;
    if (status !== undefined) supplier.status = status;

    await supplier.save();
    res.json(supplier);
  })
);

router.delete(
  '/:id',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const supplier = await Supplier.findByIdAndDelete(req.params.id);
    if (!supplier) return res.status(404).json({ error: 'Supplier not found' });
    res.status(204).send();
  })
);

module.exports = router;
