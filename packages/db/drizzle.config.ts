import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

let dir = resolve(process.cwd());
for (let i = 0; i < 4; i++) {
  const envPath = join(dir, '.env');
  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
    break;
  }
  const parent = dirname(dir);
  if (parent === dir) break;
  dir = parent;
}

export default defineConfig({
  schema: './src/schema/index.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/learnsphere',
  },
  verbose: true,
  strict: true,
});
