const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { Schema } = mongoose;

const ROLES = ['Admin', 'Buyer', 'Supplier'];

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    // Only meaningful for role: 'Supplier' — links the login to the Supplier
    // record it's allowed to see orders for.
    supplier: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
  },
  { timestamps: true }
);

UserSchema.statics.ROLES = ROLES;

UserSchema.statics.hashPassword = function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
};

UserSchema.methods.comparePassword = function comparePassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

UserSchema.methods.toSafeJSON = function toSafeJSON() {
  const { _id, name, email, role, supplier, createdAt, updatedAt } = this;
  return { _id, name, email, role, supplier, createdAt, updatedAt };
};

module.exports = mongoose.model('User', UserSchema);
