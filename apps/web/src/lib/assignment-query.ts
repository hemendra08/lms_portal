import { apiFetch } from '@/lib/api-client';
import type {
  AssignmentDetailResponse,
  AssignmentResponse,
  AssignmentSubmissionResponse,
  CreateAssignmentInput,
  GradeAssignmentSubmissionInput,
  RequestResubmissionInput,
  UpdateAssignmentInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const ASSIGNMENT_QUERY_KEYS = {
  courseList: (tenantSlug: string, courseId: string) =>
    ['assignments', tenantSlug, courseId] as const,
  detail: (tenantSlug: string, assignmentId: string) =>
    ['assignment', tenantSlug, assignmentId] as const,
  submissions: (tenantSlug: string, assignmentId: string) =>
    ['assignment-submissions', tenantSlug, assignmentId] as const,
};

/**
 * Fetch course assignments list
 */
export function useCourseAssignments(tenantSlug: string, courseId: string) {
  return useQuery<AssignmentResponse[]>({
    queryKey: ASSIGNMENT_QUERY_KEYS.courseList(tenantSlug, courseId),
    queryFn: async () => {
      return apiFetch<AssignmentResponse[]>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/assignments`,
      );
    },
    enabled: Boolean(tenantSlug && courseId),
  });
}

/**
 * Fetch detailed assignment with student's active submission
 */
export function useAssignmentDetail(tenantSlug: string, assignmentId: string) {
  return useQuery<AssignmentDetailResponse>({
    queryKey: ASSIGNMENT_QUERY_KEYS.detail(tenantSlug, assignmentId),
    queryFn: async () => {
      return apiFetch<AssignmentDetailResponse>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}`,
      );
    },
    enabled: Boolean(tenantSlug && assignmentId),
  });
}

/**
 * Fetch instructor submissions queue for grading
 */
export function useAssignmentSubmissions(
  tenantSlug: string,
  assignmentId: string,
  enabled = true,
) {
  return useQuery<AssignmentSubmissionResponse[]>({
    queryKey: ASSIGNMENT_QUERY_KEYS.submissions(tenantSlug, assignmentId),
    queryFn: async () => {
      return apiFetch<AssignmentSubmissionResponse[]>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}/submissions`,
      );
    },
    enabled: Boolean(tenantSlug && assignmentId) && enabled,
  });
}

/**
 * Create a new assignment
 */
export function useCreateAssignment(tenantSlug: string, courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CreateAssignmentInput) => {
      return apiFetch<AssignmentResponse>(
        `/api/v1/t/${tenantSlug}/courses/${courseId}/assignments`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.courseList(tenantSlug, courseId),
      });
    },
  });
}

/**
 * Update an existing assignment (Edit or status toggle)
 */
export function useUpdateAssignment(
  tenantSlug: string,
  assignmentId: string,
  courseId?: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: UpdateAssignmentInput) => {
      return apiFetch<AssignmentResponse>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.detail(tenantSlug, assignmentId),
      });
      if (courseId) {
        queryClient.invalidateQueries({
          queryKey: ASSIGNMENT_QUERY_KEYS.courseList(tenantSlug, courseId),
        });
      }
    },
  });
}

/**
 * Submit an assignment solution (Text or multipart file upload)
 */
export function useSubmitAssignment(tenantSlug: string, assignmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: { text?: string | undefined; file?: File | undefined }) => {
      if (data.file) {
        const formData = new FormData();
        formData.append('file', data.file);
        if (data.text) {
          formData.append('submissionText', data.text);
        }
        const res = await fetch(
          `/api/v1/t/${tenantSlug}/assignments/${assignmentId}/submissions`,
          {
            method: 'POST',
            body: formData,
            credentials: 'include',
          },
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.message || 'Failed to submit assignment file');
        }
        return res.json() as Promise<AssignmentSubmissionResponse>;
      }

      return apiFetch<AssignmentSubmissionResponse>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}/submissions`,
        {
          method: 'POST',
          body: JSON.stringify({ submissionText: data.text }),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.detail(tenantSlug, assignmentId),
      });
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.submissions(tenantSlug, assignmentId),
      });
    },
  });
}

/**
 * Instructor grades submission
 */
export function useGradeSubmission(tenantSlug: string, assignmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      submissionId,
      ...payload
    }: GradeAssignmentSubmissionInput & { submissionId: string }) => {
      return apiFetch<AssignmentSubmissionResponse>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}/submissions/${submissionId}/grade`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.submissions(tenantSlug, assignmentId),
      });
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.detail(tenantSlug, assignmentId),
      });
    },
  });
}

/**
 * Instructor requests student resubmission
 */
export function useRequestResubmission(tenantSlug: string, assignmentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      submissionId,
      ...payload
    }: RequestResubmissionInput & { submissionId: string }) => {
      return apiFetch<AssignmentSubmissionResponse>(
        `/api/v1/t/${tenantSlug}/assignments/${assignmentId}/submissions/${submissionId}/request-resubmission`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.submissions(tenantSlug, assignmentId),
      });
      queryClient.invalidateQueries({
        queryKey: ASSIGNMENT_QUERY_KEYS.detail(tenantSlug, assignmentId),
      });
    },
  });
}
