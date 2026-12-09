import { apiFetch } from '@/lib/api-client';
import type {
  CreateQuizInput,
  CreateQuizQuestionInput,
  QuizAttemptDetailResponse,
  QuizAttemptResponse,
  QuizDetailResponse,
  QuizFilterQuery,
  QuizQuestionResponse,
  QuizResponse,
  ReorderQuizQuestionsInput,
  SaveQuizAnswerInput,
  UpdateQuizInput,
  UpdateQuizQuestionInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const QUIZ_QUERY_KEYS = {
  list: (tenantSlug: string, filters?: QuizFilterQuery) =>
    ['quizzes', tenantSlug, filters] as const,
  detail: (tenantSlug: string, quizId: string) => ['quiz', tenantSlug, quizId] as const,
  attempts: (tenantSlug: string, quizId: string) => ['quiz-attempts', tenantSlug, quizId] as const,
  attempt: (tenantSlug: string, quizId: string, attemptId: string) =>
    ['quiz-attempt', tenantSlug, quizId, attemptId] as const,
};

/**
 * Fetch list of quizzes in tenant
 */
export function useQuizzes(tenantSlug: string, filters?: QuizFilterQuery) {
  return useQuery<QuizResponse[]>({
    queryKey: QUIZ_QUERY_KEYS.list(tenantSlug, filters),
    queryFn: async () => {
      const params = new URLSearchParams();
      if (filters?.courseId) params.append('courseId', filters.courseId);
      if (filters?.lessonId) params.append('lessonId', filters.lessonId);
      if (filters?.status) params.append('status', filters.status);
      if (filters?.search) params.append('search', filters.search);
      const qs = params.toString() ? `?${params.toString()}` : '';
      return apiFetch<QuizResponse[]>(`/api/v1/t/${tenantSlug}/quizzes${qs}`);
    },
    enabled: Boolean(tenantSlug),
  });
}

/**
 * Fetch detailed quiz authoring view with questions & options
 */
export function useQuizDetail(tenantSlug: string, quizId: string) {
  return useQuery<QuizDetailResponse>({
    queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId),
    queryFn: async () => {
      return apiFetch<QuizDetailResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}`);
    },
    enabled: Boolean(tenantSlug && quizId),
  });
}

/**
 * Create a new quiz
 */
export function useCreateQuiz(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizResponse, Error, CreateQuizInput>({
    mutationFn: async (input) => {
      return apiFetch<QuizResponse>(`/api/v1/t/${tenantSlug}/quizzes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Update quiz metadata & settings
 */
export function useUpdateQuiz(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizResponse, Error, UpdateQuizInput>({
    mutationFn: async (input) => {
      return apiFetch<QuizResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
    },
  });
}

/**
 * Publish quiz
 */
export function usePublishQuiz(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizResponse, Error, void>({
    mutationFn: async () => {
      return apiFetch<QuizResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}/publish`, {
        method: 'POST',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
    },
  });
}

/**
 * Archive quiz
 */
export function useArchiveQuiz(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizResponse, Error, void>({
    mutationFn: async () => {
      return apiFetch<QuizResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}/archive`, {
        method: 'POST',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
    },
  });
}

/**
 * Delete quiz
 */
export function useDeleteQuiz(tenantSlug: string) {
  const queryClient = useQueryClient();
  return useMutation<{ success: boolean }, Error, string>({
    mutationFn: async (quizId: string) => {
      return apiFetch<{ success: boolean }>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Add question to quiz
 */
export function useCreateQuizQuestion(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizQuestionResponse, Error, CreateQuizQuestionInput>({
    mutationFn: async (input) => {
      return apiFetch<QuizQuestionResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}/questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Update question in quiz
 */
export function useUpdateQuizQuestion(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    QuizQuestionResponse,
    Error,
    { questionId: string; input: UpdateQuizQuestionInput }
  >({
    mutationFn: async ({ questionId, input }) => {
      return apiFetch<QuizQuestionResponse>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/questions/${questionId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Delete question from quiz
 */
export function useDeleteQuizQuestion(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<{ success: boolean }, Error, string>({
    mutationFn: async (questionId: string) => {
      return apiFetch<{ success: boolean }>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/questions/${questionId}`,
        {
          method: 'DELETE',
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Reorder questions in quiz
 */
export function useReorderQuizQuestions(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<{ success: boolean }, Error, ReorderQuizQuestionsInput>({
    mutationFn: async (input) => {
      return apiFetch<{ success: boolean }>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/questions/reorder`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
    },
  });
}

/**
 * Bulk import questions into quiz
 */
export function useBulkImportQuizQuestions(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<
    import('@learnsphere/shared').BulkImportQuizQuestionsResult,
    Error,
    import('@learnsphere/shared').BulkImportQuizQuestionsRequest
  >({
    mutationFn: async (input) => {
      return apiFetch<import('@learnsphere/shared').BulkImportQuizQuestionsResult>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/questions/bulk-import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUIZ_QUERY_KEYS.detail(tenantSlug, quizId) });
      queryClient.invalidateQueries({ queryKey: ['quizzes', tenantSlug] });
    },
  });
}

/**
 * Fetch list of attempts for a quiz
 */
export function useQuizAttempts(tenantSlug: string, quizId: string) {
  return useQuery<QuizAttemptResponse[]>({
    queryKey: QUIZ_QUERY_KEYS.attempts(tenantSlug, quizId),
    queryFn: async () => {
      return apiFetch<QuizAttemptResponse[]>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}/attempts`);
    },
    enabled: Boolean(tenantSlug && quizId),
  });
}

/**
 * Fetch detailed attempt (with questions and learner answers)
 */
export function useQuizAttempt(tenantSlug: string, quizId: string, attemptId: string) {
  return useQuery<QuizAttemptDetailResponse>({
    queryKey: QUIZ_QUERY_KEYS.attempt(tenantSlug, quizId, attemptId),
    queryFn: async () => {
      return apiFetch<QuizAttemptDetailResponse>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}`,
      );
    },
    enabled: Boolean(tenantSlug && quizId && attemptId),
  });
}

/**
 * Start or resume a quiz attempt
 */
export function useStartQuizAttempt(tenantSlug: string, quizId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizAttemptResponse, Error, void>({
    mutationFn: async () => {
      return apiFetch<QuizAttemptResponse>(`/api/v1/t/${tenantSlug}/quizzes/${quizId}/attempts`, {
        method: 'POST',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: QUIZ_QUERY_KEYS.attempts(tenantSlug, quizId),
      });
    },
  });
}

/**
 * Save / Update an answer for a question in an active attempt
 */
export function useSaveQuizAnswer(tenantSlug: string, quizId: string, attemptId: string) {
  const queryClient = useQueryClient();
  return useMutation<{ success: boolean; questionId: string }, Error, SaveQuizAnswerInput>({
    mutationFn: async (input) => {
      return apiFetch<{ success: boolean; questionId: string }>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}/answers`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: QUIZ_QUERY_KEYS.attempt(tenantSlug, quizId, attemptId),
      });
    },
  });
}

/**
 * Submit quiz attempt for instant server grading
 */
export function useSubmitQuizAttempt(tenantSlug: string, quizId: string, attemptId: string) {
  const queryClient = useQueryClient();
  return useMutation<QuizAttemptResponse, Error, void>({
    mutationFn: async () => {
      return apiFetch<QuizAttemptResponse>(
        `/api/v1/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}/submit`,
        {
          method: 'POST',
        },
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: QUIZ_QUERY_KEYS.attempt(tenantSlug, quizId, attemptId),
      });
      queryClient.invalidateQueries({
        queryKey: QUIZ_QUERY_KEYS.attempts(tenantSlug, quizId),
      });
    },
  });
}
