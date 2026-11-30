const jwt = require('jsonwebtoken');

function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role, supplier: user.supplier ? user.supplier.toString() : null },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
}

function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET);
}

module.exports = { signToken, verifyToken };
