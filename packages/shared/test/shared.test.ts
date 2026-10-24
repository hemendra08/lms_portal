import { describe, expect, it } from 'vitest';
import {
  CreateOrganizationSchema,
  HealthResponseSchema,
  PaginationQuerySchema,
} from '../src/index';

describe('Shared Contracts & Validation', () => {
  it('validates a correct HealthResponse payload', () => {
    const payload = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: 12.34,
      environment: 'development',
      database: {
        status: 'connected',
        latencyMs: 1.5,
      },
      version: '0.1.0',
    };

    const parsed = HealthResponseSchema.safeParse(payload);
    expect(parsed.success).toBe(true);
  });

  it('rejects invalid HealthResponse status', () => {
    const payload = {
      status: 'unhealthy_custom_status',
      timestamp: new Date().toISOString(),
      uptime: 0,
      environment: 'test',
      database: {
        status: 'disconnected',
        latencyMs: null,
      },
      version: '0.1.0',
    };

    const parsed = HealthResponseSchema.safeParse(payload);
    expect(parsed.success).toBe(false);
  });

  it('applies default pagination values', () => {
    const parsed = PaginationQuerySchema.parse({});
    expect(parsed.page).toBe(1);
    expect(parsed.pageSize).toBe(20);
    expect(parsed.sortOrder).toBe('desc');
  });

  it('validates organization slug and rejects reserved words', () => {
    const valid = CreateOrganizationSchema.safeParse({
      name: 'Apex Institute',
      slug: 'apex-institute',
    });
    expect(valid.success).toBe(true);

    const reserved = CreateOrganizationSchema.safeParse({
      name: 'Admin Portal',
      slug: 'admin',
    });
    expect(reserved.success).toBe(false);

    const invalidChars = CreateOrganizationSchema.safeParse({
      name: 'Test Org',
      slug: 'test_org!',
    });
    expect(invalidChars.success).toBe(false);
  });
});
