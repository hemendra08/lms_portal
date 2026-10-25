'use client';

import { apiFetch } from '@/lib/api-client';
import type {
  CreateOrganizationInput,
  InviteMemberInput,
  MemberResponse,
  OrganizationDashboardResponse,
  OrganizationResponse,
  UpdateOrganizationInput,
  UserOrganizationResponse,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const TENANCY_QUERY_KEYS = {
  userOrganizations: ['user-organizations'] as const,
  tenant: (slug: string) => ['tenant', slug] as const,
  members: (slug: string) => ['tenant', slug, 'members'] as const,
  dashboard: (slug: string) => ['tenant', slug, 'organization-dashboard'] as const,
};

/**
 * Fetch all organizations for the current user
 */
export function useUserOrganizations() {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.userOrganizations,
    queryFn: () => apiFetch<UserOrganizationResponse[]>('/api/v1/users/me/organizations'),
  });
}

/**
 * Fetch organization profile by slug
 */
export function useTenantProfile(slug: string) {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.tenant(slug),
    queryFn: () => apiFetch<OrganizationResponse>(`/api/v1/t/${slug}`),
    enabled: Boolean(slug),
    retry: 1,
  });
}

/**
 * Fetch organization member roster
 */
export function useTenantMembers(slug: string) {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.members(slug),
    queryFn: () => apiFetch<MemberResponse[]>(`/api/v1/t/${slug}/members`),
    enabled: Boolean(slug),
    retry: 1,
  });
}

/**
 * Create a new organization
 */
export function useCreateOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateOrganizationInput) =>
      apiFetch<OrganizationResponse>('/api/v1/organizations', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userOrganizations });
    },
  });
}

/**
 * Invite a member to the organization
 */
export function useInviteMember(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: InviteMemberInput) =>
      apiFetch<{
        id: string;
        email: string;
        role: string;
        token: string;
        expiresAt: string;
      }>(`/api/v1/t/${tenantSlug}/members/invite`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.members(tenantSlug) });
    },
  });
}

/**
 * Accept an organization invitation
 */
export function useAcceptInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { token: string }) =>
      apiFetch<{ message: string; organizationId: string; role: string }>(
        '/api/v1/invitations/accept',
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userOrganizations });
    },
  });
}

/**
 * Fetch organization aggregate analytics and roster metrics
 */
export function useOrganizationDashboard(slug: string, enabled = true) {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.dashboard(slug),
    queryFn: () => apiFetch<OrganizationDashboardResponse>(`/api/v1/t/${slug}/organization/dashboard`),
    enabled: Boolean(slug) && enabled,
    staleTime: 30 * 1000,
  });
}

/**
 * Update organization settings and branding (Owner only)
 */
export function useUpdateOrganizationSettings(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateOrganizationInput) =>
      apiFetch<OrganizationResponse>(`/api/v1/t/${tenantSlug}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: (updatedTenant) => {
      queryClient.setQueryData(TENANCY_QUERY_KEYS.tenant(tenantSlug), updatedTenant);
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.tenant(tenantSlug) });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userOrganizations });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.dashboard(tenantSlug) });
    },
  });
}

