import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as dotenv from 'dotenv';

/**
 * Loads the single root/package .env file from cwd up to the monorepo root.
 * Existing process.env variables (e.g. from hosting providers) are never overwritten.
 */
export function loadEnv(): void {
  let current = resolve(process.cwd());
  for (let i = 0; i < 4; i++) {
    const envPath = join(current, '.env');
    if (existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
      return;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
}

loadEnv();
