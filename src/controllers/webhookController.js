const shipmentService = require('../services/shipmentService');

async function courierWebhook(req, res) {
  const { shipmentId, status, eventTime } = req.body;

  const result = await shipmentService.applyCourierWebhook({
    shipmentId,
    status,
    eventTime,
  });

  return res.status(200).json({
    success: true,
    data: {
      shipment: result.shipment,
      applied: result.applied,
      reason: result.reason,
    },
  });
}

module.exports = {
  courierWebhook,
};
