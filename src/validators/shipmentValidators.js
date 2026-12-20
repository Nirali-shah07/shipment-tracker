const Joi = require('joi');
const { SHIPMENT_STATUSES, PAYMENT_MODES } = require('../constants/shipmentStatus');

const createShipmentSchema = Joi.object({
  orderId: Joi.string().trim().min(1).max(128).required(),
  sellerId: Joi.string().trim().min(1).max(128).required(),
  courier: Joi.string().trim().min(1).max(128).required(),
  pincode: Joi.string().trim().pattern(/^[0-9A-Za-z-]{3,16}$/).required()
    .messages({
      'string.pattern.base': 'pincode must be 3–16 alphanumeric characters',
    }),
  paymentMode: Joi.string()
    .valid(...Object.values(PAYMENT_MODES))
    .required(),
});

const listShipmentsQuerySchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(SHIPMENT_STATUSES))
    .optional(),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const courierWebhookSchema = Joi.object({
  shipmentId: Joi.string().uuid().required(),
  status: Joi.string()
    .valid(...Object.values(SHIPMENT_STATUSES))
    .required(),
  eventTime: Joi.alternatives()
    .try(Joi.date().iso(), Joi.string().isoDate())
    .required()
    .messages({
      'alternatives.match': 'eventTime must be a valid ISO-8601 timestamp',
    }),
});

module.exports = {
  createShipmentSchema,
  listShipmentsQuerySchema,
  courierWebhookSchema,
};
