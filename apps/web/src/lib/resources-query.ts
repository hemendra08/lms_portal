'use client';

import { apiFetch } from '@/lib/api-client';
import type { CreateResourceInput, ResourceResponse } from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CURRICULUM_QUERY_KEYS } from './curriculum-query';

export const RESOURCE_QUERY_KEYS = {
  resources: (tenantSlug: string, courseId: string, lessonId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'lessons', lessonId, 'resources'] as const,
};

/**
 * Fetch all resources and attachments for a lesson
 */
export function useLessonResources(
  tenantSlug: string,
  courseId: string,
  lessonId: string | null,
) {
  return useQuery({
    queryKey: RESOURCE_QUERY_KEYS.resources(tenantSlug, courseId, lessonId || ''),
    queryFn: () =>
      apiFetch<ResourceResponse[]>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/resources`,
      ),
    enabled: Boolean(tenantSlug && courseId && lessonId),
    retry: 1,
  });
}

/**
 * Add external resource link
 */
export function useCreateResource(tenantSlug: string, courseId: string, lessonId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateResourceInput) =>
      apiFetch<ResourceResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/resources`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: RESOURCE_QUERY_KEYS.resources(tenantSlug, courseId, lessonId),
      });
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.lesson(tenantSlug, courseId, lessonId),
      });
    },
  });
}

/**
 * Delete a resource
 */
export function useDeleteResource(tenantSlug: string, courseId: string, lessonId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (resourceId: string) =>
      apiFetch<void>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/resources/${resourceId}`,
        {
          method: 'DELETE',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: RESOURCE_QUERY_KEYS.resources(tenantSlug, courseId, lessonId),
      });
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.lesson(tenantSlug, courseId, lessonId),
      });
    },
  });
}

/**
 * Upload local file attachment
 */
export function useUploadResource(tenantSlug: string, courseId: string, lessonId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ file, title }: { file: File; title?: string }) => {
      const formData = new FormData();
      formData.append('file', file);
      if (title) formData.append('title', title);

      const res = await fetch(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/resources/upload`,
        {
          method: 'POST',
          body: formData,
        },
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || 'Failed to upload attachment');
      }

      return (await res.json()) as ResourceResponse;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: RESOURCE_QUERY_KEYS.resources(tenantSlug, courseId, lessonId),
      });
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.lesson(tenantSlug, courseId, lessonId),
      });
    },
  });
}
