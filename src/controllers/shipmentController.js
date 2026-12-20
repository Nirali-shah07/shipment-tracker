const shipmentService = require('../services/shipmentService');
const { BadRequestError } = require('../utils/errors');

async function createShipment(req, res) {
  const idempotencyKey = req.header('Idempotency-Key');

  if (idempotencyKey !== undefined && !String(idempotencyKey).trim()) {
    throw new BadRequestError('Idempotency-Key header must not be empty when provided');
  }

  const { shipment, created } = await shipmentService.createShipment({
    payload: req.body,
    idempotencyKey: idempotencyKey ? String(idempotencyKey).trim() : null,
    headerSellerId: req.sellerId,
  });

  return res.status(created ? 201 : 200).json({
    success: true,
    data: shipment,
    meta: { created },
  });
}

async function listShipments(req, res) {
  const result = await shipmentService.listShipments({
    sellerId: req.sellerId,
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit,
  });

  return res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
}

module.exports = {
  createShipment,
  listShipments,
};
