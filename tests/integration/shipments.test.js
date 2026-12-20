const request = require('supertest');
const { createApp } = require('../../src/app');
const { pool } = require('../../src/db/pool');
const { MIGRATION_SQL } = require('../../src/db/migrate');

const app = createApp();

async function resetDatabase() {
  await pool.query(`
    DROP TABLE IF EXISTS shipment_events CASCADE;
    DROP TABLE IF EXISTS idempotency_keys CASCADE;
    DROP TABLE IF EXISTS shipments CASCADE;
  `);
  await pool.query(MIGRATION_SQL);
}

beforeAll(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await pool.end();
});

beforeEach(async () => {
  await pool.query('TRUNCATE shipment_events, idempotency_keys, shipments CASCADE');
});

describe('POST /shipments', () => {
  const payload = {
    orderId: 'ORD-1001',
    sellerId: 'seller-a',
    courier: 'Delhivery',
    pincode: '400001',
    paymentMode: 'PREPAID',
  };

  test('creates a shipment with BOOKED status', async () => {
    const res = await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .set('Idempotency-Key', 'key-create-1')
      .send(payload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('BOOKED');
    expect(res.body.data.orderId).toBe('ORD-1001');
    expect(res.body.meta.created).toBe(true);
  });

  test('returns the same shipment when Idempotency-Key is retried', async () => {
    const first = await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .set('Idempotency-Key', 'retry-key-1')
      .send(payload);

    const second = await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .set('Idempotency-Key', 'retry-key-1')
      .send({ ...payload, orderId: 'ORD-DIFFERENT' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.data.id).toBe(first.body.data.id);
    expect(second.body.data.orderId).toBe('ORD-1001');
    expect(second.body.meta.created).toBe(false);

    const count = await pool.query('SELECT COUNT(*)::int AS c FROM shipments');
    expect(count.rows[0].c).toBe(1);
  });

  test('rejects create when body sellerId does not match x-seller-id', async () => {
    const res = await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .send({ ...payload, sellerId: 'seller-b' });

    expect(res.status).toBe(403);
  });
});

describe('GET /shipments', () => {
  test('lists only the calling seller shipments with status filter and pagination', async () => {
    await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .send({
        orderId: 'A1',
        sellerId: 'seller-a',
        courier: 'Bluedart',
        pincode: '110001',
        paymentMode: 'COD',
      });

    await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-b')
      .send({
        orderId: 'B1',
        sellerId: 'seller-b',
        courier: 'Bluedart',
        pincode: '110001',
        paymentMode: 'COD',
      });

    const res = await request(app)
      .get('/shipments')
      .query({ status: 'BOOKED', page: 1, limit: 10 })
      .set('x-seller-id', 'seller-a');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].sellerId).toBe('seller-a');
    expect(res.body.pagination.total).toBe(1);
  });
});

describe('POST /webhooks/courier', () => {
  async function createShipment() {
    const res = await request(app)
      .post('/shipments')
      .set('x-seller-id', 'seller-a')
      .send({
        orderId: 'WH-1',
        sellerId: 'seller-a',
        courier: 'Ecom',
        pincode: '560001',
        paymentMode: 'PREPAID',
      });
    return res.body.data;
  }

  test('applies status updates and ignores stale / duplicate events', async () => {
    const shipment = await createShipment();

    const newer = await request(app)
      .post('/webhooks/courier')
      .send({
        shipmentId: shipment.id,
        status: 'IN_TRANSIT',
        eventTime: '2026-03-16T12:00:00.000Z',
      });

    expect(newer.status).toBe(200);
    expect(newer.body.data.applied).toBe(true);
    expect(newer.body.data.shipment.status).toBe('IN_TRANSIT');

    const stale = await request(app)
      .post('/webhooks/courier')
      .send({
        shipmentId: shipment.id,
        status: 'BOOKED',
        eventTime: '2026-03-16T11:00:00.000Z',
      });

    expect(stale.status).toBe(200);
    expect(stale.body.data.applied).toBe(false);
    expect(stale.body.data.reason).toBe('stale_event');
    expect(stale.body.data.shipment.status).toBe('IN_TRANSIT');

    const duplicate = await request(app)
      .post('/webhooks/courier')
      .send({
        shipmentId: shipment.id,
        status: 'IN_TRANSIT',
        eventTime: '2026-03-16T12:00:00.000Z',
      });

    expect(duplicate.status).toBe(200);
    expect(duplicate.body.data.applied).toBe(false);
    expect(duplicate.body.data.shipment.status).toBe('IN_TRANSIT');
  });

  test('advances to DELIVERED when a newer event arrives out of arrival order after a late IN_TRANSIT', async () => {
    const shipment = await createShipment();

    // Delivered event arrives first (out of order relative to courier sequence).
    await request(app)
      .post('/webhooks/courier')
      .send({
        shipmentId: shipment.id,
        status: 'DELIVERED',
        eventTime: '2026-03-16T15:00:00.000Z',
      });

    // Older IN_TRANSIT must not overwrite DELIVERED.
    const lateTransit = await request(app)
      .post('/webhooks/courier')
      .send({
        shipmentId: shipment.id,
        status: 'IN_TRANSIT',
        eventTime: '2026-03-16T14:00:00.000Z',
      });

    expect(lateTransit.body.data.applied).toBe(false);
    expect(lateTransit.body.data.shipment.status).toBe('DELIVERED');
  });
});
