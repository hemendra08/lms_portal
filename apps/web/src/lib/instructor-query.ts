import { apiFetch } from '@/lib/api-client';
import type { InstructorDashboardResponse } from '@learnsphere/shared';
import { useQuery } from '@tanstack/react-query';

export const INSTRUCTOR_QUERY_KEYS = {
  dashboard: (tenantSlug: string) => ['instructor-dashboard', tenantSlug] as const,
};

/**
 * Hook to retrieve aggregated real-time instructor dashboard metrics,
 * assigned courses, recent enrollments, and quiz submissions.
 */
export function useInstructorDashboard(tenantSlug: string, enabled = true) {
  return useQuery<InstructorDashboardResponse>({
    queryKey: INSTRUCTOR_QUERY_KEYS.dashboard(tenantSlug),
    queryFn: async () => {
      return apiFetch<InstructorDashboardResponse>(
        `/api/v1/t/${tenantSlug}/instructor/dashboard`,
      );
    },
    enabled: Boolean(tenantSlug) && enabled,
    staleTime: 1000 * 30, // 30 seconds fresh
  });
}
