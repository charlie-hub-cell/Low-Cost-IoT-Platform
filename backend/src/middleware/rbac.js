// Role hierarchy: administrator > operator > viewer
const RANK = { viewer: 1, operator: 2, administrator: 3 };

function requireRole(minRole) {
  return (req, res, next) => {
    const role = req.user?.role;
    if (!role || (RANK[role] || 0) < RANK[minRole]) {
      return res.status(403).json({ error: `Requires ${minRole} role or higher` });
    }
    next();
  };
}

module.exports = { requireRole };
