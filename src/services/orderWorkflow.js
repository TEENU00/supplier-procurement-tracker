// Which roles may move a purchase order from one status to the next.
// 'Supplier' transitions additionally require the order to belong to that
// supplier (checked by the route, not here).
const TRANSITIONS = {
  Pending: {
    Approved: ['Admin', 'Buyer'],
    Cancelled: ['Admin', 'Buyer'],
  },
  Approved: {
    Shipped: ['Admin', 'Supplier'],
    Cancelled: ['Admin'],
  },
  Shipped: {
    Delivered: ['Admin', 'Buyer'],
  },
  Delivered: {},
  Cancelled: {},
};

function canSetStatus(currentStatus, nextStatus, role) {
  const allowedRoles = TRANSITIONS[currentStatus]?.[nextStatus];
  return Array.isArray(allowedRoles) && allowedRoles.includes(role);
}

module.exports = { TRANSITIONS, canSetStatus };
