import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

const DEFAULT_LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/learnsphere';

export interface DatabaseClientOptions {
  ssl: 'require' | false;
  prepare: boolean;
  max: number;
}

/**
 * Resolves postgres.js options from DATABASE_URL and environment overrides.
 * - Localhost connections disable SSL and keep prepared statements enabled.
 * - Remote connections (e.g., Supabase) enable SSL automatically unless DATABASE_SSL=false.
 * - Transaction poolers (port 6543 / pooler.supabase.com / DATABASE_DISABLE_PREPARED=true)
 *   disable prepared statements as required by Supavisor/PgBouncer.
 */
export function resolveDatabaseClientOptions(
  urlString: string,
  env: NodeJS.ProcessEnv = process.env,
): DatabaseClientOptions {
  let hostname = 'localhost';
  let port = '';
  try {
    const parsed = new URL(urlString);
    hostname = parsed.hostname.toLowerCase();
    port = parsed.port;
  } catch {
    // Fall back to safe defaults if URL parsing fails
  }

  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

  let ssl: 'require' | false = isLocalHost ? false : 'require';
  if (env.DATABASE_SSL === 'true') {
    ssl = 'require';
  } else if (env.DATABASE_SSL === 'false') {
    ssl = false;
  }

  const isTransactionPooler =
    port === '6543' || hostname.includes('pooler.supabase.com');
  const prepare =
    env.DATABASE_DISABLE_PREPARED === 'true'
      ? false
      : env.DATABASE_DISABLE_PREPARED === 'false'
        ? true
        : !isTransactionPooler;

  const parsedMax = Number.parseInt(env.DATABASE_POOL_MAX || '10', 10);
  const max = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 10;

  return { ssl, prepare, max };
}

const connectionString = process.env.DATABASE_URL || DEFAULT_LOCAL_DATABASE_URL;
const clientOptions = resolveDatabaseClientOptions(connectionString);

/**
 * Shared Postgres Connection Client
 */
export const queryClient = postgres(connectionString, {
  max: clientOptions.max,
  idle_timeout: 20,
  connect_timeout: 10,
  ssl: clientOptions.ssl,
  prepare: clientOptions.prepare,
});

/**
 * Shared Drizzle Database Client with Schema
 */
export const db = drizzle(queryClient, { schema });

/**
 * Database Connectivity Health Check
 */
export async function checkDatabaseConnection(): Promise<{
  connected: boolean;
  latencyMs: number | null;
  error?: string;
}> {
  const start = performance.now();
  try {
    await queryClient`SELECT 1`;
    const latencyMs = Math.round((performance.now() - start) * 100) / 100;
    return { connected: true, latencyMs };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { connected: false, latencyMs: null, error: errorMsg };
  }
}
