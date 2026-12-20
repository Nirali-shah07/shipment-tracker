const { AppError } = require('../utils/errors');
const config = require('../config');

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND'));
}

function errorHandler(err, req, res, _next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const isOperational = err.isOperational === true;

  if (!isOperational || statusCode >= 500) {
    console.error('[error]', {
      method: req.method,
      path: req.originalUrl,
      message: err.message,
      stack: err.stack,
    });
  }

  const payload = {
    success: false,
    error: {
      code,
      message: isOperational ? err.message : 'Internal server error',
    },
  };

  if (err.details) {
    payload.error.details = err.details;
  }

  if (config.env === 'development' && !isOperational) {
    payload.error.stack = err.stack;
  }

  res.status(statusCode).json(payload);
}

module.exports = { notFoundHandler, errorHandler };
