'use client';

import { apiFetch } from '@/lib/api-client';
import type {
  CourseCurriculumResponse,
  CreateLessonInput,
  CreateModuleInput,
  LessonDetailResponse,
  ModuleResponse,
  ReorderLessonsInput,
  ReorderModulesInput,
  UpdateLessonInput,
  UpdateModuleInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const CURRICULUM_QUERY_KEYS = {
  curriculum: (tenantSlug: string, courseId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'curriculum'] as const,
  lesson: (tenantSlug: string, courseId: string, lessonId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'lessons', lessonId] as const,
};

/**
 * Fetch full course curriculum outline (sections & lessons)
 */
export function useCourseCurriculum(tenantSlug: string, courseId: string) {
  return useQuery({
    queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
    queryFn: () =>
      apiFetch<CourseCurriculumResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/curriculum`),
    enabled: Boolean(tenantSlug && courseId),
    retry: 1,
  });
}

/**
 * Fetch individual lesson detail
 */
export function useLessonDetails(tenantSlug: string, courseId: string, lessonId: string | null) {
  return useQuery({
    queryKey: CURRICULUM_QUERY_KEYS.lesson(tenantSlug, courseId, lessonId || ''),
    queryFn: () =>
      apiFetch<LessonDetailResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}`,
      ),
    enabled: Boolean(tenantSlug && courseId && lessonId),
    retry: 1,
  });
}

/**
 * Add Section / Module
 */
export function useCreateModule(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateModuleInput) =>
      apiFetch<ModuleResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/modules`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Update Section / Module
 */
export function useUpdateModule(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ moduleId, data }: { moduleId: string; data: UpdateModuleInput }) =>
      apiFetch<ModuleResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/modules/${moduleId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Delete Section / Module
 */
export function useDeleteModule(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (moduleId: string) =>
      apiFetch<void>(`/api/v1/t/${tenantSlug}/courses/${courseId}/modules/${moduleId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Reorder Sections / Modules
 */
export function useReorderModules(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: ReorderModulesInput) =>
      apiFetch<{ success: boolean }>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/modules/reorder`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Add Lesson inside Section
 */
export function useCreateLesson(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ moduleId, data }: { moduleId: string; data: CreateLessonInput }) =>
      apiFetch<LessonDetailResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/modules/${moduleId}/lessons`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Update Lesson Content & Status
 */
export function useUpdateLesson(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ lessonId, data }: { lessonId: string; data: UpdateLessonInput }) =>
      apiFetch<LessonDetailResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: (updatedLesson) => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
      queryClient.setQueryData(
        CURRICULUM_QUERY_KEYS.lesson(tenantSlug, courseId, updatedLesson.id),
        updatedLesson,
      );
    },
  });
}

/**
 * Delete Lesson
 */
export function useDeleteLesson(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (lessonId: string) =>
      apiFetch<void>(`/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Reorder Lessons in Section
 */
export function useReorderLessons(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ moduleId, data }: { moduleId: string; data: ReorderLessonsInput }) =>
      apiFetch<{ success: boolean }>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/modules/${moduleId}/lessons/reorder`,
        {
          method: 'PUT',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: CURRICULUM_QUERY_KEYS.curriculum(tenantSlug, courseId),
      });
    },
  });
}
