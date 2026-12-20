const { pool } = require('./pool');

const MIGRATION_SQL = `
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS shipments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id        VARCHAR(128) NOT NULL,
  seller_id       VARCHAR(128) NOT NULL,
  courier         VARCHAR(128) NOT NULL,
  pincode         VARCHAR(16)  NOT NULL,
  payment_mode    VARCHAR(16)  NOT NULL CHECK (payment_mode IN ('COD', 'PREPAID')),
  status          VARCHAR(32)  NOT NULL DEFAULT 'BOOKED'
                    CHECK (status IN ('BOOKED', 'IN_TRANSIT', 'DELIVERED', 'RTO')),
  last_event_time TIMESTAMPTZ,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shipments_seller_id ON shipments (seller_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON shipments (status);
CREATE INDEX IF NOT EXISTS idx_shipments_seller_status ON shipments (seller_id, status);
CREATE INDEX IF NOT EXISTS idx_shipments_created_at ON shipments (created_at DESC);

-- Idempotency keys scoped per seller so keys from different sellers never collide.
CREATE TABLE IF NOT EXISTS idempotency_keys (
  idempotency_key VARCHAR(255) NOT NULL,
  seller_id       VARCHAR(128) NOT NULL,
  shipment_id     UUID         NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (idempotency_key, seller_id)
);

-- Audit trail of courier webhook events (useful for debugging duplicates / out-of-order).
CREATE TABLE IF NOT EXISTS shipment_events (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id  UUID         NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  status       VARCHAR(32)  NOT NULL
                 CHECK (status IN ('BOOKED', 'IN_TRANSIT', 'DELIVERED', 'RTO')),
  event_time   TIMESTAMPTZ  NOT NULL,
  received_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  applied      BOOLEAN      NOT NULL DEFAULT FALSE,
  UNIQUE (shipment_id, status, event_time)
);

CREATE INDEX IF NOT EXISTS idx_shipment_events_shipment_id ON shipment_events (shipment_id);
`;

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(MIGRATION_SQL);
    console.log('Migration completed successfully.');
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  migrate().catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  });
}

module.exports = { migrate, MIGRATION_SQL };
