const express = require('express');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../services/tokenService');

const router = express.Router();

router.post(
  '/register',
  asyncHandler(async (req, res) => {
    const { name, email, password, role, supplier } = req.body;

    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'name, email, password and role are required' });
    }
    if (!User.ROLES.includes(role)) {
      return res.status(400).json({ error: `role must be one of: ${User.ROLES.join(', ')}` });
    }
    if (role === 'Supplier' && !supplier) {
      return res.status(400).json({ error: 'A Supplier account must include a "supplier" id' });
    }

    const passwordHash = await User.hashPassword(password);
    const user = await User.create({ name, email, passwordHash, role, supplier: role === 'Supplier' ? supplier : null });

    res.status(201).json({ user: user.toSafeJSON(), token: signToken(user) });
  })
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    const valid = user && (await user.comparePassword(password));
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    res.json({ user: user.toSafeJSON(), token: signToken(user) });
  })
);

module.exports = router;
