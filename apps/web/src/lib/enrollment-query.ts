import { apiFetch } from '@/lib/api-client';
import type {
  AssignEnrollmentInput,
  DropEnrollmentInput,
  EnrollmentFilterQuery,
  EnrollmentHistoryEntry,
  EnrollmentResponse,
  EnrollmentRosterResponse,
  UpdateEnrollmentStatusInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const ENROLLMENT_QUERY_KEYS = {
  myLearning: (tenantSlug: string, filters?: EnrollmentFilterQuery) =>
    ['my-learning', tenantSlug, filters] as const,
  myEnrollment: (tenantSlug: string, courseId: string) =>
    ['my-enrollment', tenantSlug, courseId] as const,
  roster: (tenantSlug: string, courseId: string, filters?: EnrollmentFilterQuery) =>
    ['roster', tenantSlug, courseId, filters] as const,
  history: (tenantSlug: string, courseId: string, enrollmentId: string) =>
    ['enrollment-history', tenantSlug, courseId, enrollmentId] as const,
};

/**
 * Fetch current user's enrollments in this tenant
 */
export function useMyLearning(tenantSlug: string, filters?: EnrollmentFilterQuery) {
  return useQuery<EnrollmentResponse[]>({
    queryKey: ENROLLMENT_QUERY_KEYS.myLearning(tenantSlug, filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.search) params.append('search', filters.search);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiFetch<EnrollmentResponse[]>(`/api/v1/t/${tenantSlug}/my-learning${qs}`);
    },
    enabled: Boolean(tenantSlug),
  });
}

/**
 * Fetch current user's enrollment for a specific course
 */
export function useMyEnrollment(tenantSlug: string, courseId: string) {
  return useQuery<EnrollmentResponse | null>({
    queryKey: ENROLLMENT_QUERY_KEYS.myEnrollment(tenantSlug, courseId),
    queryFn: async () => {
      return apiFetch<EnrollmentResponse | null>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/my-enrollment`,
      );
    },
    enabled: Boolean(tenantSlug && courseId),
  });
}

/**
 * Fetch course roster (Instructors and Admins)
 */
export function useCourseRoster(
  tenantSlug: string,
  courseId: string,
  filters?: EnrollmentFilterQuery,
) {
  return useQuery<EnrollmentRosterResponse>({
    queryKey: ENROLLMENT_QUERY_KEYS.roster(tenantSlug, courseId, filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.status) params.append('status', filters.status);
      if (filters?.search) params.append('search', filters.search);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiFetch<EnrollmentRosterResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/roster${qs}`,
      );
    },
    enabled: Boolean(tenantSlug && courseId),
  });
}

/**
 * Self-enroll in course
 */
export function useSelfEnroll(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      return apiFetch<EnrollmentResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/enroll`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-enrollment', tenantSlug, courseId],
      });
      queryClient.invalidateQueries({
        queryKey: ['my-learning', tenantSlug],
      });
      queryClient.invalidateQueries({
        queryKey: ['roster', tenantSlug, courseId],
      });
    },
  });
}

/**
 * Assign a student to course (Instructor / Admin)
 */
export function useAssignEnrollment(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: AssignEnrollmentInput) => {
      return apiFetch<EnrollmentResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/assign`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['roster', tenantSlug, courseId],
      });
    },
  });
}

/**
 * Drop enrollment (Learner or Instructor/Admin)
 */
export function useDropEnrollment(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enrollmentId,
      data,
    }: {
      enrollmentId: string;
      data: DropEnrollmentInput;
    }) => {
      return apiFetch<EnrollmentResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/enrollments/${enrollmentId}/drop`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['my-enrollment', tenantSlug, courseId],
      });
      queryClient.invalidateQueries({
        queryKey: ['my-learning', tenantSlug],
      });
      queryClient.invalidateQueries({
        queryKey: ['roster', tenantSlug, courseId],
      });
    },
  });
}

/**
 * Update enrollment status (Instructor/Admin)
 */
export function useUpdateEnrollmentStatus(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      enrollmentId,
      data,
    }: {
      enrollmentId: string;
      data: UpdateEnrollmentStatusInput;
    }) => {
      return apiFetch<EnrollmentResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/enrollments/${enrollmentId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify(data),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['roster', tenantSlug, courseId],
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
 * Delete enrollment record (Instructor/Admin)
 */
export function useDeleteEnrollment(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (enrollmentId: string) => {
      return apiFetch<null>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/enrollments/${enrollmentId}`,
        {
          method: 'DELETE',
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['roster', tenantSlug, courseId],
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
 * Fetch enrollment history timeline
 */
export function useEnrollmentHistory(
  tenantSlug: string,
  courseId: string,
  enrollmentId: string | null,
) {
  return useQuery<EnrollmentHistoryEntry[]>({
    queryKey: ENROLLMENT_QUERY_KEYS.history(tenantSlug, courseId, enrollmentId || ''),
    queryFn: async () => {
      if (!enrollmentId) return [];
      return apiFetch<EnrollmentHistoryEntry[]>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/enrollments/${enrollmentId}/history`,
      );
    },
    enabled: Boolean(tenantSlug && courseId && enrollmentId),
  });
}
