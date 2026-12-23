import { randomUUID } from 'node:crypto';
import { basename, extname } from 'node:path';
import {
  type Course,
  type Lesson,
  type TenantMembership,
  contentResources,
  courseEnrollments,
  courses,
  db,
  lessons,
} from '@learnsphere/db';
import {
  ApiErrorResponseSchema,
  CreateResourceSchema,
  ResourceResponseSchema,
} from '@learnsphere/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { verifyTenantContext } from '../../../hooks/tenant-context.js';
import { storage } from '../../../utils/storage.js';
import { UploadValidationError } from '../../../utils/stream-upload.js';
import { requireTenantFeature } from '../../tenancy/policies/features.js';
import { logAuditEvent } from '../../tenancy/services/audit.js';
import { canEditCourse, canManageCurriculum, canViewLesson } from '../policies/course-policy.js';

export const resourceRoutes: FastifyPluginAsync = async (fastify) => {
  const app = fastify.withTypeProvider<ZodTypeProvider>();

  /**
   * Helper: Find course and lesson strictly scoped to tenant
   */
  async function findTenantCourseAndLesson(
    tenantId: string,
    courseId: string,
    lessonId: string,
  ): Promise<{ course: Course; lesson: Lesson } | null> {
    const [result] = await db
      .select({
        course: courses,
        lesson: lessons,
      })
      .from(courses)
      .innerJoin(lessons, and(eq(lessons.courseId, courses.id), eq(lessons.tenantId, tenantId)))
      .where(
        and(eq(courses.tenantId, tenantId), eq(courses.id, courseId), eq(lessons.id, lessonId)),
      )
      .limit(1);

    return result ?? null;
  }

  /**
   * Helper: Enforce enrollment (or authoring privileges) before returning lesson resources
   */
  async function canMemberAccessLesson(
    tenantId: string,
    membership: TenantMembership,
    course: Course,
    lessonStatus: string,
  ): Promise<boolean> {
    if (canEditCourse(membership, course)) {
      return true;
    }

    const [enrollment] = await db
      .select({ status: courseEnrollments.status })
      .from(courseEnrollments)
      .where(
        and(
          eq(courseEnrollments.tenantId, tenantId),
          eq(courseEnrollments.courseId, course.id),
          eq(courseEnrollments.learnerMembershipId, membership.id),
        ),
      )
      .limit(1);

    return canViewLesson(membership, course, lessonStatus, enrollment ?? null);
  }

  /**
   * 1. List Resources for a Lesson
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('resources')],
      schema: {
        summary: 'List resources and attachments for a lesson',
        tags: ['Resources'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        response: {
          200: z.array(ResourceResponseSchema),
          401: ApiErrorResponseSchema,
          403: ApiErrorResponseSchema,
          404: ApiErrorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantCourseAndLesson(tenant.id, courseId, lessonId);
      if (!pair) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Course or lesson not found in this organization',
        });
      }

      if (!(await canMemberAccessLesson(tenant.id, membership, pair.course, pair.lesson.status))) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be enrolled in this course to view resources for this lesson',
        });
      }

      const rows = await db
        .select()
        .from(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, pair.course.id),
            eq(contentResources.lessonId, pair.lesson.id),
          ),
        );

      return reply.status(200).send(
        rows.map((r) => ({
          id: r.id,
          courseId: r.courseId,
          lessonId: r.lessonId,
          title: r.title,
          resourceType: r.resourceType as 'URL_LINK' | 'FILE_ATTACHMENT',
          url: r.url,
          fileSizeBytes: r.fileSizeBytes,
          mimeType: r.mimeType,
          createdAt: r.createdAt.toISOString(),
        })),
      );
    },
  );

  /**
   * 2. Attach External Resource Link
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('resources')],
      schema: {
        summary: 'Attach an external URL resource to a lesson',
        tags: ['Resources'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
        }),
        body: CreateResourceSchema,
        response: {
          201: ResourceResponseSchema,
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
      const { courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };
      const body = request.body;

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantCourseAndLesson(tenant.id, courseId, lessonId);
      if (!pair) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Course or lesson not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to manage resources for this course',
        });
      }

      const resourceId = randomUUID();

      const [newResource] = await db
        .insert(contentResources)
        .values({
          id: resourceId,
          tenantId: tenant.id,
          courseId: pair.course.id,
          lessonId: pair.lesson.id,
          title: body.title,
          resourceType: body.resourceType,
          url: body.url,
          fileSizeBytes: body.fileSizeBytes ?? null,
          mimeType: body.mimeType ?? null,
        })
        .returning();

      await logAuditEvent({
        tenantId: tenant.id,
        actorUserId: user.id,
        action: 'LESSON_RESOURCE_CREATED',
        entityType: 'content_resource',
        entityId: newResource.id,
        metadata: {
          courseId: pair.course.id,
          lessonId: pair.lesson.id,
          title: newResource.title,
          resourceType: newResource.resourceType,
        },
      });

      return reply.status(201).send({
        id: newResource.id,
        courseId: newResource.courseId,
        lessonId: newResource.lessonId,
        title: newResource.title,
        resourceType: newResource.resourceType as 'URL_LINK' | 'FILE_ATTACHMENT',
        url: newResource.url,
        fileSizeBytes: newResource.fileSizeBytes,
        mimeType: newResource.mimeType,
        createdAt: newResource.createdAt.toISOString(),
      });
    },
  );

  /**
   * 3. Upload File Attachment to Local Development Storage
   */
  app.post(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources/upload',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('resources')],
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const user = request.user;
      const { tenantSlug, courseId, lessonId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
      };

      if (!tenant || !membership || !user) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantCourseAndLesson(tenant.id, courseId, lessonId);
      if (!pair) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Course or lesson not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to upload resources for this course',
        });
      }

      const fileData = await request.file();
      if (!fileData) {
        return reply.status(400).send({
          code: 'FILE_REQUIRED',
          message: 'No file provided in multipart request',
        });
      }

      const originalFilename = basename(fileData.filename);
      const safeFilename = originalFilename.replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = extname(safeFilename).toLowerCase();

      const ALLOWED_EXTENSIONS = [
        '.pdf',
        '.png',
        '.jpg',
        '.jpeg',
        '.webp',
        '.gif',
        '.mp4',
        '.webm',
        '.zip',
        '.txt',
        '.doc',
        '.docx',
      ];

      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        return reply.status(400).send({
          code: 'INVALID_FILE_TYPE',
          message: `File extension ${ext} is not allowed. Supported: ${ALLOWED_EXTENSIONS.join(', ')}`,
        });
      }

      const resourceId = randomUUID();
      const storageFilename = `${resourceId}-${safeFilename}`;
      const storageKey = `${tenant.slug}/${pair.lesson.id}/${storageFilename}`;

      let bytesWritten = 0;
      try {
        const result = await storage.saveMultipartFile({
          fileData,
          key: storageKey,
          ext,
          maxBytes: 25 * 1024 * 1024,
          maxSizeLabel: '25MB',
          contentType: fileData.mimetype || 'application/octet-stream',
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

      const downloadUrl = `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/resources/${resourceId}/download`;

      const [newResource] = await db
        .insert(contentResources)
        .values({
          id: resourceId,
          tenantId: tenant.id,
          courseId: pair.course.id,
          lessonId: pair.lesson.id,
          title: fileData.fields.title
            ? (fileData.fields.title as { value: string }).value
            : originalFilename,
          resourceType: 'FILE_ATTACHMENT',
          url: downloadUrl,
          storageFilename,
          fileSizeBytes: bytesWritten,
          mimeType: fileData.mimetype || 'application/octet-stream',
        })
        .returning();

      return reply.status(201).send({
        id: newResource.id,
        courseId: newResource.courseId,
        lessonId: newResource.lessonId,
        title: newResource.title,
        resourceType: newResource.resourceType as 'URL_LINK' | 'FILE_ATTACHMENT',
        url: newResource.url,
        fileSizeBytes: newResource.fileSizeBytes,
        mimeType: newResource.mimeType,
        createdAt: newResource.createdAt.toISOString(),
      });
    },
  );

  /**
   * 4. Secure File Download Stream
   */
  app.get(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources/:resourceId/download',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('resources')],
    },
    async (request, reply) => {
      const tenant = request.tenant;
      const membership = request.membership;
      const { courseId, lessonId, resourceId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
        resourceId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantCourseAndLesson(tenant.id, courseId, lessonId);
      if (!pair) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Course or lesson not found in this organization',
        });
      }

      if (!(await canMemberAccessLesson(tenant.id, membership, pair.course, pair.lesson.status))) {
        return reply.status(403).send({
          code: 'ENROLLMENT_REQUIRED',
          message: 'You must be enrolled in this course to access this resource',
        });
      }

      const [resource] = await db
        .select()
        .from(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, pair.course.id),
            eq(contentResources.lessonId, pair.lesson.id),
            eq(contentResources.id, resourceId),
          ),
        )
        .limit(1);

      if (!resource) {
        return reply.status(404).send({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resource not found in this lesson',
        });
      }

      let resolvedFilename = resource.storageFilename;
      if (!resolvedFilename) {
        request.log.warn(
          { resourceId: resource.id, tenantId: tenant.id },
          'Legacy resource missing storageFilename; falling back to title-based filename',
        );
        const safeFilename = resource.title.replace(/[^a-zA-Z0-9._-]/g, '_');
        resolvedFilename = `${resource.id}-${safeFilename}`;
      }

      if (resource.resourceType === 'URL_LINK') {
        return reply.redirect(resource.url);
      }

      const storageKey = `${tenant.slug}/${pair.lesson.id}/${resolvedFilename}`;
      const target = await storage.getDownloadTarget({
        key: storageKey,
        filename: resource.title,
        contentType: resource.mimeType || 'application/octet-stream',
      });

      if (!target) {
        return reply.status(404).send({
          code: 'FILE_NOT_FOUND',
          message: 'Physical file attachment is missing from storage',
        });
      }

      if (target.kind === 'redirect') {
        return reply.redirect(target.url);
      }

      reply.header('Content-Type', resource.mimeType || 'application/octet-stream');
      reply.header(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(resource.title)}"`,
      );

      return reply.send(target.stream);
    },
  );

  /**
   * 5. Delete Resource
   */
  app.delete(
    '/t/:tenantSlug/courses/:courseId/lessons/:lessonId/resources/:resourceId',
    {
      preHandler: [verifyTenantContext, requireTenantFeature('resources')],
      schema: {
        summary: 'Delete a lesson resource',
        tags: ['Resources'],
        params: z.object({
          tenantSlug: z.string(),
          courseId: z.string(),
          lessonId: z.string(),
          resourceId: z.string(),
        }),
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
      const { courseId, lessonId, resourceId } = request.params as {
        tenantSlug: string;
        courseId: string;
        lessonId: string;
        resourceId: string;
      };

      if (!tenant || !membership) {
        return reply.status(404).send({
          code: 'ORGANIZATION_NOT_FOUND',
          message: 'Organization not found',
        });
      }

      const pair = await findTenantCourseAndLesson(tenant.id, courseId, lessonId);
      if (!pair) {
        return reply.status(404).send({
          code: 'LESSON_NOT_FOUND',
          message: 'Course or lesson not found in this organization',
        });
      }

      if (!canManageCurriculum(membership, pair.course)) {
        return reply.status(403).send({
          code: 'FORBIDDEN',
          message: 'You do not have permission to delete resources for this course',
        });
      }

      const [resource] = await db
        .select()
        .from(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, pair.course.id),
            eq(contentResources.lessonId, pair.lesson.id),
            eq(contentResources.id, resourceId),
          ),
        )
        .limit(1);

      if (!resource) {
        return reply.status(404).send({
          code: 'RESOURCE_NOT_FOUND',
          message: 'Resource not found in this lesson',
        });
      }

      // If file attachment, clean up storage
      if (resource.resourceType === 'FILE_ATTACHMENT') {
        const safeFilename = resource.title.replace(/[^a-zA-Z0-9._-]/g, '_');
        const resolvedFilename = resource.storageFilename || `${resource.id}-${safeFilename}`;
        await storage.deleteFile(`${tenant.slug}/${pair.lesson.id}/${resolvedFilename}`);
      }

      await db
        .delete(contentResources)
        .where(
          and(
            eq(contentResources.tenantId, tenant.id),
            eq(contentResources.courseId, pair.course.id),
            eq(contentResources.lessonId, pair.lesson.id),
            eq(contentResources.id, resourceId),
          ),
        );

      return reply.status(204).send({});
    },
  );
};
