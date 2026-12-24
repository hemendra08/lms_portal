import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  type Assignment,
  type AssignmentSubmission,
  type Course,
  assignmentSubmissions,
  assignments,
  courseEnrollments,
  courses,
  db,
  tenantMemberships,
  users,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  AssignmentDetailResponseSchema,
  AssignmentResponseSchema,
  type AssignmentStatus,
  AssignmentSubmissionResponseSchema,
  type AssignmentSubmissionStatus,
  CreateAssignmentSchema,
  GradeAssignmentSubmissionSchema,
  RequestResubmissionSchema,
  SubmitAssignmentSchema,
  UpdateAssignmentSchema,
} from '@learnsphere/shared';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { storage } from '../../../utils/storage.js';
import { UploadValidationError } from '../../../utils/stream-upload.js';
import { canEditCourse } from '../../catalog/policies/course-policy.js';
import { notifyAssignmentGraded } from '../../notifications/services/notification-service.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import {
  canCreateAssignment,
  canGradeSubmission,
  canManageAssignment,
  canSubmitAssignment,
  canViewAssignment,
} from '../policies/assignment-policy.js';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const assignmentRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find assignment strictly scoped to tenant
   */
  async function findTenantAssignment(
    tenantId: string,
    assignmentId: string,
  ): Promise<{ assignment: Assignment; course: Course } | null> {
    const [result] = await db
      .select({
        assignment: assignments,
        course: courses,
      })
      .from(assignments)
      .innerJoin(courses, and(eq(courses.id, assignments.courseId), eq(courses.tenantId, tenantId)))
      .where(and(eq(assignments.tenantId, tenantId), eq(assignments.id, assignmentId)))
      .limit(1);

    return result ?? null;
  }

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

  async function findLearnerIdentity(
    tenantId: string,
    learnerMembershipId: string,
  ): Promise<{ userId: string | null; name: string; email: string }> {
    const [row] = await db
      .select({
        userId: tenantMemberships.userId,
        name: users.name,
        email: users.email,
      })
      .from(tenantMemberships)
      .innerJoin(users, eq(tenantMemberships.userId, users.id))
      .where(
        and(
          eq(tenantMemberships.id, learnerMembershipId),
          eq(tenantMemberships.organizationId, tenantId),
        ),
      )
      .limit(1);

    return {
      userId: row?.userId ?? null,
      name: row?.name || 'Learner',
      email: row?.email || '',
    };
  }

  /**
   * 1. Create Assignment for Course
   * POST /t/:tenantSlug/courses/:courseId/assignments
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/assignments',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Create a new course assignment',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
        }),
        body: CreateAssignmentSchema,
        response: {
          201: AssignmentResponseSchema,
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
      const body = request.body;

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
          message: 'Course not found in this organization',
        });
      }

      if (!canCreateAssignment(membership, course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to create assignments for this course',
        });
      }

      const assignmentId = randomUUID();
      const baseSlug = body.slug ? slugify(body.slug) : slugify(body.title);
      let uniqueSlug = baseSlug;
      let counter = 1;

      while (true) {
        const [existing] = await db
          .select({ id: assignments.id })
          .from(assignments)
          .where(and(eq(assignments.tenantId, tenant.id), eq(assignments.slug, uniqueSlug)))
          .limit(1);

        if (!existing) break;
        uniqueSlug = `${baseSlug}-${counter}`;
        counter++;
      }

      const [newAssignment] = await db
        .insert(assignments)
        .values({
          id: assignmentId,
          tenantId: tenant.id,
          courseId: course.id,
          moduleId: body.moduleId ?? null,
          title: body.title,
          slug: uniqueSlug,
          instructions: body.instructions,
          maxPoints: body.maxPoints,
          passingPoints: body.passingPoints,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          allowedAttempts: body.allowedAttempts,
          allowFileUploads: body.allowFileUploads,
          allowTextSubmissions: body.allowTextSubmissions,
          maxFileSizeMb: body.maxFileSizeMb,
          allowedFileTypes: body.allowedFileTypes,
          status: 'DRAFT',
          authorMembershipId: membership.id,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_CREATED',
        entityType: 'assignment',
        entityId: newAssignment.id,
        metadata: {
          courseId: course.id,
          title: newAssignment.title,
          slug: newAssignment.slug,
        },
      });

      return reply.status(201).send({
        id: newAssignment.id,
        tenantId: newAssignment.tenantId,
        courseId: newAssignment.courseId,
        moduleId: newAssignment.moduleId,
        title: newAssignment.title,
        slug: newAssignment.slug,
        instructions: newAssignment.instructions,
        maxPoints: newAssignment.maxPoints,
        passingPoints: newAssignment.passingPoints,
        dueDate: newAssignment.dueDate ? newAssignment.dueDate.toISOString() : null,
        allowedAttempts: newAssignment.allowedAttempts,
        allowFileUploads: newAssignment.allowFileUploads,
        allowTextSubmissions: newAssignment.allowTextSubmissions,
        maxFileSizeMb: newAssignment.maxFileSizeMb,
        allowedFileTypes: newAssignment.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'],
        status: newAssignment.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
        authorMembershipId: newAssignment.authorMembershipId,
        createdAt: newAssignment.createdAt.toISOString(),
        updatedAt: newAssignment.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 2. List Assignments for Course
   * GET /t/:tenantSlug/courses/:courseId/assignments
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/assignments',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'List assignments for a course',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
        }),
        response: {
          200: z.array(AssignmentResponseSchema),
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
          message: 'Course not found in this organization',
        });
      }

      const isInstructorOrAdmin = canEditCourse(membership, course);

      const queryConditions = [
        eq(assignments.tenantId, tenant.id),
        eq(assignments.courseId, course.id),
      ];

      if (!isInstructorOrAdmin) {
        // Learner must be enrolled (active or completed)
        const [enrollment] = await db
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

        if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
          return reply.status(403).send({
            code: 'FORBIDDEN',
            message: 'You must have an active enrollment to access course assignments',
          });
        }

        queryConditions.push(eq(assignments.status, 'PUBLISHED'));
      }

      const rows = await db
        .select()
        .from(assignments)
        .where(and(...queryConditions))
        .orderBy(desc(assignments.createdAt));

      // Fetch submission counts for instructors
      const subCountsMap = new Map<string, number>();
      if (isInstructorOrAdmin && rows.length > 0) {
        const counts = await db
          .select({
            assignmentId: assignmentSubmissions.assignmentId,
            count: sql<number>`count(*)::int`,
          })
          .from(assignmentSubmissions)
          .where(
            and(
              eq(assignmentSubmissions.tenantId, tenant.id),
              inArray(
                assignmentSubmissions.assignmentId,
                rows.map((r) => r.id),
              ),
            ),
          )
          .groupBy(assignmentSubmissions.assignmentId);

        for (const c of counts) {
          subCountsMap.set(c.assignmentId, c.count);
        }
      }

      return reply.status(200).send(
        rows.map((r) => ({
          id: r.id,
          tenantId: r.tenantId,
          courseId: r.courseId,
          moduleId: r.moduleId,
          title: r.title,
          slug: r.slug,
          instructions: r.instructions,
          maxPoints: r.maxPoints,
          passingPoints: r.passingPoints,
          dueDate: r.dueDate ? r.dueDate.toISOString() : null,
          allowedAttempts: r.allowedAttempts,
          allowFileUploads: r.allowFileUploads,
          allowTextSubmissions: r.allowTextSubmissions,
          maxFileSizeMb: r.maxFileSizeMb,
          allowedFileTypes: r.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'],
          status: r.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
          authorMembershipId: r.authorMembershipId,
          submissionsCount: subCountsMap.get(r.id) ?? 0,
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 3. Get Assignment Detail
   * GET /t/:tenantSlug/assignments/:assignmentId
   */
  app.get(
    '/t/:tenantSlug/assignments/:assignmentId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Get assignment details and active submission',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
        }),
        response: {
          200: AssignmentDetailResponseSchema,
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { assignmentId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      const { assignment, course } = pair;

      let enrollment = null;
      if (membership.role === 'STUDENT' || membership.role === 'LEARNER') {
        const [enr] = await db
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
        enrollment = enr ?? null;
      }

      if (!canViewAssignment(membership, assignment, course, enrollment)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view this assignment',
        });
      }

      // If student, query their submissions
      let mySubmissions: AssignmentSubmission[] = [];
      let activeSubmission: AssignmentSubmission | null = null;

      if (membership.role === 'STUDENT' || membership.role === 'LEARNER') {
        mySubmissions = await db
          .select()
          .from(assignmentSubmissions)
          .where(
            and(
              eq(assignmentSubmissions.tenantId, tenant.id),
              eq(assignmentSubmissions.assignmentId, assignment.id),
              eq(assignmentSubmissions.learnerMembershipId, membership.id),
            ),
          )
          .orderBy(desc(assignmentSubmissions.attemptNumber));

        activeSubmission = mySubmissions[0] ?? null;
      }

      return reply.status(200).send({
        id: assignment.id,
        tenantId: assignment.tenantId,
        courseId: assignment.courseId,
        moduleId: assignment.moduleId,
        title: assignment.title,
        slug: assignment.slug,
        instructions: assignment.instructions,
        maxPoints: assignment.maxPoints,
        passingPoints: assignment.passingPoints,
        dueDate: assignment.dueDate ? assignment.dueDate.toISOString() : null,
        allowedAttempts: assignment.allowedAttempts,
        allowFileUploads: assignment.allowFileUploads,
        allowTextSubmissions: assignment.allowTextSubmissions,
        maxFileSizeMb: assignment.maxFileSizeMb,
        allowedFileTypes: assignment.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'],
        status: assignment.status as AssignmentStatus,
        authorMembershipId: assignment.authorMembershipId,
        createdAt: assignment.createdAt.toISOString(),
        updatedAt: assignment.updatedAt.toISOString(),
        mySubmissions: mySubmissions.map((s) => ({
          ...s,
          status: s.status as AssignmentSubmissionStatus,
          submittedAt: s.submittedAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
          gradedAt: s.gradedAt ? s.gradedAt.toISOString() : null,
        })),
        activeSubmission: activeSubmission
          ? {
              ...activeSubmission,
              status: activeSubmission.status as AssignmentSubmissionStatus,
              submittedAt: activeSubmission.submittedAt.toISOString(),
              updatedAt: activeSubmission.updatedAt.toISOString(),
              gradedAt: activeSubmission.gradedAt ? activeSubmission.gradedAt.toISOString() : null,
            }
          : null,
      });
    },
  );

  /**
   * 4. Update Assignment (Edit or Publish)
   * PATCH /t/:tenantSlug/assignments/:assignmentId
   */
  app.patch(
    '/t/:tenantSlug/assignments/:assignmentId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Update assignment metadata, instructions, or status',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
        }),
        body: UpdateAssignmentSchema,
        response: {
          200: AssignmentResponseSchema,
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
      const { assignmentId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
      };
      const body = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      if (!canManageAssignment(membership, pair.assignment, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to modify this assignment',
        });
      }

      const nextAllowFileUploads = body.allowFileUploads ?? pair.assignment.allowFileUploads;
      const nextAllowTextSubmissions =
        body.allowTextSubmissions ?? pair.assignment.allowTextSubmissions;
      if (!nextAllowFileUploads && !nextAllowTextSubmissions) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: 'At least one submission method (file upload or text notes) must remain enabled',
        });
      }

      const nextMaxPoints = body.maxPoints ?? pair.assignment.maxPoints;
      const nextPassingPoints = body.passingPoints ?? pair.assignment.passingPoints;
      if (nextPassingPoints > nextMaxPoints) {
        return reply.status(400).send({
          code: 'VALIDATION_ERROR',
          message: 'Passing points cannot exceed maximum points',
        });
      }

      const [updated] = await db
        .update(assignments)
        .set({
          title: body.title ?? pair.assignment.title,
          instructions: body.instructions ?? pair.assignment.instructions,
          moduleId: body.moduleId !== undefined ? body.moduleId : pair.assignment.moduleId,
          maxPoints: nextMaxPoints,
          passingPoints: nextPassingPoints,
          dueDate:
            body.dueDate !== undefined
              ? body.dueDate
                ? new Date(body.dueDate)
                : null
              : pair.assignment.dueDate,
          allowedAttempts: body.allowedAttempts ?? pair.assignment.allowedAttempts,
          allowFileUploads: nextAllowFileUploads,
          allowTextSubmissions: nextAllowTextSubmissions,
          maxFileSizeMb: body.maxFileSizeMb ?? pair.assignment.maxFileSizeMb,
          allowedFileTypes: body.allowedFileTypes ?? pair.assignment.allowedFileTypes,
          status: body.status ?? pair.assignment.status,
          updatedAt: new Date(),
        })
        .where(and(eq(assignments.tenantId, tenant.id), eq(assignments.id, pair.assignment.id)))
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_UPDATED',
        entityType: 'assignment',
        entityId: updated.id,
        metadata: {
          title: updated.title,
          status: updated.status,
        },
      });

      return reply.status(200).send({
        id: updated.id,
        tenantId: updated.tenantId,
        courseId: updated.courseId,
        moduleId: updated.moduleId,
        title: updated.title,
        slug: updated.slug,
        instructions: updated.instructions,
        maxPoints: updated.maxPoints,
        passingPoints: updated.passingPoints,
        dueDate: updated.dueDate ? updated.dueDate.toISOString() : null,
        allowedAttempts: updated.allowedAttempts,
        allowFileUploads: updated.allowFileUploads,
        allowTextSubmissions: updated.allowTextSubmissions,
        maxFileSizeMb: updated.maxFileSizeMb,
        allowedFileTypes: updated.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'],
        status: updated.status as 'DRAFT' | 'PUBLISHED' | 'ARCHIVED',
        authorMembershipId: updated.authorMembershipId,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 5. Delete Assignment
   * DELETE /t/:tenantSlug/assignments/:assignmentId
   */
  app.delete(
    '/t/:tenantSlug/assignments/:assignmentId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Delete an assignment',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
        }),
        response: {
          200: z.object({ success: z.boolean() }),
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
      const { assignmentId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
      };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      if (!canManageAssignment(membership, pair.assignment, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete this assignment',
        });
      }

      await db
        .delete(assignments)
        .where(and(eq(assignments.tenantId, tenant.id), eq(assignments.id, assignmentId)));

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_DELETED',
        entityType: 'assignment',
        entityId: assignmentId,
      });

      return reply.status(200).send({ success: true });
    },
  );

  /**
   * 6. Student Submit Assignment (JSON payload or Multipart File)
   * POST /t/:tenantSlug/assignments/:assignmentId/submissions
   */
  app.post(
    '/t/:tenantSlug/assignments/:assignmentId/submissions',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { tenantSlug, assignmentId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
      };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      const { assignment, course } = pair;

      // Find active student enrollment
      const [enrollment] = await db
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

      if (!enrollment || (enrollment.status !== 'ACTIVE' && enrollment.status !== 'COMPLETED')) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You must have an active enrollment in this course to submit assignments',
        });
      }

      // Query existing attempts
      const existingSubmissions = await db
        .select()
        .from(assignmentSubmissions)
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.assignmentId, assignment.id),
            eq(assignmentSubmissions.enrollmentId, enrollment.id),
          ),
        )
        .orderBy(desc(assignmentSubmissions.attemptNumber));

      const submissionCheck = canSubmitAssignment(
        membership,
        assignment,
        enrollment,
        existingSubmissions,
      );

      if (!submissionCheck.allowed) {
        return reply.status(400).send({
          code: 'SUBMISSION_NOT_ALLOWED',
          message: submissionCheck.reason || 'Submission not permitted',
        });
      }

      let submissionText: string | null = null;
      let attachmentUrl: string | null = null;
      let attachmentFilename: string | null = null;
      let attachmentMimeType: string | null = null;
      let attachmentSizeBytes: number | null = null;

      const submissionId = randomUUID();

      // Handle multipart file/text submission or JSON text submission
      if (request.isMultipart()) {
        for await (const part of request.parts()) {
          if (part.type === 'field') {
            if (part.fieldname === 'submissionText' && typeof part.value === 'string') {
              submissionText = part.value;
            }
            continue;
          }

          if (!assignment.allowFileUploads) {
            part.file.resume();
            return reply.status(400).send({
              code: 'FILE_UPLOADS_DISABLED',
              message: 'File uploads are not enabled for this assignment',
            });
          }

          if (attachmentUrl) {
            part.file.resume();
            continue;
          }

          const originalFilename = basename(part.filename);
          const safeFilename = originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
          const ext = extname(safeFilename).toLowerCase().replace('.', '');

          const allowedTypes = assignment.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'];
          if (!allowedTypes.includes(ext)) {
            part.file.resume();
            return reply.status(400).send({
              code: 'INVALID_FILE_TYPE',
              message: `File type .${ext} is not allowed. Allowed: ${allowedTypes.join(', ')}`,
            });
          }

          const maxBytes = assignment.maxFileSizeMb * 1024 * 1024;
          const storageKey = `assignments/${tenant.slug}/${assignment.id}/${submissionId}/${safeFilename}`;

          let bytesWritten = 0;
          try {
            const result = await storage.saveMultipartFile({
              fileData: part,
              key: storageKey,
              ext,
              maxBytes,
              maxSizeLabel: `${assignment.maxFileSizeMb}MB`,
              contentType: part.mimetype || 'application/octet-stream',
            });
            bytesWritten = result.bytesWritten;
          } catch (err) {
            if (err instanceof UploadValidationError) {
              return reply.status(400).send({
                code: err.code,
                message: err.message,
              });
            }
            throw err;
          }

          attachmentUrl = `/api/v1/t/${tenantSlug}/assignments/${assignment.id}/submissions/${submissionId}/download`;
          attachmentFilename = originalFilename;
          attachmentMimeType = part.mimetype || 'application/octet-stream';
          attachmentSizeBytes = bytesWritten;
        }
      } else {
        const parsedBody = SubmitAssignmentSchema.safeParse(request.body);
        if (!parsedBody.success) {
          return reply.status(400).send({
            code: 'VALIDATION_ERROR',
            message: parsedBody.error.errors[0]?.message || 'Invalid submission payload',
          });
        }
        submissionText = parsedBody.data.submissionText ?? null;
      }

      if (submissionText !== null) {
        if (submissionText.length > 25000) {
          return reply.status(400).send({
            code: 'VALIDATION_ERROR',
            message: 'Submission text cannot exceed 25,000 characters',
          });
        }
        submissionText = submissionText.trim() || null;
      }

      if (submissionText && !assignment.allowTextSubmissions) {
        return reply.status(400).send({
          code: 'TEXT_SUBMISSIONS_DISABLED',
          message: 'Text submissions are not enabled for this assignment',
        });
      }

      if (!submissionText && !attachmentUrl) {
        return reply.status(400).send({
          code: 'EMPTY_SUBMISSION',
          message: 'Submission must contain either text notes or a file attachment',
        });
      }

      const nextAttemptNumber = (existingSubmissions[0]?.attemptNumber ?? 0) + 1;

      const [newSubmission] = await db
        .insert(assignmentSubmissions)
        .values({
          id: submissionId,
          tenantId: tenant.id,
          assignmentId: assignment.id,
          enrollmentId: enrollment.id,
          learnerMembershipId: membership.id,
          attemptNumber: nextAttemptNumber,
          submissionText,
          attachmentUrl,
          attachmentFilename,
          attachmentMimeType,
          attachmentSizeBytes,
          status: 'SUBMITTED',
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_SUBMITTED',
        entityType: 'assignment_submission',
        entityId: newSubmission.id,
        metadata: {
          assignmentId: assignment.id,
          attemptNumber: nextAttemptNumber,
        },
      });

      return reply.status(201).send({
        id: newSubmission.id,
        tenantId: newSubmission.tenantId,
        assignmentId: newSubmission.assignmentId,
        enrollmentId: newSubmission.enrollmentId,
        learnerMembershipId: newSubmission.learnerMembershipId,
        learnerName: user.name || 'Learner',
        learnerEmail: user.email,
        attemptNumber: newSubmission.attemptNumber,
        submissionText: newSubmission.submissionText,
        attachmentUrl: newSubmission.attachmentUrl,
        attachmentFilename: newSubmission.attachmentFilename,
        attachmentMimeType: newSubmission.attachmentMimeType,
        attachmentSizeBytes: newSubmission.attachmentSizeBytes,
        status: newSubmission.status as AssignmentSubmissionStatus,
        gradePoints: newSubmission.gradePoints,
        gradePercentage: newSubmission.gradePercentage,
        passed: newSubmission.passed,
        feedback: newSubmission.feedback,
        gradedByMembershipId: newSubmission.gradedByMembershipId,
        gradedByName: null,
        gradedAt: null,
        submittedAt: newSubmission.submittedAt.toISOString(),
        updatedAt: newSubmission.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 7. Get Submissions Queue for Assignment (Instructor view)
   * GET /t/:tenantSlug/assignments/:assignmentId/submissions
   */
  app.get(
    '/t/:tenantSlug/assignments/:assignmentId/submissions',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'List submissions for assignment grading',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
        }),
        response: {
          200: z.array(AssignmentSubmissionResponseSchema),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { assignmentId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      if (!canManageAssignment(membership, pair.assignment, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to view submissions for this assignment',
        });
      }

      const rows = await db
        .select({
          sub: assignmentSubmissions,
          learnerUser: users,
        })
        .from(assignmentSubmissions)
        .innerJoin(
          tenantMemberships,
          and(
            eq(tenantMemberships.id, assignmentSubmissions.learnerMembershipId),
            eq(tenantMemberships.organizationId, tenant.id),
          ),
        )
        .innerJoin(users, eq(users.id, tenantMemberships.userId))
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.assignmentId, assignmentId),
          ),
        )
        .orderBy(desc(assignmentSubmissions.submittedAt));

      return reply.status(200).send(
        rows.map(({ sub, learnerUser }) => ({
          id: sub.id,
          tenantId: sub.tenantId,
          assignmentId: sub.assignmentId,
          enrollmentId: sub.enrollmentId,
          learnerMembershipId: sub.learnerMembershipId,
          learnerName: learnerUser.name || 'Learner',
          learnerEmail: learnerUser.email,
          attemptNumber: sub.attemptNumber,
          submissionText: sub.submissionText,
          attachmentUrl: sub.attachmentUrl,
          attachmentFilename: sub.attachmentFilename,
          attachmentMimeType: sub.attachmentMimeType,
          attachmentSizeBytes: sub.attachmentSizeBytes,
          status: sub.status as AssignmentSubmissionStatus,
          gradePoints: sub.gradePoints,
          gradePercentage: sub.gradePercentage,
          passed: sub.passed,
          feedback: sub.feedback,
          gradedByMembershipId: sub.gradedByMembershipId,
          gradedByName: null,
          gradedAt: sub.gradedAt ? sub.gradedAt.toISOString() : null,
          submittedAt: sub.submittedAt.toISOString(),
          updatedAt: sub.updatedAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 8. Grade Student Submission
   * POST /t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/grade
   */
  app.post(
    '/t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/grade',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Grade assignment submission and provide feedback',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
          submissionId: z.string(),
        }),
        body: GradeAssignmentSubmissionSchema,
        response: {
          200: AssignmentSubmissionResponseSchema,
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
      const { assignmentId, submissionId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
        submissionId: string;
      };
      const { gradePoints, feedback } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      if (!canGradeSubmission(membership, pair.assignment, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to grade this assignment',
        });
      }

      const [submission] = await db
        .select()
        .from(assignmentSubmissions)
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.id, submissionId),
            eq(assignmentSubmissions.assignmentId, pair.assignment.id),
          ),
        )
        .limit(1);

      if (!submission) {
        return reply.status(404).send({
          code: 'SUBMISSION_NOT_FOUND',
          message: 'Submission not found in this organization',
        });
      }

      if (gradePoints > pair.assignment.maxPoints) {
        return reply.status(400).send({
          code: 'GRADE_EXCEEDS_MAX',
          message: `Grade points (${gradePoints}) cannot exceed max points (${pair.assignment.maxPoints})`,
        });
      }

      const gradePercentage = Math.round((gradePoints / pair.assignment.maxPoints) * 100);
      const passed = gradePoints >= pair.assignment.passingPoints;
      const now = new Date();

      const [updated] = await db
        .update(assignmentSubmissions)
        .set({
          gradePoints,
          gradePercentage,
          passed,
          feedback,
          status: 'GRADED',
          gradedByMembershipId: membership.id,
          gradedAt: now,
          updatedAt: now,
        })
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.id, submissionId),
          ),
        )
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_GRADED',
        entityType: 'assignment_submission',
        entityId: updated.id,
        metadata: {
          gradePoints,
          gradePercentage,
          passed,
        },
      });

      const learnerIdentity = await findLearnerIdentity(tenant.id, updated.learnerMembershipId);

      // Dispatch notification to learner
      try {
        if (learnerIdentity.userId) {
          await notifyAssignmentGraded({
            learnerUserId: learnerIdentity.userId,
            assignmentTitle: pair.assignment.title,
            assignmentId: pair.assignment.id,
            courseId: pair.assignment.courseId,
            score: updated.gradePoints ?? 0,
            maxScore: pair.assignment.maxPoints,
            orgSlug: tenant.slug,
            tenantId: tenant.id,
            logger: request.log,
          });
        }
      } catch (notifyErr) {
        request.log.warn({ err: notifyErr }, 'Failed to dispatch assignment graded notification');
      }

      return reply.status(200).send({
        id: updated.id,
        tenantId: updated.tenantId,
        assignmentId: updated.assignmentId,
        enrollmentId: updated.enrollmentId,
        learnerMembershipId: updated.learnerMembershipId,
        learnerName: learnerIdentity.name,
        learnerEmail: learnerIdentity.email,
        attemptNumber: updated.attemptNumber,
        submissionText: updated.submissionText,
        attachmentUrl: updated.attachmentUrl,
        attachmentFilename: updated.attachmentFilename,
        attachmentMimeType: updated.attachmentMimeType,
        attachmentSizeBytes: updated.attachmentSizeBytes,
        status: updated.status as AssignmentSubmissionStatus,
        gradePoints: updated.gradePoints,
        gradePercentage: updated.gradePercentage,
        passed: updated.passed,
        feedback: updated.feedback,
        gradedByMembershipId: updated.gradedByMembershipId,
        gradedByName: user.name || 'Instructor',
        gradedAt: updated.gradedAt ? updated.gradedAt.toISOString() : null,
        submittedAt: updated.submittedAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 9. Request Student Resubmission
   * POST /t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/request-resubmission
   */
  app.post(
    '/t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/request-resubmission',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
      schema: {
        summary: 'Request student resubmission with feedback notes',
        tags: ['Assignments'],
        params: z.object({
          tenantSlug: z.string(),
          assignmentId: z.string(),
          submissionId: z.string(),
        }),
        body: RequestResubmissionSchema,
        response: {
          200: AssignmentSubmissionResponseSchema,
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
      const { assignmentId, submissionId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
        submissionId: string;
      };
      const { feedback } = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      if (!canGradeSubmission(membership, pair.assignment, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to manage this assignment',
        });
      }

      const [submission] = await db
        .select()
        .from(assignmentSubmissions)
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.id, submissionId),
            eq(assignmentSubmissions.assignmentId, pair.assignment.id),
          ),
        )
        .limit(1);

      if (!submission) {
        return reply.status(404).send({
          code: 'SUBMISSION_NOT_FOUND',
          message: 'Submission not found in this organization',
        });
      }

      const now = new Date();
      const [updated] = await db
        .update(assignmentSubmissions)
        .set({
          status: 'RESUBMISSION_REQUESTED',
          feedback,
          gradedByMembershipId: membership.id,
          updatedAt: now,
        })
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.id, submissionId),
          ),
        )
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'ASSIGNMENT_RESUBMISSION_REQUESTED',
        entityType: 'assignment_submission',
        entityId: updated.id,
        metadata: { feedback },
      });

      const learnerIdentity = await findLearnerIdentity(tenant.id, updated.learnerMembershipId);

      return reply.status(200).send({
        id: updated.id,
        tenantId: updated.tenantId,
        assignmentId: updated.assignmentId,
        enrollmentId: updated.enrollmentId,
        learnerMembershipId: updated.learnerMembershipId,
        learnerName: learnerIdentity.name,
        learnerEmail: learnerIdentity.email,
        attemptNumber: updated.attemptNumber,
        submissionText: updated.submissionText,
        attachmentUrl: updated.attachmentUrl,
        attachmentFilename: updated.attachmentFilename,
        attachmentMimeType: updated.attachmentMimeType,
        attachmentSizeBytes: updated.attachmentSizeBytes,
        status: updated.status as AssignmentSubmissionStatus,
        gradePoints: updated.gradePoints,
        gradePercentage: updated.gradePercentage,
        passed: updated.passed,
        feedback: updated.feedback,
        gradedByMembershipId: updated.gradedByMembershipId,
        gradedByName: user.name || 'Instructor',
        gradedAt: updated.gradedAt ? updated.gradedAt.toISOString() : null,
        submittedAt: updated.submittedAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      });
    },
  );

  /**
   * 10. Secure Stream Download for Submitted Attachment
   * GET /t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/download
   */
  app.get(
    '/t/:tenantSlug/assignments/:assignmentId/submissions/:submissionId/download',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('assignments')],
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { assignmentId, submissionId } = request.params as {
        tenantSlug: string;
        assignmentId: string;
        submissionId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantAssignment(tenant.id, assignmentId);
      if (!pair) {
        return reply.status(404).send({
          code: 'ASSIGNMENT_NOT_FOUND',
          message: 'Assignment not found in this organization',
        });
      }

      const [submission] = await db
        .select()
        .from(assignmentSubmissions)
        .where(
          and(
            eq(assignmentSubmissions.tenantId, tenant.id),
            eq(assignmentSubmissions.id, submissionId),
            eq(assignmentSubmissions.assignmentId, assignmentId),
          ),
        )
        .limit(1);

      if (!submission || !submission.attachmentFilename) {
        return reply.status(404).send({
          code: 'FILE_NOT_FOUND',
          message: 'Attachment not found for this submission',
        });
      }

      // Check download permission: must be the submitter or an authorized instructor/admin
      const isSubmitter = submission.learnerMembershipId === membership.id;
      const isInstructorOrAdmin = canManageAssignment(membership, pair.assignment, pair.course);

      if (!isSubmitter && !isInstructorOrAdmin) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to download this submission attachment',
        });
      }

      const safeFilename = submission.attachmentFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageKey = `assignments/${tenant.slug}/${pair.assignment.id}/${submission.id}/${safeFilename}`;

      const target = await storage.getDownloadTarget({
        key: storageKey,
        filename: submission.attachmentFilename,
        contentType: submission.attachmentMimeType || 'application/octet-stream',
      });

      if (!target) {
        return reply.status(404).send({
          code: 'FILE_NOT_FOUND',
          message: 'Physical file not found on storage',
        });
      }

      if (target.kind === 'redirect') {
        return reply.redirect(target.url);
      }

      const headerSafeFilename = submission.attachmentFilename.replace(/["\r\n\\]/g, '_');
      return reply
        .header('Content-Type', submission.attachmentMimeType || 'application/octet-stream')
        .header(
          'Content-Disposition',
          `attachment; filename="${headerSafeFilename}"; filename*=UTF-8''${encodeURIComponent(submission.attachmentFilename)}`,
        )
        .send(target.stream);
    },
  );
};
