const { pool } = require('../db/pool');

function mapShipmentRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    orderId: row.order_id,
    sellerId: row.seller_id,
    courier: row.courier,
    pincode: row.pincode,
    paymentMode: row.payment_mode,
    status: row.status,
    lastEventTime: row.last_event_time,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function createShipment(client, data) {
  const result = await client.query(
    `INSERT INTO shipments
       (order_id, seller_id, courier, pincode, payment_mode, status)
     VALUES ($1, $2, $3, $4, $5, 'BOOKED')
     RETURNING *`,
    [data.orderId, data.sellerId, data.courier, data.pincode, data.paymentMode]
  );
  return mapShipmentRow(result.rows[0]);
}

async function findByIdempotencyKey(client, idempotencyKey, sellerId) {
  const result = await client.query(
    `SELECT s.*
     FROM idempotency_keys ik
     JOIN shipments s ON s.id = ik.shipment_id
     WHERE ik.idempotency_key = $1 AND ik.seller_id = $2`,
    [idempotencyKey, sellerId]
  );
  return mapShipmentRow(result.rows[0]);
}

async function saveIdempotencyKey(client, idempotencyKey, sellerId, shipmentId) {
  await client.query(
    `INSERT INTO idempotency_keys (idempotency_key, seller_id, shipment_id)
     VALUES ($1, $2, $3)`,
    [idempotencyKey, sellerId, shipmentId]
  );
}

async function listBySeller({ sellerId, status, limit, offset }) {
  const params = [sellerId];
  let where = 'WHERE seller_id = $1';

  if (status) {
    params.push(status);
    where += ` AND status = $${params.length}`;
  }

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total FROM shipments ${where}`,
    params
  );

  params.push(limit);
  params.push(offset);

  const result = await pool.query(
    `SELECT *
     FROM shipments
     ${where}
     ORDER BY created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    items: result.rows.map(mapShipmentRow),
    total: countResult.rows[0].total,
  };
}

async function findByIdForUpdate(client, shipmentId) {
  const result = await client.query(
    `SELECT * FROM shipments WHERE id = $1 FOR UPDATE`,
    [shipmentId]
  );
  return mapShipmentRow(result.rows[0]);
}

async function updateStatus(client, shipmentId, status, eventTime) {
  const result = await client.query(
    `UPDATE shipments
     SET status = $2,
         last_event_time = $3,
         updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [shipmentId, status, eventTime]
  );
  return mapShipmentRow(result.rows[0]);
}

/**
 * Insert event audit row. Returns false if the exact event already exists (duplicate).
 */
async function insertEventIfNew(client, { shipmentId, status, eventTime, applied }) {
  const result = await client.query(
    `INSERT INTO shipment_events (shipment_id, status, event_time, applied)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (shipment_id, status, event_time) DO NOTHING
     RETURNING id`,
    [shipmentId, status, eventTime, applied]
  );
  return result.rowCount > 0;
}

module.exports = {
  mapShipmentRow,
  createShipment,
  findByIdempotencyKey,
  saveIdempotencyKey,
  listBySeller,
  findByIdForUpdate,
  updateStatus,
  insertEventIfNew,
};
