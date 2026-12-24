import { randomUUID } from 'node:crypto';
import { type Course, courses, db, tenantMemberships, users } from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  type CourseCategory,
  CourseFilterQuerySchema,
  CourseResponseSchema,
  type CourseStatus,
  CreateCourseSchema,
  UpdateCourseSchema,
} from '@learnsphere/shared';
import { and, eq, ilike, or } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canCreateCourse,
  canDeleteCourse,
  canEditCourse,
  canViewCourse,
} from '../policies/course-policy.js';

export const courseRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * 1. Create Course
   */
  app.post(
    '/t/:tenantSlug/courses',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Create a new course in the organization',
        tags: ['Catalog'],
        params: z.object({ tenantSlug: z.string() }),
        body: CreateCourseSchema,
        response: {
          201: CourseResponseSchema,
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

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      if (!canCreateCourse(membership)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'Only Instructors, Admins, and Owners can create courses.',
        });
      }

      const {
        title,
        slug,
        description,
        thumbnailUrl,
        category,
        capacity,
        prerequisiteCourseId,
        instructorMembershipId,
      } = request.body;

      // Validate prerequisite course if provided
      if (prerequisiteCourseId) {
        const [prereqCourse] = await db
          .select()
          .from(courses)
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, prerequisiteCourseId)))
          .limit(1);

        if (!prereqCourse) {
          return reply.status(400).send({
            code: 'INVALID_PREREQUISITE',
            message: 'The specified prerequisite course does not exist in this organization.',
          });
        }
      }

      // Determine instructor assignment
      let targetInstructorId = membership.id;
      if (instructorMembershipId && instructorMembershipId !== membership.id) {
        if (!['OWNER', 'ADMIN'].includes(membership.role)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'Only Organization Owners and Admins can assign other instructors.',
          });
        }

        // Verify target membership belongs to this tenant and has eligible instructor role
        const [targetMember] = await db
          .select()
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.id, instructorMembershipId),
              eq(tenantMemberships.organizationId, tenant.id),
              eq(tenantMemberships.status, 'ACTIVE'),
            ),
          )
          .limit(1);

        if (!targetMember || !['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(targetMember.role)) {
          return reply.status(400).send({
            code: 'INVALID_INSTRUCTOR',
            message: 'The selected instructor is not an active instructor in this organization.',
          });
        }
        targetInstructorId = targetMember.id;
      }

      // Check slug uniqueness within this tenant
      const [existingCourse] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.slug, slug)))
        .limit(1);

      if (existingCourse) {
        return reply.status(409).send({
          code: 'SLUG_ALREADY_EXISTS',
          message: `A course with slug "${slug}" already exists in this organization.`,
        });
      }

      const courseId = randomUUID();

      const [newCourse] = await db
        .insert(courses)
        .values({
          id: courseId,
          tenantId: tenant.id,
          title,
          slug,
          description: description || null,
          thumbnailUrl: thumbnailUrl || null,
          category,
          status: 'DRAFT',
          capacity: capacity ?? null,
          prerequisiteCourseId: prerequisiteCourseId ?? null,
          instructorMembershipId: targetInstructorId,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'COURSE_CREATED',
        entityType: 'COURSE',
        entityId: courseId,
        metadata: { title, slug, category },
      });

      // Fetch instructor details for DTO
      const [instructorDetails] = await db
        .select({
          name: users.name,
          email: users.email,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(tenantMemberships.id, targetInstructorId))
        .limit(1);

      return reply.status(201).send({
        id: newCourse.id,
        tenantId: newCourse.tenantId,
        title: newCourse.title,
        slug: newCourse.slug,
        description: newCourse.description,
        thumbnailUrl: newCourse.thumbnailUrl,
        category: newCourse.category as CourseCategory,
        status: newCourse.status as CourseStatus,
        capacity: newCourse.capacity,
        prerequisiteCourseId: newCourse.prerequisiteCourseId,
        instructorMembershipId: newCourse.instructorMembershipId,
        instructorName: instructorDetails?.name,
        instructorEmail: instructorDetails?.email,
        createdAt: newCourse.createdAt.toISOString(),
        updatedAt: newCourse.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 2. List Tenant Courses
   */
  app.get(
    '/t/:tenantSlug/courses',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'List courses in the active organization',
        tags: ['Catalog'],
        params: z.object({ tenantSlug: z.string() }),
        querystring: CourseFilterQuerySchema,
        response: {
          200: z.array(CourseResponseSchema),
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const { status, category, search } = request.query;

      // Base query scoped by tenantId
      const conditions = [eq(courses.tenantId, tenant.id)];

      // Category filter
      if (category) {
        conditions.push(eq(courses.category, category));
      }

      // Search filter
      if (search) {
        const searchCond = or(
          ilike(courses.title, `%${search}%`),
          ilike(courses.slug, `%${search}%`),
          ilike(courses.description, `%${search}%`),
        );
        if (searchCond) {
          conditions.push(searchCond);
        }
      }

      // Role-based visibility scoping
      if (membership.role === 'STUDENT') {
        // Students can strictly only view published courses
        conditions.push(eq(courses.status, 'PUBLISHED'));
      } else if (membership.role === 'INSTRUCTOR') {
        if (status) {
          if (status === 'PUBLISHED') {
            conditions.push(eq(courses.status, 'PUBLISHED'));
          } else {
            // Can see own drafts/archived or specified status
            const instructorVisibility = or(
              eq(courses.instructorMembershipId, membership.id),
              eq(courses.status, 'PUBLISHED'),
            );
            const statusCond = instructorVisibility
              ? and(eq(courses.status, status), instructorVisibility)
              : eq(courses.status, status);
            if (statusCond) {
              conditions.push(statusCond);
            }
          }
        } else {
          // All published courses + own draft/archived courses
          const instructorOrPublished = or(
            eq(courses.status, 'PUBLISHED'),
            eq(courses.instructorMembershipId, membership.id),
          );
          if (instructorOrPublished) {
            conditions.push(instructorOrPublished);
          }
        }
      } else {
        // OWNER and ADMIN can see all courses; apply status filter if provided
        if (status) {
          conditions.push(eq(courses.status, status));
        }
      }

      const results = await db
        .select({
          course: courses,
          instructorName: users.name,
          instructorEmail: users.email,
        })
        .from(courses)
        .innerJoin(tenantMemberships, eq(courses.instructorMembershipId, tenantMemberships.id))
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(and(...conditions));

      return reply.status(200).send(
        results.map((r) => ({
          id: r.course.id,
          tenantId: r.course.tenantId,
          title: r.course.title,
          slug: r.course.slug,
          description: r.course.description,
          thumbnailUrl: r.course.thumbnailUrl,
          category: r.course.category as CourseCategory,
          status: r.course.status as CourseStatus,
          capacity: r.course.capacity,
          prerequisiteCourseId: r.course.prerequisiteCourseId,
          instructorMembershipId: r.course.instructorMembershipId,
          instructorName: r.instructorName,
          instructorEmail: r.instructorEmail,
          createdAt: r.course.createdAt.toISOString(),
          updatedAt: r.course.updatedAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 3. Get Course Details by ID or Slug
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Get course details by ID or Slug',
        tags: ['Catalog'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          200: CourseResponseSchema,
          401: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      // Query by UUID or Slug scoped to tenantId
      const [result] = await db
        .select({
          course: courses,
          instructorName: users.name,
          instructorEmail: users.email,
        })
        .from(courses)
        .innerJoin(tenantMemberships, eq(courses.instructorMembershipId, tenantMemberships.id))
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(
          and(
            eq(courses.tenantId, tenant.id),
            or(eq(courses.id, courseId), eq(courses.slug, courseId)),
          ),
        )
        .limit(1);

      if (!result) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        });
      }

      // Invariant: Non-published courses return 404 for unauthorized members
      if (!canViewCourse(membership, result.course)) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        });
      }

      return reply.status(200).send({
        id: result.course.id,
        tenantId: result.course.tenantId,
        title: result.course.title,
        slug: result.course.slug,
        description: result.course.description,
        thumbnailUrl: result.course.thumbnailUrl,
        category: result.course.category as CourseCategory,
        status: result.course.status as CourseStatus,
        capacity: result.course.capacity,
        prerequisiteCourseId: result.course.prerequisiteCourseId,
        instructorMembershipId: result.course.instructorMembershipId,
        instructorName: result.instructorName,
        instructorEmail: result.instructorEmail,
        createdAt: result.course.createdAt.toISOString(),
        updatedAt: result.course.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 4. Update Course
   */
  app.patch(
    '/t/:tenantSlug/courses/:courseId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Update course details or publishing status',
        tags: ['Catalog'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        body: UpdateCourseSchema,
        response: {
          200: CourseResponseSchema,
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
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      // Query existing course scoped to tenant
      const [existingCourse] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)))
        .limit(1);

      if (!existingCourse) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        });
      }

      if (!canEditCourse(membership, existingCourse)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to edit this course.',
        });
      }

      const {
        title,
        description,
        thumbnailUrl,
        category,
        status,
        capacity,
        prerequisiteCourseId,
        instructorMembershipId,
      } = request.body;

      // Validate prerequisite course if provided
      if (prerequisiteCourseId) {
        if (prerequisiteCourseId === courseId) {
          return reply.status(400).send({
            code: 'INVALID_PREREQUISITE',
            message: 'A course cannot have itself as a prerequisite.',
          });
        }
        const [prereqCourse] = await db
          .select()
          .from(courses)
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, prerequisiteCourseId)))
          .limit(1);

        if (!prereqCourse) {
          return reply.status(400).send({
            code: 'INVALID_PREREQUISITE',
            message: 'The specified prerequisite course does not exist in this organization.',
          });
        }
      }

      // Handle instructor reassignment
      let targetInstructorId = existingCourse.instructorMembershipId;
      if (
        instructorMembershipId &&
        instructorMembershipId !== existingCourse.instructorMembershipId
      ) {
        if (!['OWNER', 'ADMIN'].includes(membership.role)) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'Only Organization Owners and Admins can reassign instructors.',
          });
        }

        const [targetMember] = await db
          .select()
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.id, instructorMembershipId),
              eq(tenantMemberships.organizationId, tenant.id),
              eq(tenantMemberships.status, 'ACTIVE'),
            ),
          )
          .limit(1);

        if (!targetMember || !['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(targetMember.role)) {
          return reply.status(400).send({
            code: 'INVALID_INSTRUCTOR',
            message: 'The selected instructor is not an active instructor in this organization.',
          });
        }
        targetInstructorId = targetMember.id;
      }

      const updateData: Partial<Course> = {
        updatedAt: new Date(),
      };
      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (thumbnailUrl !== undefined) updateData.thumbnailUrl = thumbnailUrl;
      if (category !== undefined) updateData.category = category;
      if (status !== undefined) updateData.status = status;
      if (capacity !== undefined) updateData.capacity = capacity;
      if (prerequisiteCourseId !== undefined)
        updateData.prerequisiteCourseId = prerequisiteCourseId;
      if (instructorMembershipId !== undefined) {
        updateData.instructorMembershipId = targetInstructorId;
      }

      const [updatedCourse] = await db
        .update(courses)
        .set(updateData)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)))
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'COURSE_UPDATED',
        entityType: 'COURSE',
        entityId: courseId,
        metadata: { status, title },
      });

      const [instructorDetails] = await db
        .select({
          name: users.name,
          email: users.email,
        })
        .from(tenantMemberships)
        .innerJoin(users, eq(tenantMemberships.userId, users.id))
        .where(eq(tenantMemberships.id, updatedCourse.instructorMembershipId))
        .limit(1);

      return reply.status(200).send({
        id: updatedCourse.id,
        tenantId: updatedCourse.tenantId,
        title: updatedCourse.title,
        slug: updatedCourse.slug,
        description: updatedCourse.description,
        thumbnailUrl: updatedCourse.thumbnailUrl,
        category: updatedCourse.category as CourseCategory,
        status: updatedCourse.status as CourseStatus,
        capacity: updatedCourse.capacity,
        prerequisiteCourseId: updatedCourse.prerequisiteCourseId,
        instructorMembershipId: updatedCourse.instructorMembershipId,
        instructorName: instructorDetails?.name,
        instructorEmail: instructorDetails?.email,
        createdAt: updatedCourse.createdAt.toISOString(),
        updatedAt: updatedCourse.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 5. Delete or Archive Course
   */
  app.delete(
    '/t/:tenantSlug/courses/:courseId',
    {
      preHandler: [verifyTenantContext],
      schema: {
        summary: 'Delete or archive course',
        tags: ['Catalog'],
        params: z.object({ tenantSlug: z.string(), courseId: z.string() }),
        response: {
          204: z.object({}),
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
      const { courseId } = request.params as { tenantSlug: string; courseId: string };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const [existingCourse] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)))
        .limit(1);

      if (!existingCourse) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found',
        });
      }

      if (!canDeleteCourse(membership, existingCourse)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this course.',
        });
      }

      await db.transaction(async (tx) => {
        await tx
          .update(courses)
          .set({ prerequisiteCourseId: null, updatedAt: new Date() })
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.prerequisiteCourseId, courseId)));

        await tx
          .delete(courses)
          .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)));
      });

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'COURSE_DELETED',
        entityType: 'COURSE',
        entityId: courseId,
        metadata: { title: existingCourse.title },
      });

      return reply.status(204).send({});
    },
  );
};
