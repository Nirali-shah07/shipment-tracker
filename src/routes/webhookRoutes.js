const express = require('express');
const webhookController = require('../controllers/webhookController');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../utils/asyncHandler');
const { courierWebhookSchema } = require('../validators/shipmentValidators');

const router = express.Router();

router.post(
  '/courier',
  validate(courierWebhookSchema, 'body'),
  asyncHandler(webhookController.courierWebhook)
);

module.exports = router;
