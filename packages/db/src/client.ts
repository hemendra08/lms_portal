import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

const connectionString =
  process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/learnsphere';

/**
 * Shared Postgres Connection Client
 */
export const queryClient = postgres(connectionString, {
  max: 10,
  idle_timeout: 20,
  connect_timeout: 10,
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
