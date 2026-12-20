const { withTransaction } = require('../db/pool');
const shipmentRepository = require('../repositories/shipmentRepository');
const { shouldApplyStatusUpdate } = require('../constants/shipmentStatus');
const {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} = require('../utils/errors');

/**
 * Create a shipment. Retries with the same Idempotency-Key + seller return
 * the original shipment instead of creating a duplicate.
 */
async function createShipment({ payload, idempotencyKey, headerSellerId }) {
  if (payload.sellerId !== headerSellerId) {
    throw new ForbiddenError(
      'sellerId in body must match x-seller-id header'
    );
  }

  return withTransaction(async (client) => {
    if (idempotencyKey) {
      const existing = await shipmentRepository.findByIdempotencyKey(
        client,
        idempotencyKey,
        headerSellerId
      );
      if (existing) {
        return { shipment: existing, created: false };
      }
    }

    const shipment = await shipmentRepository.createShipment(client, payload);

    if (idempotencyKey) {
      try {
        await shipmentRepository.saveIdempotencyKey(
          client,
          idempotencyKey,
          headerSellerId,
          shipment.id
        );
      } catch (err) {
        // Concurrent retry with the same key — return the winner's shipment.
        if (err.code === '23505') {
          const existing = await shipmentRepository.findByIdempotencyKey(
            client,
            idempotencyKey,
            headerSellerId
          );
          if (existing) {
            return { shipment: existing, created: false };
          }
        }
        throw err;
      }
    }

    return { shipment, created: true };
  });
}

async function listShipments({ sellerId, status, page, limit }) {
  const offset = (page - 1) * limit;
  const { items, total } = await shipmentRepository.listBySeller({
    sellerId,
    status,
    limit,
    offset,
  });

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 0,
    },
  };
}

/**
 * Apply a courier webhook update.
 * - Duplicate events (same shipmentId + status + eventTime) are no-ops.
 * - Older eventTime never overwrites a newer status.
 */
async function applyCourierWebhook({ shipmentId, status, eventTime }) {
  const normalizedEventTime = new Date(eventTime);
  if (Number.isNaN(normalizedEventTime.getTime())) {
    throw new BadRequestError('eventTime must be a valid ISO-8601 timestamp');
  }

  return withTransaction(async (client) => {
    const shipment = await shipmentRepository.findByIdForUpdate(client, shipmentId);
    if (!shipment) {
      throw new NotFoundError(`Shipment not found: ${shipmentId}`);
    }

    const decision = shouldApplyStatusUpdate({
      currentStatus: shipment.status,
      currentEventTime: shipment.lastEventTime,
      nextStatus: status,
      nextEventTime: normalizedEventTime,
    });

    const isNewEvent = await shipmentRepository.insertEventIfNew(client, {
      shipmentId,
      status,
      eventTime: normalizedEventTime.toISOString(),
      applied: decision.apply,
    });

    // Exact duplicate webhook payload — acknowledge without changing state.
    if (!isNewEvent && !decision.apply) {
      return {
        shipment,
        applied: false,
        reason: 'duplicate',
      };
    }

    if (!decision.apply) {
      return {
        shipment,
        applied: false,
        reason: decision.reason,
      };
    }

    const updated = await shipmentRepository.updateStatus(
      client,
      shipmentId,
      status,
      normalizedEventTime.toISOString()
    );

    return {
      shipment: updated,
      applied: true,
      reason: decision.reason,
    };
  });
}

module.exports = {
  createShipment,
  listShipments,
  applyCourierWebhook,
};
