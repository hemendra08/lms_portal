'use client';

import { ApiError, apiFetch } from '@/lib/api-client';
import type {
  CoursePlayerResponse,
  CourseProgressResponse,
  LearningHistoryEntry,
  LessonProgressResponse,
  RecordLessonAccessResponse,
  StudentProgressDetailResponse,
  ToggleLessonProgressInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const PROGRESS_QUERY_KEYS = {
  player: (tenantSlug: string, courseId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'player'] as const,
  progress: (tenantSlug: string, courseId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'progress'] as const,
  history: (tenantSlug: string, courseId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'progress', 'history'] as const,
  studentProgress: (tenantSlug: string, courseId: string, enrollmentId: string) =>
    ['tenant', tenantSlug, 'courses', courseId, 'enrollments', enrollmentId, 'progress'] as const,
};

/**
 * Fetch authenticated student learning player data (curriculum with completion status)
 */
export function useCoursePlayer(tenantSlug: string, courseId: string) {
  return useQuery<CoursePlayerResponse>({
    queryKey: PROGRESS_QUERY_KEYS.player(tenantSlug, courseId),
    queryFn: () =>
      apiFetch<CoursePlayerResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/player`),
    enabled: Boolean(tenantSlug && courseId),
    retry: (failureCount, error: unknown) => {
      const status =
        error instanceof ApiError
          ? error.status
          : typeof error === 'object' && error !== null && 'status' in error
            ? (error as { status?: number }).status
            : undefined;
      if (status === 403 || status === 404) {
        return false;
      }
      return failureCount < 2;
    },
  });
}

/**
 * Fetch student course progress summary
 */
export function useCourseProgress(tenantSlug: string, courseId: string) {
  return useQuery<CourseProgressResponse>({
    queryKey: PROGRESS_QUERY_KEYS.progress(tenantSlug, courseId),
    queryFn: () =>
      apiFetch<CourseProgressResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/progress`),
    enabled: Boolean(tenantSlug && courseId),
    retry: false,
  });
}

/**
 * Record lesson access for "Resume Learning" tracking
 */
export function useRecordLessonAccess(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (lessonId: string) =>
      apiFetch<RecordLessonAccessResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/access`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-learning', tenantSlug],
      });
      queryClient.invalidateQueries({
        queryKey: ['my-enrollment', tenantSlug, courseId],
      });
    },
  });
}

/**
 * Toggle individual lesson completion state
 */
export function useToggleLessonProgress(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      lessonId,
      data,
    }: {
      lessonId: string;
      data: ToggleLessonProgressInput;
    }) =>
      apiFetch<LessonProgressResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/lessons/${lessonId}/progress`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: PROGRESS_QUERY_KEYS.player(tenantSlug, courseId),
      });
      queryClient.invalidateQueries({
        queryKey: PROGRESS_QUERY_KEYS.progress(tenantSlug, courseId),
      });
      queryClient.invalidateQueries({
        queryKey: PROGRESS_QUERY_KEYS.history(tenantSlug, courseId),
      });
      queryClient.invalidateQueries({
        queryKey: ['my-learning', tenantSlug],
      });
      queryClient.invalidateQueries({
        queryKey: ['my-enrollment', tenantSlug, courseId],
      });
    },
  });
}

/**
 * Fetch student's learning activity timeline in this course
 */
export function useLearningHistory(tenantSlug: string, courseId: string) {
  return useQuery<LearningHistoryEntry[]>({
    queryKey: PROGRESS_QUERY_KEYS.history(tenantSlug, courseId),
    queryFn: () =>
      apiFetch<LearningHistoryEntry[]>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/progress/history`,
      ),
    enabled: Boolean(tenantSlug && courseId),
  });
}

/**
 * Fetch detailed student progress breakdown for Instructor / Admin view
 */
export function useStudentProgressDetail(
  tenantSlug: string,
  courseId: string,
  enrollmentId: string | null,
) {
  return useQuery<StudentProgressDetailResponse>({
    queryKey: PROGRESS_QUERY_KEYS.studentProgress(tenantSlug, courseId, enrollmentId || ''),
    queryFn: () =>
      apiFetch<StudentProgressDetailResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/enrollments/${enrollmentId}/progress`,
      ),
    enabled: Boolean(tenantSlug && courseId && enrollmentId),
  });
}
