const express = require('express');
const { pool } = require('../db/pool');

const router = express.Router();

router.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.status(200).json({
      success: true,
      data: { status: 'ok', database: 'up' },
    });
  } catch {
    return res.status(503).json({
      success: false,
      error: { code: 'SERVICE_UNAVAILABLE', message: 'Database unavailable' },
    });
  }
});

module.exports = router;
