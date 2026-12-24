import { randomUUID } from 'node:crypto';
import {
  type Course,
  type CourseEnrollment,
  courseEnrollments,
  courses,
  db,
  enrollmentHistory,
  lessonProgress,
  lessons,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  AssignEnrollmentSchema,
  type CourseCategory,
  type CourseStatus,
  DropEnrollmentSchema,
  EnrollmentFilterQuerySchema,
  EnrollmentHistoryEntrySchema,
  type EnrollmentProgressSummary,
  EnrollmentResponseSchema,
  EnrollmentRosterResponseSchema,
  SelfEnrollSchema,
  UpdateEnrollmentStatusSchema,
} from '@learnsphere/shared';
import { and, count, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { notifyCourseEnrollment } from '../../notifications/services/notification-service.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canAssignEnrollment,
  canDropEnrollment,
  canManageEnrollment,
  canSelfEnroll,
  canViewRoster,
} from '../policies/enrollment-policy.js';

export const enrollmentRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find course by ID or slug in active tenant
   */
  async function findTenantCourse(
    tenantId: string,
    courseIdOrSlug: string,
  ): Promise<Course | null> {
    const [course] = await db
      .select()
      .from(courses)
      .where(
        and(
          eq(courses.tenantId, tenantId),
          or(eq(courses.id, courseIdOrSlug), eq(courses.slug, courseIdOrSlug)),
        ),
      )
      .limit(1);
    return course ?? null;
  }

  /**
   * Helper: Count active enrollments for a course
   */
  async function getActiveEnrollmentCount(
    tenantId: string,
    courseId: string,
    executor: Pick<typeof db, 'select'> = db,
  ): Promise<number> {
    const [res] = await executor
      .select({ activeCount: count() })
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.tenantId, tenantId),
          eq(courseEnrollments.courseId, courseId),
          eq(courseEnrollments.status, 'ACTIVE'),
        ),
      );
    return Number(res?.activeCount ?? 0);
  }

  /**
   * Helper: Format enrollment with learner and course details
   */
  function formatEnrollmentDTO(row: {
    enrollment: CourseEnrollment;
    learnerMembershipId?: string;
    learnerUserId?: string;
    learnerRole?: string;
    learnerName?: string;
    learnerEmail?: string;
    course?: Course;
    instructorName?: string;
    instructorEmail?: string;
    progress?: EnrollmentProgressSummary | undefined;
  }) {
    const { enrollment } = row;
    return {
      id: enrollment.id,
      tenantId: enrollment.tenantId,
      courseId: enrollment.courseId,
      learnerMembershipId: enrollment.learnerMembershipId,
      status: enrollment.status as 'ACTIVE' | 'COMPLETED' | 'DROPPED',
      enrollmentType: enrollment.enrollmentType as 'SELF' | 'ASSIGNED',
      assignedByMembershipId: enrollment.assignedByMembershipId,
      enrolledAt: enrollment.enrolledAt.toISOString(),
      completedAt: enrollment.completedAt?.toISOString() ?? null,
      droppedAt: enrollment.droppedAt?.toISOString() ?? null,
      droppedReason: enrollment.droppedReason,
      lastAccessedLessonId: enrollment.lastAccessedLessonId ?? null,
      lastAccessedAt: enrollment.lastAccessedAt?.toISOString() ?? null,
      progress: row.progress,
      createdAt: enrollment.createdAt.toISOString(),
      updatedAt: enrollment.updatedAt.toISOString(),
      learner: row.learnerMembershipId
        ? {
            membershipId: row.learnerMembershipId,
            userId: row.learnerUserId || '',
            role: row.learnerRole || '',
            name: row.learnerName || '',
            email: row.learnerEmail || '',
          }
        : undefined,
      course: row.course
        ? {
            id: row.course.id,
            tenantId: row.course.tenantId,
            title: row.course.title,
            slug: row.course.slug,
            description: row.course.description,
            thumbnailUrl: row.course.thumbnailUrl,
            category: row.course.category as CourseCategory,
            status: row.course.status as CourseStatus,
            capacity: row.course.capacity,
            prerequisiteCourseId: row.course.prerequisiteCourseId,
            instructorMembershipId: row.course.instructorMembershipId,
            instructorName: row.instructorName,
            instructorEmail: row.instructorEmail,
            createdAt: row.course.createdAt.toISOString(),
            updatedAt: row.course.updatedAt.toISOString(),
          }
        : undefined,
    };
  }

  /**
   * Helper: Efficient batch computation of progress for multiple enrollments
   */
  async function computeEnrollmentProgressMap(
    tenantId: string,
    enrollments: Array<{ id: string; courseId: string }>,
  ): Promise<Map<string, EnrollmentProgressSummary>> {
    const resultMap = new Map<string, EnrollmentProgressSummary>();
    if (enrollments.length === 0) return resultMap;

    const enrollmentIds = enrollments.map((e) => e.id);
    const courseIds = Array.from(new Set(enrollments.map((e) => e.courseId)));

    const courseLessons = await db
      .select({ courseId: lessons.courseId })
      .from(lessons)
      .where(
        and(
          eq(lessons.tenantId, tenantId),
          inArray(lessons.courseId, courseIds),
          eq(lessons.status, 'PUBLISHED'),
        ),
      );

    const totalPerCourse = new Map<string, number>();
    for (const cl of courseLessons) {
      totalPerCourse.set(cl.courseId, (totalPerCourse.get(cl.courseId) || 0) + 1);
    }

    const completedProgress = await db
      .select({ enrollmentId: lessonProgress.enrollmentId })
      .from(lessonProgress)
      .innerJoin(
        lessons,
        and(
          eq(lessonProgress.lessonId, lessons.id),
          eq(lessonProgress.tenantId, lessons.tenantId),
          eq(lessons.status, 'PUBLISHED'),
        ),
      )
      .where(
        and(
          eq(lessonProgress.tenantId, tenantId),
          inArray(lessonProgress.enrollmentId, enrollmentIds),
          eq(lessonProgress.completed, true),
        ),
      );

    const completedPerEnrollment = new Map<string, number>();
    for (const cp of completedProgress) {
      completedPerEnrollment.set(
        cp.enrollmentId,
        (completedPerEnrollment.get(cp.enrollmentId) || 0) + 1,
      );
    }

    for (const e of enrollments) {
      const totalLessons = totalPerCourse.get(e.courseId) || 0;
      const completedLessons = completedPerEnrollment.get(e.id) || 0;
      const remainingLessons = Math.max(0, totalLessons - completedLessons);
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const isCompleted = completedLessons >= totalLessons && totalLessons > 0;

      resultMap.set(e.id, {
        totalLessons,
        completedLessons,
        remainingLessons,
        progressPercentage,
        isCompleted,
      });
    }

    return resultMap;
  }

  /**
   * 1. Self-Enroll in Course
   * POST /t/:tenantSlug/courses/:courseId/enroll
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/enroll',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('selfEnrollment')],
      schema: {
        summary: 'Self-enroll active tenant member into a course',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        body: SelfEnrollSchema,
        response: {
          201: EnrollmentResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
          409: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      // Check existing enrollment
      const [existingEnrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (existingEnrollment) {
        if (existingEnrollment.status === 'ACTIVE') {
          return reply.status(409).send({
            code: 'ALREADY_ENROLLED',
            message: 'You are already actively enrolled in this course.',
          });
        }
        if (existingEnrollment.status === 'COMPLETED') {
          return reply.status(409).send({
            code: 'ALREADY_COMPLETED',
            message: 'You have already completed this course.',
          });
        }
      }

      let hasCompletedPrerequisite = true;
      if (course.prerequisiteCourseId) {
        const [prereqEnrollment] = await db
          .select()
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.courseId, course.prerequisiteCourseId),
              eq(courseEnrollments.learnerMembershipId, membership.id),
              eq(courseEnrollments.status, 'COMPLETED'),
            ),
          )
          .limit(1);

        hasCompletedPrerequisite = !!prereqEnrollment;
      }

      type SelfEnrollTxResult =
        | { kind: 'conflict'; code: string; message: string }
        | { kind: 'not_allowed'; message: string }
        | { kind: 'ok'; enrollment: CourseEnrollment; reactivated: boolean };

      let txResult: SelfEnrollTxResult;
      try {
        txResult = await db.transaction(async (tx) => {
          const [lockedCourse] = await tx
            .select()
            .from(courses)
            .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, course.id)))
            .for('update')
            .limit(1);

          if (!lockedCourse) {
            return {
              kind: 'not_allowed',
              message: 'Course is no longer available.',
            };
          }

          const [currentExisting] = await tx
            .select()
            .from(courseEnrollments)
            .where(
              and(
                eq(courseEnrollments.tenantId, tenant.id),
                eq(courseEnrollments.courseId, lockedCourse.id),
                eq(courseEnrollments.learnerMembershipId, membership.id),
              ),
            )
            .limit(1);

          if (currentExisting?.status === 'ACTIVE') {
            return {
              kind: 'conflict',
              code: 'ALREADY_ENROLLED',
              message: 'You are already actively enrolled in this course.',
            };
          }
          if (currentExisting?.status === 'COMPLETED') {
            return {
              kind: 'conflict',
              code: 'ALREADY_COMPLETED',
              message: 'You have already completed this course.',
            };
          }

          const activeCount = await getActiveEnrollmentCount(tenant.id, lockedCourse.id, tx);
          const check = canSelfEnroll(
            membership,
            lockedCourse,
            activeCount,
            hasCompletedPrerequisite,
          );
          if (!check.allowed) {
            return {
              kind: 'not_allowed',
              message: check.reason || 'Enrollment is not allowed for this course.',
            };
          }

          if (currentExisting && currentExisting.status === 'DROPPED') {
            const [reactivated] = await tx
              .update(courseEnrollments)
              .set({
                status: 'ACTIVE',
                enrolledAt: new Date(),
                droppedAt: null,
                droppedReason: null,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(courseEnrollments.tenantId, tenant.id),
                  eq(courseEnrollments.id, currentExisting.id),
                ),
              )
              .returning();

            await tx.insert(enrollmentHistory).values({
              id: randomUUID(),
              tenantId: tenant.id,
              enrollmentId: reactivated.id,
              fromStatus: 'DROPPED',
              toStatus: 'ACTIVE',
              reason: 'Re-enrolled by student',
              actorMembershipId: membership.id,
            });

            return { kind: 'ok', enrollment: reactivated, reactivated: true };
          }

          const enrollmentId = randomUUID();
          const [newEnrollment] = await tx
            .insert(courseEnrollments)
            .values({
              id: enrollmentId,
              tenantId: tenant.id,
              courseId: lockedCourse.id,
              learnerMembershipId: membership.id,
              status: 'ACTIVE',
              enrollmentType: 'SELF',
            })
            .returning();

          await tx.insert(enrollmentHistory).values({
            id: randomUUID(),
            tenantId: tenant.id,
            enrollmentId: newEnrollment.id,
            fromStatus: null,
            toStatus: 'ACTIVE',
            reason: 'Student self-enrollment',
            actorMembershipId: membership.id,
          });

          return { kind: 'ok', enrollment: newEnrollment, reactivated: false };
        });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === '23505') {
          return reply.status(409).send({
            code: 'ALREADY_ENROLLED',
            message: 'You are already actively enrolled in this course.',
          });
        }
        throw err;
      }

      if (txResult.kind === 'conflict') {
        return reply.status(409).send({
          code: txResult.code,
          message: txResult.message,
        });
      }
      if (txResult.kind === 'not_allowed') {
        return reply.status(400).send({
          code: 'ENROLLMENT_NOT_ALLOWED',
          message: txResult.message,
        });
      }

      const savedEnrollment = txResult.enrollment;

      if (txResult.reactivated) {
        await logAuditEvent({
          tenantId: tenant.id,
          actorUserId: user.id,
          action: 'ENROLLMENT_REACTIVATED',
          entityType: 'ENROLLMENT',
          entityId: savedEnrollment.id,
          metadata: { courseId: course.id, enrollmentType: 'SELF' },
        });

        return reply.status(201).send(
          formatEnrollmentDTO({
            enrollment: savedEnrollment,
            learnerMembershipId: membership.id,
            learnerUserId: user.id,
            learnerRole: membership.role,
            learnerName: user.name,
            learnerEmail: user.email,
          }),
        );
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ENROLLMENT_CREATED',
        entityType: 'ENROLLMENT',
        entityId: savedEnrollment.id,
        metadata: { courseId: course.id, enrollmentType: 'SELF' },
      });

      // Dispatch notification to learner and instructor
      try {
        let instructorUserId: string | null = null;
        if (course.instructorMembershipId) {
          const [instructorMem] = await db
            .select({ userId: tenantMemberships.userId })
            .from(tenantMemberships)
            .where(
              and(
                eq(tenantMemberships.id, course.instructorMembershipId),
                eq(tenantMemberships.organizationId, tenant.id),
              ),
            )
            .limit(1);
          instructorUserId = instructorMem?.userId ?? null;
        }

        await notifyCourseEnrollment({
          learnerUserId: user.id,
          instructorUserId,
          courseTitle: course.title,
          courseId: course.id,
          orgSlug: tenant.slug,
          tenantId: tenant.id,
          logger: request.log,
        });
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to dispatch course enrollment notification');
      }

      return reply.status(201).send(
        formatEnrollmentDTO({
          enrollment: savedEnrollment,
          learnerMembershipId: membership.id,
          learnerUserId: user.id,
          learnerRole: membership.role,
          learnerName: user.name,
          learnerEmail: user.email,
        }),
      );
    },
  );

  /**
   * 2. Assisted Enrollment (Admin/Instructor Assigns Student)
   * POST /t/:tenantSlug/courses/:courseId/assign
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/assign',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Instructor or Admin assigns a student to a course',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        body: AssignEnrollmentSchema,
        response: {
          201: EnrollmentResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
          409: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };
      const { learnerMembershipId, reason } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      if (!canAssignEnrollment(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message:
            'Only Organization Admins or the assigned course Instructor can enroll students.',
        });
      }

      // Verify target membership belongs to this tenant and is active
      const [targetMember] = await db
        .select({
          membership: tenantMemberships,
          user: users,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(tenantMemberships.id, learnerMembershipId),
            eq(tenantMemberships.organizationId, tenant.id),
            eq(tenantMemberships.status, 'ACTIVE'),
          ),
        )
        .limit(1);

      if (!targetMember) {
        return reply.status(400).send({
          code: 'INVALID_LEARNER',
          message: 'Selected user is not an active member of this organization.',
        });
      }

      type AssignTxResult =
        | { kind: 'conflict'; code: string; message: string }
        | { kind: 'full'; message: string }
        | { kind: 'ok'; enrollment: CourseEnrollment; reactivated: boolean };

      let assignResult: AssignTxResult;
      try {
        assignResult = await db.transaction(async (tx) => {
          const [lockedCourse] = await tx
            .select()
            .from(courses)
            .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, course.id)))
            .for('update')
            .limit(1);

          const [currentExisting] = await tx
            .select()
            .from(courseEnrollments)
            .where(
              and(
                eq(courseEnrollments.tenantId, tenant.id),
                eq(courseEnrollments.courseId, course.id),
                eq(courseEnrollments.learnerMembershipId, learnerMembershipId),
              ),
            )
            .limit(1);

          if (currentExisting?.status === 'ACTIVE') {
            return {
              kind: 'conflict',
              code: 'ALREADY_ENROLLED',
              message: 'Student is already actively enrolled in this course.',
            };
          }
          if (currentExisting?.status === 'COMPLETED') {
            return {
              kind: 'conflict',
              code: 'ALREADY_COMPLETED',
              message: 'Student has already completed this course.',
            };
          }

          if (
            lockedCourse &&
            lockedCourse.capacity !== null &&
            lockedCourse.capacity !== undefined
          ) {
            const activeCount = await getActiveEnrollmentCount(tenant.id, course.id, tx);
            if (activeCount >= lockedCourse.capacity) {
              return {
                kind: 'full',
                message: 'Course has reached maximum student capacity.',
              };
            }
          }

          if (currentExisting && currentExisting.status === 'DROPPED') {
            const [reactivated] = await tx
              .update(courseEnrollments)
              .set({
                status: 'ACTIVE',
                enrollmentType: 'ASSIGNED',
                assignedByMembershipId: membership.id,
                enrolledAt: new Date(),
                droppedAt: null,
                droppedReason: null,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(courseEnrollments.tenantId, tenant.id),
                  eq(courseEnrollments.id, currentExisting.id),
                ),
              )
              .returning();

            await tx.insert(enrollmentHistory).values({
              id: randomUUID(),
              tenantId: tenant.id,
              enrollmentId: reactivated.id,
              fromStatus: 'DROPPED',
              toStatus: 'ACTIVE',
              reason: reason || 'Assigned by instructor/admin',
              actorMembershipId: membership.id,
            });

            return { kind: 'ok', enrollment: reactivated, reactivated: true };
          }

          const enrollmentId = randomUUID();
          const [newEnrollment] = await tx
            .insert(courseEnrollments)
            .values({
              id: enrollmentId,
              tenantId: tenant.id,
              courseId: course.id,
              learnerMembershipId,
              status: 'ACTIVE',
              enrollmentType: 'ASSIGNED',
              assignedByMembershipId: membership.id,
            })
            .returning();

          await tx.insert(enrollmentHistory).values({
            id: randomUUID(),
            tenantId: tenant.id,
            enrollmentId: newEnrollment.id,
            fromStatus: null,
            toStatus: 'ACTIVE',
            reason: reason || 'Assigned by instructor/admin',
            actorMembershipId: membership.id,
          });

          return { kind: 'ok', enrollment: newEnrollment, reactivated: false };
        });
      } catch (err: unknown) {
        if ((err as { code?: string })?.code === '23505') {
          return reply.status(409).send({
            code: 'ALREADY_ENROLLED',
            message: 'Student is already actively enrolled in this course.',
          });
        }
        throw err;
      }

      if (assignResult.kind === 'conflict') {
        return reply.status(409).send({
          code: assignResult.code,
          message: assignResult.message,
        });
      }
      if (assignResult.kind === 'full') {
        return reply.status(400).send({
          code: 'COURSE_FULL',
          message: assignResult.message,
        });
      }

      const assignedEnrollment = assignResult.enrollment;

      if (assignResult.reactivated) {
        await logAuditEvent({
          tenantId: tenant.id,
          actorUserId: user.id,
          action: 'ENROLLMENT_ASSIGNED',
          entityType: 'ENROLLMENT',
          entityId: assignedEnrollment.id,
          metadata: { courseId: course.id, learnerMembershipId },
        });

        return reply.status(201).send(
          formatEnrollmentDTO({
            enrollment: assignedEnrollment,
            learnerMembershipId: targetMember.membership.id,
            learnerUserId: targetMember.user.id,
            learnerRole: targetMember.membership.role,
            learnerName: targetMember.user.name,
            learnerEmail: targetMember.user.email,
          }),
        );
      }

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ENROLLMENT_ASSIGNED',
        entityType: 'ENROLLMENT',
        entityId: assignedEnrollment.id,
        metadata: { courseId: course.id, learnerMembershipId },
      });

      // Dispatch notification to learner and instructor
      try {
        let instructorUserId: string | null = null;
        if (course.instructorMembershipId) {
          const [instructorMem] = await db
            .select({ userId: tenantMemberships.userId })
            .from(tenantMemberships)
            .where(
              and(
                eq(tenantMemberships.id, course.instructorMembershipId),
                eq(tenantMemberships.organizationId, tenant.id),
              ),
            )
            .limit(1);
          instructorUserId = instructorMem?.userId ?? null;
        }

        await notifyCourseEnrollment({
          learnerUserId: targetMember.user.id,
          instructorUserId,
          courseTitle: course.title,
          courseId: course.id,
          orgSlug: tenant.slug,
          tenantId: tenant.id,
          logger: request.log,
        });
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to dispatch course enrollment notification');
      }

      return reply.status(201).send(
        formatEnrollmentDTO({
          enrollment: assignedEnrollment,
          learnerMembershipId: targetMember.membership.id,
          learnerUserId: targetMember.user.id,
          learnerRole: targetMember.membership.role,
          learnerName: targetMember.user.name,
          learnerEmail: targetMember.user.email,
        }),
      );
    },
  );

  /**
   * 3. Course Enrollment Roster
   * GET /t/:tenantSlug/courses/:courseId/roster
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/roster',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'View enrolled learners and roster statistics for a course',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        querystring: EnrollmentFilterQuerySchema,
        response: {
          200: EnrollmentRosterResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };
      const { status, search } = request.query as {
        status?: 'ACTIVE' | 'COMPLETED' | 'DROPPED';
        search?: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      if (!canViewRoster(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message:
            'Only Organization Admins or the assigned Course Instructor can view the course roster.',
        });
      }

      // Filter conditions
      const conditions = [
        eq(courseEnrollments.tenantId, tenant.id),
        eq(courseEnrollments.courseId, course.id),
      ];

      if (status) {
        conditions.push(eq(courseEnrollments.status, status));
      }

      if (search?.trim()) {
        const term = `%${search.trim()}%`;
        const searchCond = or(ilike(users.name, term), ilike(users.email, term));
        if (searchCond) {
          conditions.push(searchCond);
        }
      }

      const rows = await db
        .select({
          enrollment: courseEnrollments,
          membershipId: tenantMemberships.id,
          userId: users.id,
          role: tenantMemberships.role,
          name: users.name,
          email: users.email,
        })
        .from(courseEnrollments)
        .innerJoin(
          tenantMemberships,
          and(
            eq(courseEnrollments.learnerMembershipId, tenantMemberships.id),
            eq(courseEnrollments.tenantId, tenantMemberships.organizationId),
          ),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(and(...conditions))
        .orderBy(desc(courseEnrollments.enrolledAt));

      const activeCount = await getActiveEnrollmentCount(tenant.id, course.id);
      const isFull =
        course.capacity !== null && course.capacity !== undefined && activeCount >= course.capacity;

      let prerequisiteCourse: { id: string; title: string } | null = null;
      if (course.prerequisiteCourseId) {
        const [prereq] = await db
          .select({ id: courses.id, title: courses.title })
          .from(courses)
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, course.prerequisiteCourseId)))
          .limit(1);
        if (prereq) {
          prerequisiteCourse = prereq;
        }
      }

      const progressMap = await computeEnrollmentProgressMap(
        tenant.id,
        rows.map((r) => ({ id: r.enrollment.id, courseId: r.enrollment.courseId })),
      );

      return reply.status(200).send({
        course: {
          id: course.id,
          title: course.title,
          slug: course.slug,
          status: course.status,
          capacity: course.capacity,
          activeEnrollmentCount: activeCount,
          isFull,
          prerequisiteCourse,
        },
        enrollments: rows.map((r) =>
          formatEnrollmentDTO({
            enrollment: r.enrollment,
            learnerMembershipId: r.membershipId,
            learnerUserId: r.userId,
            learnerRole: r.role,
            learnerName: r.name,
            learnerEmail: r.email,
            progress: progressMap.get(r.enrollment.id),
          }),
        ),
      });
    },
  );

  /**
   * 4. Get Current User's Enrollment in Course
   * GET /t/:tenantSlug/courses/:courseId/my-enrollment
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/my-enrollment',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: "Get current user's enrollment details for a specific course",
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: EnrollmentResponseSchema.nullable(),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        });
      }

      const [row] = await db
        .select({
          enrollment: courseEnrollments,
        })
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.learnerMembershipId, membership.id),
          ),
        )
        .limit(1);

      if (!row) {
        return reply.status(200).send(null);
      }

      return reply.status(200).send(
        formatEnrollmentDTO({
          enrollment: row.enrollment,
          learnerMembershipId: membership.id,
          learnerUserId: user.id,
          learnerRole: membership.role,
          learnerName: user.name,
          learnerEmail: user.email,
        }),
      );
    },
  );

  /**
   * 5. My Learning Portal (User's Enrolled Courses)
   * GET /t/:tenantSlug/my-learning
   */
  app.get(
    '/t/:tenantSlug/my-learning',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List all courses the current user is enrolled in within this organization',
        tags: ['Enrollment'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: EnrollmentFilterQuerySchema,
        response: {
          200: z.array(EnrollmentResponseSchema),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { status } = request.query as { status?: 'ACTIVE' | 'COMPLETED' | 'DROPPED' };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const conditions = [
        eq(courseEnrollments.tenantId, tenant.id),
        eq(courseEnrollments.learnerMembershipId, membership.id),
      ];

      if (status) {
        conditions.push(eq(courseEnrollments.status, status));
      }

      const rows = await db
        .select({
          enrollment: courseEnrollments,
          course: courses,
          instructorName: users.name,
          instructorEmail: users.email,
        })
        .from(courseEnrollments)
        .innerJoin(
          courses,
          and(
            eq(courseEnrollments.courseId, courses.id),
            eq(courseEnrollments.tenantId, courses.tenantId),
          ),
        )
        .innerJoin(tenantMemberships, eq(courses.instructorMembershipId, tenantMemberships.id))
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(and(...conditions))
        .orderBy(desc(courseEnrollments.enrolledAt));

      const progressMap = await computeEnrollmentProgressMap(
        tenant.id,
        rows.map((r) => ({ id: r.enrollment.id, courseId: r.enrollment.courseId })),
      );

      return reply.status(200).send(
        rows.map((r) =>
          formatEnrollmentDTO({
            enrollment: r.enrollment,
            learnerMembershipId: membership.id,
            learnerUserId: user.id,
            learnerRole: membership.role,
            learnerName: user.name,
            learnerEmail: user.email,
            course: r.course,
            instructorName: r.instructorName,
            instructorEmail: r.instructorEmail,
            progress: progressMap.get(r.enrollment.id),
          }),
        ),
      );
    },
  );

  /**
   * 6. Drop / Cancel Enrollment
   * POST /t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/drop
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/drop',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Drop or cancel an active course enrollment',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          enrollmentId: z.string(),
        }),
        body: DropEnrollmentSchema,
        response: {
          200: EnrollmentResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId, enrollmentId } = request.params as {
        tenantSlug: string;
        courseId: string;
        enrollmentId: string;
      };
      const { reason } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.id, enrollmentId),
          ),
        )
        .limit(1);

      if (!enrollment) {
        return reply.status(404).send({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Enrollment record not found.',
        });
      }

      if (!canDropEnrollment(membership, course, enrollment)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to drop this enrollment.',
        });
      }

      if (enrollment.status === 'DROPPED') {
        return reply.status(400).send({
          code: 'ALREADY_DROPPED',
          message: 'This enrollment has already been dropped.',
        });
      }

      const [updated] = await db
        .update(courseEnrollments)
        .set({
          status: 'DROPPED',
          droppedAt: new Date(),
          droppedReason: reason || null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollmentId)),
        )
        .returning();

      // Record in history
      await db.insert(enrollmentHistory).values({
        id: randomUUID(),
        tenantId: tenant.id,
        enrollmentId: updated.id,
        fromStatus: enrollment.status,
        toStatus: 'DROPPED',
        reason: reason || 'Course dropped',
        actorMembershipId: membership.id,
      });

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ENROLLMENT_DROPPED',
        entityType: 'ENROLLMENT',
        entityId: updated.id,
        metadata: { courseId: course.id, reason },
      });

      return reply.status(200).send(
        formatEnrollmentDTO({
          enrollment: updated,
        }),
      );
    },
  );

  /**
   * 7. Update Enrollment Status (Instructor/Admin)
   * PATCH /t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/status
   */
  app.patch(
    '/t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/status',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Admin or instructor updates enrollment status (ACTIVE, COMPLETED, DROPPED)',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          enrollmentId: z.string(),
        }),
        body: UpdateEnrollmentStatusSchema,
        response: {
          200: EnrollmentResponseSchema,
          400: ApiErrorResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId, enrollmentId } = request.params as {
        tenantSlug: string;
        courseId: string;
        enrollmentId: string;
      };
      const { status, reason } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      if (!canManageEnrollment(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message:
            'Only Organization Admins or the Course Instructor can update enrollment status.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.id, enrollmentId),
          ),
        )
        .limit(1);

      if (!enrollment) {
        return reply.status(404).send({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Enrollment record not found.',
        });
      }

      const updateData: Partial<CourseEnrollment> = {
        status,
        updatedAt: new Date(),
      };

      if (status === 'COMPLETED') {
        updateData.completedAt = new Date();
      } else if (status === 'DROPPED') {
        updateData.droppedAt = new Date();
        updateData.droppedReason = reason || null;
      } else if (status === 'ACTIVE') {
        updateData.droppedAt = null;
        updateData.droppedReason = null;
      }

      const [updated] = await db
        .update(courseEnrollments)
        .set(updateData)
        .where(
          and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollmentId)),
        )
        .returning();

      // Record in history
      await db.insert(enrollmentHistory).values({
        id: randomUUID(),
        tenantId: tenant.id,
        enrollmentId: updated.id,
        fromStatus: enrollment.status,
        toStatus: status,
        reason: reason || `Status changed to ${status}`,
        actorMembershipId: membership.id,
      });

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ENROLLMENT_STATUS_UPDATED',
        entityType: 'ENROLLMENT',
        entityId: updated.id,
        metadata: { fromStatus: enrollment.status, toStatus: status, reason },
      });

      return reply.status(200).send(
        formatEnrollmentDTO({
          enrollment: updated,
        }),
      );
    },
  );

  /**
   * 8. Remove Enrollment Record
   * DELETE /t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId
   */
  app.delete(
    '/t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Admin or instructor removes a student enrollment record completely',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          enrollmentId: z.string(),
        }),
        response: {
          204: z.null(),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { courseId, enrollmentId } = request.params as {
        tenantSlug: string;
        courseId: string;
        enrollmentId: string;
      };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      if (!canManageEnrollment(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message:
            'Only Organization Admins or the Course Instructor can remove student enrollments.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.id, enrollmentId),
          ),
        )
        .limit(1);

      if (!enrollment) {
        return reply.status(404).send({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Enrollment record not found.',
        });
      }

      await db
        .delete(courseEnrollments)
        .where(
          and(eq(courseEnrollments.tenantId, tenant.id), eq(courseEnrollments.id, enrollmentId)),
        );

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ENROLLMENT_DELETED',
        entityType: 'ENROLLMENT',
        entityId: enrollmentId,
        metadata: { courseId: course.id, learnerMembershipId: enrollment.learnerMembershipId },
      });

      return reply.status(204).send(null);
    },
  );

  /**
   * 9. View Enrollment History Timeline
   * GET /t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/history
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/enrollments/:enrollmentId/history',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'View status transition history for an enrollment',
        tags: ['Enrollment'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          enrollmentId: z.string(),
        }),
        response: {
          200: z.array(EnrollmentHistoryEntrySchema),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, enrollmentId } = request.params as {
        tenantSlug: string;
        courseId: string;
        enrollmentId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const course = await findTenantCourse(tenant.id, courseId);
      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization.',
        });
      }

      const [enrollment] = await db
        .select()
        .from(courseEnrollments)
        .where(
          and(
            eq(courseEnrollments.tenantId, tenant.id),
            eq(courseEnrollments.courseId, course.id),
            eq(courseEnrollments.id, enrollmentId),
          ),
        )
        .limit(1);

      if (!enrollment) {
        return reply.status(404).send({
          code: 'ENROLLMENT_NOT_FOUND',
          message: 'Enrollment record not found.',
        });
      }

      // Allowed if learner themselves or instructor/admin
      const isLearnerThemselves = enrollment.learnerMembershipId === membership.id;
      const canManage = canManageEnrollment(membership, course);
      if (!isLearnerThemselves && !canManage) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view this enrollment history.',
        });
      }

      const historyEntries = await db
        .select({
          history: enrollmentHistory,
          actorName: users.name,
        })
        .from(enrollmentHistory)
        .innerJoin(
          tenantMemberships,
          and(
            eq(enrollmentHistory.actorMembershipId, tenantMemberships.id),
            eq(enrollmentHistory.tenantId, tenantMemberships.organizationId),
          ),
        )
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(enrollmentHistory.tenantId, tenant.id),
            eq(enrollmentHistory.enrollmentId, enrollment.id),
          ),
        )
        .orderBy(desc(enrollmentHistory.createdAt));

      return reply.status(200).send(
        historyEntries.map((h) => ({
          id: h.history.id,
          enrollmentId: h.history.enrollmentId,
          fromStatus: h.history.fromStatus,
          toStatus: h.history.toStatus,
          reason: h.history.reason,
          actorMembershipId: h.history.actorMembershipId,
          actorName: h.actorName,
          createdAt: h.history.createdAt.toISOString(),
        })),
      );
    },
  );
};
