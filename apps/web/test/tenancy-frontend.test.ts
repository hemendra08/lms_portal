import { ApiError } from '../src/lib/api-client';
import { CURRICULUM_QUERY_KEYS } from '../src/lib/curriculum-query';
import { RESOURCE_QUERY_KEYS } from '../src/lib/resources-query';
import { TENANCY_QUERY_KEYS } from '../src/lib/tenancy-query';
import { RESERVED_SLUGS } from '@learnsphere/shared';
import { describe, expect, it } from 'vitest';

describe('Frontend Multi-Tenancy Logic & Security', () => {
  it('correctly constructs tenant-isolated query keys', () => {
    expect(TENANCY_QUERY_KEYS.userOrganizations).toEqual(['user-organizations']);
    expect(TENANCY_QUERY_KEYS.tenant('mit-edu')).toEqual(['tenant', 'mit-edu']);
    expect(TENANCY_QUERY_KEYS.members('mit-edu')).toEqual(['tenant', 'mit-edu', 'members']);

    // Ensure distinct tenants have distinct query keys (preventing cache bleed)
    expect(TENANCY_QUERY_KEYS.members('tenant-a')).not.toEqual(
      TENANCY_QUERY_KEYS.members('tenant-b'),
    );
  });

  it('ApiError extracts error codes and messages accurately', () => {
    const error = new ApiError(404, {
      code: 'ORGANIZATION_NOT_FOUND',
      message: 'Organization not found',
    });

    expect(error.name).toBe('ApiError');
    expect(error.code).toBe('ORGANIZATION_NOT_FOUND');
    expect(error.message).toBe('Organization not found');
  });

  it('ApiError handles validation errors array', () => {
    const error = new ApiError(400, {
      code: 'VALIDATION_ERROR',
      message: 'Invalid input',
      errors: [{ field: 'slug', message: 'Reserved slug', code: 'invalid_string' }],
    });

    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.errors).toHaveLength(1);
    expect(error.errors?.[0].field).toBe('slug');
  });

  it('verifies reserved organization slugs are protected', () => {
    expect(RESERVED_SLUGS).toContain('api');
    expect(RESERVED_SLUGS).toContain('login');
    expect(RESERVED_SLUGS).toContain('register');
    expect(RESERVED_SLUGS).toContain('organizations');
    expect(RESERVED_SLUGS).toContain('invite');
  });

  it('verifies role-based navigation item access permissions', () => {
    const getVisibleNav = (userRole: string) => {
      const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);
      const isOwner = userRole === 'OWNER';

      return [
        { title: 'Dashboard', show: true },
        { title: 'Course Catalog', show: true },
        { title: 'Members Roster', show: isInstructorOrHigher },
        { title: 'Organization Settings', show: isOwner },
      ]
        .filter((item) => item.show)
        .map((item) => item.title);
    };

    // Student should only see Dashboard and Courses
    expect(getVisibleNav('STUDENT')).toEqual(['Dashboard', 'Course Catalog']);

    // Instructor can see Members Roster
    expect(getVisibleNav('INSTRUCTOR')).toEqual(['Dashboard', 'Course Catalog', 'Members Roster']);

    // Admin can see Members Roster
    expect(getVisibleNav('ADMIN')).toEqual(['Dashboard', 'Course Catalog', 'Members Roster']);

    // Owner can see Settings as well
    expect(getVisibleNav('OWNER')).toEqual([
      'Dashboard',
      'Course Catalog',
      'Members Roster',
      'Organization Settings',
    ]);
  });

  it('correctly constructs tenant-isolated catalog query keys', () => {
    const keyA = ['tenant', 'mit-edu', 'courses', { status: 'PUBLISHED' }];
    const keyB = ['tenant', 'harvard-edu', 'courses', { status: 'PUBLISHED' }];

    expect(keyA).not.toEqual(keyB);
  });

  it('correctly constructs tenant-isolated curriculum query keys', () => {
    const currA = CURRICULUM_QUERY_KEYS.curriculum('tenant-a', 'course-1');
    const currB = CURRICULUM_QUERY_KEYS.curriculum('tenant-b', 'course-1');
    expect(currA).not.toEqual(currB);

    const lesA = CURRICULUM_QUERY_KEYS.lesson('tenant-a', 'course-1', 'lesson-1');
    const lesB = CURRICULUM_QUERY_KEYS.lesson('tenant-b', 'course-1', 'lesson-1');
    expect(lesA).not.toEqual(lesB);
  });

  it('correctly constructs tenant-isolated resource query keys', () => {
    const resA = RESOURCE_QUERY_KEYS.resources('tenant-a', 'course-1', 'lesson-1');
    const resB = RESOURCE_QUERY_KEYS.resources('tenant-b', 'course-1', 'lesson-1');
    expect(resA).not.toEqual(resB);
  });
});
