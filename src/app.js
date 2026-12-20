const express = require('express');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const shipmentRoutes = require('./routes/shipmentRoutes');
const webhookRoutes = require('./routes/webhookRoutes');
const healthRoutes = require('./routes/healthRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(
    morgan(config.env === 'test' ? 'tiny' : 'dev', {
      skip: () => config.env === 'test',
    })
  );

  app.use(healthRoutes);
  app.use('/shipments', shipmentRoutes);
  app.use('/webhooks', webhookRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
