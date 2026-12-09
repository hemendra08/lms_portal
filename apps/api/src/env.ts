import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as dotenv from 'dotenv';

/**
 * Loads environment variables in Next.js-style precedence order from the
 * current working directory up to the monorepo root:
 *   1. .env.<NODE_ENV>.local
 *   2. .env.local (skipped when NODE_ENV === 'test')
 *   3. .env.<NODE_ENV>
 *   4. .env
 *
 * Existing process.env variables (e.g. from hosting providers) are never overwritten.
 */
export function loadEnv(): void {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const candidateFiles = [
    `.env.${nodeEnv}.local`,
    ...(nodeEnv !== 'test' ? ['.env.local'] : []),
    `.env.${nodeEnv}`,
    '.env',
  ];

  const searchDirs: string[] = [];
  let current = resolve(process.cwd());
  for (let i = 0; i < 4; i++) {
    searchDirs.push(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  for (const dir of searchDirs) {
    for (const file of candidateFiles) {
      const fullPath = join(dir, file);
      if (existsSync(fullPath)) {
        dotenv.config({ path: fullPath, override: false });
      }
    }
  }
}

loadEnv();
