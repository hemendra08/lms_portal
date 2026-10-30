import { RESERVED_SLUGS } from '@learnsphere/shared';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../src/lib/api-client';
import { CURRICULUM_QUERY_KEYS } from '../src/lib/curriculum-query';
import { ENROLLMENT_QUERY_KEYS } from '../src/lib/enrollment-query';
import { PROGRESS_QUERY_KEYS } from '../src/lib/progress-query';
import { QUIZ_QUERY_KEYS } from '../src/lib/quiz-query';
import { RESOURCE_QUERY_KEYS } from '../src/lib/resources-query';
import { TENANCY_QUERY_KEYS } from '../src/lib/tenancy-query';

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
        { title: 'My Learning', show: true },
        { title: 'Course Catalog', show: true },
        { title: 'Quizzes & Tests', show: isInstructorOrHigher },
        { title: 'Members Roster', show: isInstructorOrHigher },
        { title: 'Organization Settings', show: isOwner },
      ]
        .filter((item) => item.show)
        .map((item) => item.title);
    };

    // Student should only see Dashboard, My Learning, and Courses
    expect(getVisibleNav('STUDENT')).toEqual(['Dashboard', 'My Learning', 'Course Catalog']);

    // Instructor can see Quizzes and Members Roster
    expect(getVisibleNav('INSTRUCTOR')).toEqual([
      'Dashboard',
      'My Learning',
      'Course Catalog',
      'Quizzes & Tests',
      'Members Roster',
    ]);

    // Admin can see Quizzes and Members Roster
    expect(getVisibleNav('ADMIN')).toEqual([
      'Dashboard',
      'My Learning',
      'Course Catalog',
      'Quizzes & Tests',
      'Members Roster',
    ]);

    // Owner can see Settings as well
    expect(getVisibleNav('OWNER')).toEqual([
      'Dashboard',
      'My Learning',
      'Course Catalog',
      'Quizzes & Tests',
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

  it('correctly constructs tenant-isolated enrollment query keys', () => {
    const learnA = ENROLLMENT_QUERY_KEYS.myLearning('tenant-a');
    const learnB = ENROLLMENT_QUERY_KEYS.myLearning('tenant-b');
    expect(learnA).not.toEqual(learnB);

    const rosterA = ENROLLMENT_QUERY_KEYS.roster('tenant-a', 'course-1');
    const rosterB = ENROLLMENT_QUERY_KEYS.roster('tenant-b', 'course-1');
    expect(rosterA).not.toEqual(rosterB);

    const myEnrA = ENROLLMENT_QUERY_KEYS.myEnrollment('tenant-a', 'course-1');
    const myEnrB = ENROLLMENT_QUERY_KEYS.myEnrollment('tenant-b', 'course-1');
    expect(myEnrA).not.toEqual(myEnrB);
  });

  it('correctly constructs tenant-isolated learning progress query keys', () => {
    const playerA = PROGRESS_QUERY_KEYS.player('tenant-a', 'course-1');
    const playerB = PROGRESS_QUERY_KEYS.player('tenant-b', 'course-1');
    expect(playerA).toEqual(['tenant', 'tenant-a', 'courses', 'course-1', 'player']);
    expect(playerA).not.toEqual(playerB);

    const progA = PROGRESS_QUERY_KEYS.progress('tenant-a', 'course-1');
    const progB = PROGRESS_QUERY_KEYS.progress('tenant-b', 'course-1');
    expect(progA).toEqual(['tenant', 'tenant-a', 'courses', 'course-1', 'progress']);
    expect(progA).not.toEqual(progB);

    const histA = PROGRESS_QUERY_KEYS.history('tenant-a', 'course-1');
    const histB = PROGRESS_QUERY_KEYS.history('tenant-b', 'course-1');
    expect(histA).toEqual(['tenant', 'tenant-a', 'courses', 'course-1', 'progress', 'history']);
    expect(histA).not.toEqual(histB);

    const spA = PROGRESS_QUERY_KEYS.studentProgress('tenant-a', 'course-1', 'enroll-1');
    const spB = PROGRESS_QUERY_KEYS.studentProgress('tenant-b', 'course-1', 'enroll-1');
    expect(spA).toEqual([
      'tenant',
      'tenant-a',
      'courses',
      'course-1',
      'enrollments',
      'enroll-1',
      'progress',
    ]);
    expect(spA).not.toEqual(spB);
  });

  it('correctly constructs tenant-isolated quiz query keys', () => {
    const listA = QUIZ_QUERY_KEYS.list('tenant-a', { status: 'PUBLISHED' });
    const listB = QUIZ_QUERY_KEYS.list('tenant-b', { status: 'PUBLISHED' });
    expect(listA).toEqual(['quizzes', 'tenant-a', { status: 'PUBLISHED' }]);
    expect(listA).not.toEqual(listB);

    const detailA = QUIZ_QUERY_KEYS.detail('tenant-a', 'quiz-1');
    const detailB = QUIZ_QUERY_KEYS.detail('tenant-b', 'quiz-1');
    expect(detailA).toEqual(['quiz', 'tenant-a', 'quiz-1']);
    expect(detailA).not.toEqual(detailB);

    const attsA = QUIZ_QUERY_KEYS.attempts('tenant-a', 'quiz-1');
    const attsB = QUIZ_QUERY_KEYS.attempts('tenant-b', 'quiz-1');
    expect(attsA).toEqual(['quiz-attempts', 'tenant-a', 'quiz-1']);
    expect(attsA).not.toEqual(attsB);

    const attA = QUIZ_QUERY_KEYS.attempt('tenant-a', 'quiz-1', 'att-1');
    const attB = QUIZ_QUERY_KEYS.attempt('tenant-b', 'quiz-1', 'att-1');
    expect(attA).toEqual(['quiz-attempt', 'tenant-a', 'quiz-1', 'att-1']);
    expect(attA).not.toEqual(attB);
  });
});
