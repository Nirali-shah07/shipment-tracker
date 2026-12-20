const { createApp } = require('./app');
const config = require('./config');
const { pool } = require('./db/pool');

async function start() {
  // Fail fast if the database is unreachable.
  await pool.query('SELECT 1');

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`Shipment Tracker API listening on port ${config.port} [${config.env}]`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received — shutting down`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

function formatStartupError(err) {
  if (err && Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((inner) => inner.message || inner.code).join('; ');
  }
  return err.message || err.code || String(err);
}

start().catch((err) => {
  console.error('Failed to start server:', formatStartupError(err));
  if (err && err.code === 'ECONNREFUSED') {
    console.error(
      'Database is unreachable. Start Docker Desktop, then run: docker compose up -d'
    );
  }
  process.exit(1);
});
