const User = require('../../src/models/User');
const Supplier = require('../../src/models/Supplier');
const { signToken } = require('../../src/services/tokenService');

async function createUser({ name, email, password = 'password123', role, supplier = null }) {
  const passwordHash = await User.hashPassword(password);
  const user = await User.create({ name, email, passwordHash, role, supplier });
  return { user, token: signToken(user) };
}

async function createSupplier(overrides = {}) {
  return Supplier.create({
    name: 'Acme Supplies',
    contactEmail: 'sales@acme.test',
    ...overrides,
  });
}

module.exports = { createUser, createSupplier };
