import './env.js';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from './app.js';

const appPromise = buildApp().then(async (app) => {
  await app.ready();
  return app;
});

/**
 * Vercel Serverless / Zero-Config Fastify handler.
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await appPromise;
  app.server.emit('request', req, res);
}

/**
 * Standalone server startup for local dev and non-serverless hosts.
 */
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 4000;
  const host = process.env.HOST || '0.0.0.0';

  appPromise
    .then(async (app) => {
      await app.listen({ port, host });
      console.log(`🚀 LearnSphere API server listening on http://${host}:${port}`);
      console.log(`🩺 Health check accessible at http://${host}:${port}/health`);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
