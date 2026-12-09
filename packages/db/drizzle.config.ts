import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import * as dotenv from 'dotenv';
import { defineConfig } from 'drizzle-kit';

const nodeEnv = process.env.NODE_ENV || 'development';
const envFiles = [`.env.${nodeEnv}.local`, '.env.local', `.env.${nodeEnv}`, '.env'];
let dir = resolve(process.cwd());
for (let i = 0; i < 4; i++) {
  for (const file of envFiles) {
    const fullPath = join(dir, file);
    if (existsSync(fullPath)) {
      dotenv.config({ path: fullPath, override: false });
    }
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
