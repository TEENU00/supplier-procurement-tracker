const mongoose = require('mongoose');

const { Schema } = mongoose;

const SupplierSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  { timestamps: true }
);

SupplierSchema.index({ name: 'text' });

module.exports = mongoose.model('Supplier', SupplierSchema);
