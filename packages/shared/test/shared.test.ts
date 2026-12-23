import { describe, expect, it } from 'vitest';
import {
  CreateAssignmentSchema,
  CreateCourseSchema,
  CreateOrganizationSchema,
  CreateResourceSchema,
  HealthResponseSchema,
  PaginationQuerySchema,
  isSafeHttpOrAppPathUrl,
  isSafeHttpUrl,
  sanitizeHref,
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

  it('blocks unsafe URL protocols and allows valid HTTP(S) or single-slash relative URLs', () => {
    expect(isSafeHttpUrl('https://cdn.example.com/image.png')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('/uploads/doc.pdf')).toBe(false);

    expect(isSafeHttpOrAppPathUrl('/uploads/doc.pdf')).toBe(true);
    expect(isSafeHttpOrAppPathUrl('//evil.com/phish')).toBe(false);

    expect(sanitizeHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeHref('https://example.com/path')).toBe('https://example.com/path');
    expect(sanitizeHref('/t/acme/courses')).toBe('/t/acme/courses');

    expect(
      CreateCourseSchema.safeParse({
        title: 'Course',
        slug: 'course-1',
        thumbnailUrl: 'javascript:alert(1)',
      }).success,
    ).toBe(false);

    expect(
      CreateResourceSchema.safeParse({
        title: 'Notes',
        resourceType: 'URL_LINK',
        url: '/api/v1/t/acme/resources/file.pdf',
      }).success,
    ).toBe(true);
  });

  it('enforces valid assignment grading thresholds and submission channels', () => {
    expect(
      CreateAssignmentSchema.safeParse({
        title: 'Essay',
        instructions: 'Write essay',
        maxPoints: 100,
        passingPoints: 110,
        allowFileUploads: false,
        allowTextSubmissions: true,
      }).success,
    ).toBe(false);

    expect(
      CreateAssignmentSchema.safeParse({
        title: 'Disabled',
        instructions: 'No channel',
        maxPoints: 100,
        passingPoints: 70,
        allowFileUploads: false,
        allowTextSubmissions: false,
      }).success,
    ).toBe(false);
  });
});
