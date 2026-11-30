/** Must run after requireAuth. Rejects anyone whose role isn't in the allow-list. */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires one of these roles: ${allowedRoles.join(', ')}` });
    }
    next();
  };
}

module.exports = requireRole;
