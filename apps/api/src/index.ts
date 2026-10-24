import * as dotenv from 'dotenv';
import { buildApp } from './app';

dotenv.config();

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0';

async function start() {
  const app = await buildApp();

  try {
    await app.listen({ port, host });
    console.log(`🚀 LearnSphere API server listening on http://${host}:${port}`);
    console.log(`🩺 Health check accessible at http://${host}:${port}/health`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

start();
