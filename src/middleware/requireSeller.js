const { UnauthorizedError } = require('../utils/errors');

/**
 * Sellers are identified via the x-seller-id header.
 * In production this would typically be derived from an auth token.
 */
function requireSeller(req, _res, next) {
  const sellerId = req.header('x-seller-id');

  if (!sellerId || !String(sellerId).trim()) {
    return next(new UnauthorizedError('Missing required header: x-seller-id'));
  }

  req.sellerId = String(sellerId).trim();
  return next();
}

module.exports = { requireSeller };
