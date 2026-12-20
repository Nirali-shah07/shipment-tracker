const express = require('express');
const shipmentController = require('../controllers/shipmentController');
const { requireSeller } = require('../middleware/requireSeller');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../utils/asyncHandler');
const {
  createShipmentSchema,
  listShipmentsQuerySchema,
} = require('../validators/shipmentValidators');

const router = express.Router();

router.post(
  '/',
  requireSeller,
  validate(createShipmentSchema, 'body'),
  asyncHandler(shipmentController.createShipment)
);

router.get(
  '/',
  requireSeller,
  validate(listShipmentsQuerySchema, 'query'),
  asyncHandler(shipmentController.listShipments)
);

module.exports = router;
