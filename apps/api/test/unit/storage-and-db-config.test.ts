import { resolveDatabaseClientOptions } from '@learnsphere/db';
import { describe, expect, it } from 'vitest';
import { resolveStorageConfig } from '../../src/config';
import { createStorageAdapter } from '../../src/utils/storage';

describe('resolveDatabaseClientOptions', () => {
  it('disables SSL and keeps prepared statements for localhost', () => {
    const opts = resolveDatabaseClientOptions(
      'postgresql://postgres:postgres@localhost:5432/learnsphere',
      {},
    );
    expect(opts).toEqual({ ssl: false, prepare: true, max: 10 });
  });

  it('enables SSL for remote direct PostgreSQL (e.g. Supabase direct)', () => {
    const opts = resolveDatabaseClientOptions(
      'postgresql://postgres:pass@db.abcdef.supabase.co:5432/postgres',
      {},
    );
    expect(opts).toEqual({ ssl: 'require', prepare: true, max: 10 });
  });

  it('enables SSL and disables prepared statements for Supabase transaction pooler (port 6543)', () => {
    const opts = resolveDatabaseClientOptions(
      'postgresql://postgres.abcdef:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres',
      {},
    );
    expect(opts).toEqual({ ssl: 'require', prepare: false, max: 10 });
  });

  it('respects explicit environment overrides', () => {
    const opts = resolveDatabaseClientOptions(
      'postgresql://postgres:postgres@localhost:5432/learnsphere',
      {
        DATABASE_SSL: 'true',
        DATABASE_DISABLE_PREPARED: 'true',
        DATABASE_POOL_MAX: '25',
      },
    );
    expect(opts).toEqual({ ssl: 'require', prepare: false, max: 25 });
  });
});

describe('resolveStorageConfig', () => {
  const fullR2Env = {
    NODE_ENV: 'production',
    R2_ACCOUNT_ID: 'acc123',
    R2_ACCESS_KEY_ID: 'key123',
    R2_SECRET_ACCESS_KEY: 'secret123',
    R2_BUCKET_NAME: 'learnsphere-files',
  };

  it('falls back to local storage when R2 credentials are absent', () => {
    const cfg = resolveStorageConfig({ NODE_ENV: 'development' });
    expect(cfg.driver).toBe('local');
    expect(cfg.r2).toBeNull();
  });

  it('auto-selects r2 in production when all R2 credentials are set', () => {
    const cfg = resolveStorageConfig(fullR2Env);
    expect(cfg.driver).toBe('r2');
    expect(cfg.r2).toEqual({
      accountId: 'acc123',
      accessKeyId: 'key123',
      secretAccessKey: 'secret123',
      bucketName: 'learnsphere-files',
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      presignedUrlTtlSeconds: 300,
    });
  });

  it('defaults to local in test environment even if R2 credentials exist', () => {
    const cfg = resolveStorageConfig({ ...fullR2Env, NODE_ENV: 'test' });
    expect(cfg.driver).toBe('local');
    expect(cfg.r2).toBeNull();
  });

  it('throws when STORAGE_DRIVER=r2 but credentials are incomplete', () => {
    expect(() =>
      resolveStorageConfig({
        STORAGE_DRIVER: 'r2',
        R2_ACCOUNT_ID: 'acc123',
      }),
    ).toThrow(/STORAGE_DRIVER is set to "r2"/);
  });

  it('allows forcing local driver even when R2 credentials are present', () => {
    const cfg = resolveStorageConfig({ ...fullR2Env, STORAGE_DRIVER: 'local' });
    expect(cfg.driver).toBe('local');
    expect(cfg.r2).toBeNull();
  });
});

describe('createStorageAdapter (local)', () => {
  it('blocks path traversal keys and returns null for missing files', async () => {
    const adapter = createStorageAdapter({
      driver: 'local',
      localRootDir: process.cwd(),
      r2: null,
    });

    await expect(
      adapter.getDownloadTarget({ key: '../../etc/passwd', filename: 'passwd' }),
    ).rejects.toThrow(/Invalid storage key/);

    const missing = await adapter.getDownloadTarget({
      key: 'non-existent-tenant/missing-file.pdf',
      filename: 'missing-file.pdf',
    });
    expect(missing).toBeNull();
  });
});
