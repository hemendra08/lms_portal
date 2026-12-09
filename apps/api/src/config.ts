import { resolve } from 'node:path';

const DEV_FALLBACK_SECRET = 'development_secret_key_at_least_32_characters_long_123456';

/**
 * Resolves the Better Auth & cookie signing secret.
 * In production, refuses to start if BETTER_AUTH_SECRET is missing or shorter than 32 chars.
 */
export function resolveAuthSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.BETTER_AUTH_SECRET;
  if (env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32) {
      throw new Error(
        'BETTER_AUTH_SECRET must be set and at least 32 characters long in production.',
      );
    }
    return secret;
  }
  return secret || DEV_FALLBACK_SECRET;
}

export function resolveRateLimitConfig(env: NodeJS.ProcessEnv = process.env) {
  const authMax = Number.parseInt(env.RATE_LIMIT_AUTH_MAX || '10', 10);
  const authWindowMs = Number.parseInt(env.RATE_LIMIT_AUTH_WINDOW_MS || '60000', 10);
  return {
    authMax: Number.isFinite(authMax) && authMax > 0 ? authMax : 10,
    authWindowMs: Number.isFinite(authWindowMs) && authWindowMs > 0 ? authWindowMs : 60_000,
  };
}

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint: string;
  presignedUrlTtlSeconds: number;
}

export interface StorageConfig {
  driver: 'local' | 'r2';
  localRootDir: string;
  r2: R2StorageConfig | null;
}

/**
 * Resolves file storage configuration from environment variables.
 * - If STORAGE_DRIVER='r2', requires all R2_* variables to be present.
 * - If STORAGE_DRIVER='local', always uses local disk storage.
 * - If STORAGE_DRIVER is unset: uses 'r2' when all R2_* credentials are set (except in NODE_ENV=test),
 *   otherwise falls back to 'local' disk storage.
 */
export function resolveStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const localRootDir = resolve(env.UPLOAD_ROOT_DIR || 'uploads');
  const explicitDriver = env.STORAGE_DRIVER?.trim().toLowerCase();

  const accountId = env.R2_ACCOUNT_ID?.trim() || '';
  const accessKeyId = env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY?.trim() || '';
  const bucketName = env.R2_BUCKET_NAME?.trim() || '';
  const hasAllR2Creds = Boolean(accountId && accessKeyId && secretAccessKey && bucketName);

  const parsedTtl = Number.parseInt(env.R2_PRESIGNED_URL_TTL_SECONDS || '300', 10);
  const presignedUrlTtlSeconds = Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : 300;

  let driver: 'local' | 'r2';
  if (explicitDriver === 'r2') {
    if (!hasAllR2Creds) {
      throw new Error(
        'STORAGE_DRIVER is set to "r2", but R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME must all be configured.',
      );
    }
    driver = 'r2';
  } else if (explicitDriver === 'local') {
    driver = 'local';
  } else if (env.NODE_ENV === 'test') {
    driver = 'local';
  } else {
    driver = hasAllR2Creds ? 'r2' : 'local';
  }

  const r2: R2StorageConfig | null =
    driver === 'r2'
      ? {
          accountId,
          accessKeyId,
          secretAccessKey,
          bucketName,
          endpoint: env.R2_ENDPOINT?.trim() || `https://${accountId}.r2.cloudflarestorage.com`,
          presignedUrlTtlSeconds,
        }
      : null;

  return { driver, localRootDir, r2 };
}

export const authSecret = resolveAuthSecret();
export const rateLimitConfig = resolveRateLimitConfig();
export const storageConfig = resolveStorageConfig();
