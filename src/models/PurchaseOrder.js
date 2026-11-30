const mongoose = require('mongoose');

const { Schema } = mongoose;

const STATUSES = ['Pending', 'Approved', 'Shipped', 'Delivered', 'Cancelled'];

const LineItemSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const PurchaseOrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    supplier: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
    buyer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: {
      type: [LineItemSchema],
      validate: { validator: (items) => items.length > 0, message: 'A purchase order needs at least one line item' },
    },
    totalAmount: { type: Number, default: 0 },
    status: { type: String, enum: STATUSES, default: 'Pending', index: true },
    expectedDeliveryDate: { type: Date, default: null },
    invoiceKey: { type: String, default: null },
    invoiceUrl: { type: String, default: null },
  },
  { timestamps: true }
);

PurchaseOrderSchema.statics.STATUSES = STATUSES;

function generateOrderNumber() {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PO-${stamp}-${rand}`;
}

PurchaseOrderSchema.pre('validate', function assignOrderNumber(next) {
  if (!this.orderNumber) this.orderNumber = generateOrderNumber();
  next();
});

PurchaseOrderSchema.pre('save', function computeTotal(next) {
  this.totalAmount = this.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  next();
});

module.exports = mongoose.model('PurchaseOrder', PurchaseOrderSchema);
