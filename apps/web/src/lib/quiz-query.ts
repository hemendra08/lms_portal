import { apiFetch } from '@/lib/api-client';
import type {
  CreateQuizInput,
  CreateQuizQuestionInput,
  QuizDetailResponse,
  QuizFilterQuery,
  QuizQuestionResponse,
  QuizResponse,
  ReorderQuizQuestionsInput,
  UpdateQuizInput,
  UpdateQuizQuestionInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const QUIZ_QUERY_KEYS = {
  list: (tenantSlug: string, filters?: QuizFilterQuery) =>
    ['quizzes', tenantSlug, filters] as const,
  detail: (tenantSlug: string, quizId: string) =>
    ['quiz', tenantSlug, quizId] as const,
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
  return useMutation<QuizQuestionResponse, Error, { questionId: string; input: UpdateQuizQuestionInput }>({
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
