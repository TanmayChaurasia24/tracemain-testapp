import express from 'express';
import { createOrdersRouter } from './routes/orders.js';

/**
 * Create and configure the Express application.
 * @returns {import('express').Express} Configured Express app instance.
 */
export function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/orders', createOrdersRouter());

  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }
    return next(err);
  });

  return app;
}
