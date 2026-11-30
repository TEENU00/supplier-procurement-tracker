const express = require('express');
const multer = require('multer');
const PurchaseOrder = require('../models/PurchaseOrder');
const Supplier = require('../models/Supplier');
const requireAuth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, paginate } = require('../utils/paginate');
const { canSetStatus } = require('../services/orderWorkflow');
const { uploadInvoice } = require('../services/s3');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.use(requireAuth);

function isOwnOrder(order, user) {
  return user.role === 'Supplier' && order.supplier.toString() === user.supplierId;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = {};

    if (req.user.role === 'Supplier') {
      filter.supplier = req.user.supplierId;
    } else if (req.query.supplier) {
      filter.supplier = req.query.supplier;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.buyer) filter.buyer = req.query.buyer;
    if (req.query.orderNumber) filter.orderNumber = new RegExp(req.query.orderNumber, 'i');
    if (req.query.dateFrom || req.query.dateTo) {
      filter.createdAt = {};
      if (req.query.dateFrom) filter.createdAt.$gte = new Date(req.query.dateFrom);
      if (req.query.dateTo) filter.createdAt.$lte = new Date(req.query.dateTo);
    }

    const { items, meta } = await paginate(PurchaseOrder, filter, parsePagination(req.query), {
      populate: [{ path: 'supplier', select: 'name contactEmail' }, { path: 'buyer', select: 'name email' }],
    });
    res.json({ orders: items, meta });
  })
);

router.post(
  '/',
  requireRole('Admin', 'Buyer'),
  asyncHandler(async (req, res) => {
    const { supplier, items, expectedDeliveryDate } = req.body;
    if (!supplier || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'supplier and a non-empty items array are required' });
    }

    const supplierDoc = await Supplier.findById(supplier);
    if (!supplierDoc) return res.status(400).json({ error: 'supplier does not exist' });

    const order = await PurchaseOrder.create({
      supplier,
      buyer: req.user.id,
      items,
      expectedDeliveryDate: expectedDeliveryDate || null,
    });
    res.status(201).json(order);
  })
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const order = await PurchaseOrder.findById(req.params.id).populate('supplier', 'name contactEmail').populate('buyer', 'name email');
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    if (req.user.role === 'Supplier' && !isOwnOrder(order, req.user)) {
      return res.status(403).json({ error: 'You can only view your own orders' });
    }
    res.json(order);
  })
);

router.put(
  '/:id',
  requireRole('Admin', 'Buyer'),
  asyncHandler(async (req, res) => {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    if (order.status !== 'Pending') {
      return res.status(409).json({ error: 'Only a Pending order can be edited; cancel and recreate it instead' });
    }

    const { items, expectedDeliveryDate } = req.body;
    if (items !== undefined) order.items = items;
    if (expectedDeliveryDate !== undefined) order.expectedDeliveryDate = expectedDeliveryDate;

    await order.save();
    res.json(order);
  })
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const { status: nextStatus } = req.body;
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });

    if (req.user.role === 'Supplier' && !isOwnOrder(order, req.user)) {
      return res.status(403).json({ error: 'You can only update your own orders' });
    }
    if (!canSetStatus(order.status, nextStatus, req.user.role)) {
      return res.status(409).json({ error: `A ${req.user.role} cannot move an order from "${order.status}" to "${nextStatus}"` });
    }

    order.status = nextStatus;
    await order.save();
    res.json(order);
  })
);

router.post(
  '/:id/invoice',
  upload.single('invoice'),
  asyncHandler(async (req, res) => {
    const order = await PurchaseOrder.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    if (req.user.role === 'Supplier' && !isOwnOrder(order, req.user)) {
      return res.status(403).json({ error: 'You can only upload invoices for your own orders' });
    }
    if (!req.file) return res.status(400).json({ error: 'An "invoice" file is required' });

    const { key, url } = await uploadInvoice({
      orderId: order._id.toString(),
      filename: req.file.originalname,
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
    });

    order.invoiceKey = key;
    order.invoiceUrl = url;
    await order.save();
    res.json(order);
  })
);

router.delete(
  '/:id',
  requireRole('Admin'),
  asyncHandler(async (req, res) => {
    const order = await PurchaseOrder.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    res.status(204).send();
  })
);

module.exports = router;
