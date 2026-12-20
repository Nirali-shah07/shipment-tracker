process.env.NODE_ENV = 'test';
process.env.PORT = process.env.PORT || '0';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:55432/shipment_tracker_test';
