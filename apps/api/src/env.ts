import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as dotenv from 'dotenv';

/**
 * Loads .env files from cwd up to the monorepo root without overwriting
 * existing process.env or closer package-level .env values.
 */
export function loadEnv(): void {
  let current = resolve(process.cwd());
  for (let i = 0; i < 4; i++) {
    const envPath = join(current, '.env');
    if (existsSync(envPath)) {
      dotenv.config({ path: envPath, override: false });
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
}

loadEnv();
