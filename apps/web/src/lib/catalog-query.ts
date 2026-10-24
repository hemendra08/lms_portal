'use client';

import { apiFetch } from '@/lib/api-client';
import type {
  CourseFilterQuery,
  CourseResponse,
  CreateCourseInput,
  UpdateCourseInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const CATALOG_QUERY_KEYS = {
  courses: (tenantSlug: string, filters?: CourseFilterQuery) =>
    ['tenant', tenantSlug, 'courses', filters || {}] as const,
  course: (tenantSlug: string, courseIdOrSlug: string) =>
    ['tenant', tenantSlug, 'courses', 'detail', courseIdOrSlug] as const,
};

/**
 * Fetch courses in organization with optional filtering
 */
export function useTenantCourses(tenantSlug: string, filters?: CourseFilterQuery) {
  const queryParams = new URLSearchParams();
  if (filters?.status) queryParams.set('status', filters.status);
  if (filters?.category) queryParams.set('category', filters.category);
  if (filters?.search) queryParams.set('search', filters.search);

  const queryStr = queryParams.toString() ? `?${queryParams.toString()}` : '';

  return useQuery({
    queryKey: CATALOG_QUERY_KEYS.courses(tenantSlug, filters),
    queryFn: () => apiFetch<CourseResponse[]>(`/api/v1/t/${tenantSlug}/courses${queryStr}`),
    enabled: Boolean(tenantSlug),
    retry: 1,
  });
}

/**
 * Fetch course details by ID or Slug
 */
export function useCourseDetails(tenantSlug: string, courseIdOrSlug: string) {
  return useQuery({
    queryKey: CATALOG_QUERY_KEYS.course(tenantSlug, courseIdOrSlug),
    queryFn: () =>
      apiFetch<CourseResponse>(`/api/v1/t/${tenantSlug}/courses/${courseIdOrSlug}`),
    enabled: Boolean(tenantSlug && courseIdOrSlug),
    retry: 1,
  });
}

/**
 * Create a new course
 */
export function useCreateCourse(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateCourseInput) =>
      apiFetch<CourseResponse>(`/api/v1/t/${tenantSlug}/courses`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['tenant', tenantSlug, 'courses'],
      });
    },
  });
}

/**
 * Update course details or publishing status
 */
export function useUpdateCourse(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateCourseInput) =>
      apiFetch<CourseResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({
        queryKey: ['tenant', tenantSlug, 'courses'],
      });
      queryClient.setQueryData(
        CATALOG_QUERY_KEYS.course(tenantSlug, courseId),
        updated,
      );
      if (updated.slug) {
        queryClient.setQueryData(
          CATALOG_QUERY_KEYS.course(tenantSlug, updated.slug),
          updated,
        );
      }
    },
  });
}

/**
 * Delete a course
 */
export function useDeleteCourse(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (courseId: string) =>
      apiFetch<{}>(`/api/v1/t/${tenantSlug}/courses/${courseId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['tenant', tenantSlug, 'courses'],
      });
    },
  });
}
