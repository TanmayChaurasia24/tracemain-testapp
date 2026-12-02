import express from 'express';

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

  return app;
}
