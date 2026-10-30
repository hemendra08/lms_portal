import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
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
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context';
import { validateFileMagicBytes } from '../../../utils/file-signature';
import { notifyAssignmentGraded } from '../../notifications/services/notification-service';
import { requireTenantFeature } from '../../tenancy/policies/features';
import { logAuditEvent } from '../../tenancy/services/audit';
import {
  canCreateAssignment,
  canGradeSubmission,
  canManageAssignment,
  canSubmitAssignment,
  canViewAssignment,
} from '../policies/assignment-policy';

const UPLOAD_ROOT_DIR = resolve(process.cwd(), 'uploads', 'assignments');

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

      const [course] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)))
        .limit(1);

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

      const [course] = await db
        .select()
        .from(courses)
        .where(and(eq(courses.tenantId, tenant.id), eq(courses.id, courseId)))
        .limit(1);

      if (!course) {
        return reply.status(404).send({
          code: 'COURSE_NOT_FOUND',
          message: 'Course not found in this organization',
        });
      }

      const isInstructorOrAdmin = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(membership.role);

      const queryConditions = [
        eq(assignments.tenantId, tenant.id),
        eq(assignments.courseId, courseId),
      ];

      if (!isInstructorOrAdmin) {
        // Learner must be actively enrolled
        const [enrollment] = await db
          .select()
          .from(courseEnrollments)
          .where(
            and(
              eq(courseEnrollments.tenantId, tenant.id),
              eq(courseEnrollments.courseId, courseId),
              eq(courseEnrollments.learnerMembershipId, membership.id),
            ),
          )
          .limit(1);

        if (!enrollment || enrollment.status !== 'ACTIVE') {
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

      const [updated] = await db
        .update(assignments)
        .set({
          title: body.title ?? pair.assignment.title,
          instructions: body.instructions ?? pair.assignment.instructions,
          moduleId: body.moduleId !== undefined ? body.moduleId : pair.assignment.moduleId,
          maxPoints: body.maxPoints ?? pair.assignment.maxPoints,
          passingPoints: body.passingPoints ?? pair.assignment.passingPoints,
          dueDate:
            body.dueDate !== undefined
              ? body.dueDate
                ? new Date(body.dueDate)
                : null
              : pair.assignment.dueDate,
          allowedAttempts: body.allowedAttempts ?? pair.assignment.allowedAttempts,
          allowFileUploads: body.allowFileUploads ?? pair.assignment.allowFileUploads,
          allowTextSubmissions: body.allowTextSubmissions ?? pair.assignment.allowTextSubmissions,
          maxFileSizeMb: body.maxFileSizeMb ?? pair.assignment.maxFileSizeMb,
          allowedFileTypes: body.allowedFileTypes ?? pair.assignment.allowedFileTypes,
          status: body.status ?? pair.assignment.status,
          updatedAt: new Date(),
        })
        .where(and(eq(assignments.tenantId, tenant.id), eq(assignments.id, assignmentId)))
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

      if (!enrollment || enrollment.status !== 'ACTIVE') {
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

      // Check if multipart file upload
      if (request.isMultipart()) {
        const fileData = await request.file();
        if (fileData) {
          const originalFilename = basename(fileData.filename);
          const safeFilename = originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
          const ext = extname(safeFilename).toLowerCase().replace('.', '');

          const allowedTypes = assignment.allowedFileTypes ?? ['pdf', 'docx', 'zip', 'txt'];
          if (!allowedTypes.includes(ext)) {
            return reply.status(400).send({
              code: 'INVALID_FILE_TYPE',
              message: `File type .${ext} is not allowed. Allowed: ${allowedTypes.join(', ')}`,
            });
          }

          const buffer = await fileData.toBuffer();

          // Validate file signature / magic bytes (SEC-004)
          if (!validateFileMagicBytes(buffer, ext)) {
            return reply.status(400).send({
              code: 'INVALID_FILE_SIGNATURE',
              message: `File content does not match the expected magic byte signature for extension .${ext}`,
            });
          }

          const maxBytes = assignment.maxFileSizeMb * 1024 * 1024;
          if (buffer.length > maxBytes) {
            return reply.status(400).send({
              code: 'FILE_TOO_LARGE',
              message: `File exceeds maximum allowed size of ${assignment.maxFileSizeMb}MB`,
            });
          }

          const tenantUploadDir = join(UPLOAD_ROOT_DIR, tenant.slug, assignment.id, submissionId);
          await mkdir(tenantUploadDir, { recursive: true });
          const localFilePath = join(tenantUploadDir, safeFilename);
          await writeFile(localFilePath, buffer);

          attachmentUrl = `/api/v1/t/${tenantSlug}/assignments/${assignment.id}/submissions/${submissionId}/download`;
          attachmentFilename = originalFilename;
          attachmentMimeType = fileData.mimetype || 'application/octet-stream';
          attachmentSizeBytes = buffer.length;

          if (fileData.fields.submissionText) {
            submissionText = (fileData.fields.submissionText as { value: string }).value;
          }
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
        attachmentUrl = parsedBody.data.attachmentUrl ?? null;
        attachmentFilename = parsedBody.data.attachmentFilename ?? null;
        attachmentMimeType = parsedBody.data.attachmentMimeType ?? null;
        attachmentSizeBytes = parsedBody.data.attachmentSizeBytes ?? null;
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
            eq(assignmentSubmissions.assignmentId, assignmentId),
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

      // Dispatch notification to learner
      try {
        const [learnerMem] = await db
          .select({ userId: tenantMemberships.userId })
          .from(tenantMemberships)
          .where(
            and(
              eq(tenantMemberships.id, updated.learnerMembershipId),
              eq(tenantMemberships.organizationId, tenant.id),
            ),
          )
          .limit(1);

        if (learnerMem?.userId) {
          await notifyAssignmentGraded({
            learnerUserId: learnerMem.userId,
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
        learnerName: 'Learner',
        learnerEmail: '',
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
            eq(assignmentSubmissions.assignmentId, assignmentId),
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

      return reply.status(200).send({
        id: updated.id,
        tenantId: updated.tenantId,
        assignmentId: updated.assignmentId,
        enrollmentId: updated.enrollmentId,
        learnerMembershipId: updated.learnerMembershipId,
        learnerName: 'Learner',
        learnerEmail: '',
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
      const localFilePath = join(
        UPLOAD_ROOT_DIR,
        tenant.slug,
        pair.assignment.id,
        submission.id,
        safeFilename,
      );

      if (!existsSync(localFilePath)) {
        return reply.status(404).send({
          code: 'FILE_NOT_FOUND',
          message: 'Physical file not found on server storage',
        });
      }

      const stream = createReadStream(localFilePath);
      return reply
        .header('Content-Type', submission.attachmentMimeType || 'application/octet-stream')
        .header('Content-Disposition', `attachment; filename="${submission.attachmentFilename}"`)
        .send(stream);
    },
  );
};
