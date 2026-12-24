'use client';

import { apiFetch } from '@/lib/api-client';
import type {
  ApproveMembershipRequestInput,
  CreateMembershipRequestInput,
  CreateOrganizationInput,
  DiscoverOrganizationsResponse,
  DiscoverableOrgItem,
  InviteMemberInput,
  MemberResponse,
  OrganizationDashboardResponse,
  OrganizationResponse,
  OrganizationType,
  RejectMembershipRequestInput,
  TenantMembershipRequestItem,
  UpdateMemberRoleInput,
  UpdateOrganizationInput,
  UserMembershipRequestResponse,
  UserOrganizationResponse,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export const TENANCY_QUERY_KEYS = {
  userOrganizations: ['user-organizations'] as const,
  tenant: (slug: string) => ['tenant', slug] as const,
  members: (slug: string) => ['tenant', slug, 'members'] as const,
  dashboard: (slug: string) => ['tenant', slug, 'organization-dashboard'] as const,
  discoverOrganizations: (q?: string, type?: string, page?: number, limit?: number) =>
    ['organizations', 'discover', q || '', type || '', page || 1, limit || 20] as const,
  publicProfile: (slug: string) => ['organizations', 'public-profile', slug] as const,
  userMembershipRequests: ['user-membership-requests'] as const,
  tenantMembershipRequests: (slug: string, status?: string) =>
    ['tenant', slug, 'membership-requests', status || 'PENDING'] as const,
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
 * Update member role (Promote / Demote)
 */
export function useUpdateMemberRole(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { memberId: string; role: UpdateMemberRoleInput['role'] }) =>
      apiFetch<MemberResponse>(`/api/v1/t/${tenantSlug}/members/${data.memberId}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: data.role }),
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
    queryFn: () =>
      apiFetch<OrganizationDashboardResponse>(`/api/v1/t/${slug}/organization/dashboard`),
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

/**
 * Discover publicly listed organizations
 */
export function useDiscoverOrganizations(params?: {
  q?: string | undefined;
  type?: OrganizationType | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}) {
  const queryParams = new URLSearchParams();
  if (params?.q) queryParams.set('q', params.q);
  if (params?.type) queryParams.set('type', params.type);
  if (params?.page) queryParams.set('page', params.page.toString());
  if (params?.limit) queryParams.set('limit', params.limit.toString());
  const queryString = queryParams.toString();

  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.discoverOrganizations(
      params?.q,
      params?.type,
      params?.page,
      params?.limit,
    ),
    queryFn: () =>
      apiFetch<DiscoverOrganizationsResponse>(
        `/api/v1/organizations/discover${queryString ? `?${queryString}` : ''}`,
      ),
  });
}

/**
 * Fetch public organization profile by slug
 */
export function usePublicOrganizationProfile(slug: string) {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.publicProfile(slug),
    queryFn: () => apiFetch<DiscoverableOrgItem>(`/api/v1/organizations/discover/${slug}`),
    enabled: Boolean(slug),
    retry: 1,
  });
}

/**
 * Fetch current user's submitted membership requests
 */
export function useUserMembershipRequests() {
  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.userMembershipRequests,
    queryFn: () =>
      apiFetch<UserMembershipRequestResponse[]>('/api/v1/users/me/membership-requests'),
  });
}

/**
 * Submit a join request to an organization
 */
export function useSubmitMembershipRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      organizationId,
      data,
    }: {
      organizationId: string;
      data: CreateMembershipRequestInput;
    }) =>
      apiFetch<{
        message: string;
        request?: UserMembershipRequestResponse;
        organizationId: string;
        role?: string;
      }>(`/api/v1/organizations/${organizationId}/requests`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations', 'discover'] });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userMembershipRequests });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userOrganizations });
    },
  });
}

/**
 * Cancel a pending membership request
 */
export function useCancelMembershipRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (requestId: string) =>
      apiFetch<{ message: string; requestId: string; status: 'CANCELLED' }>(
        `/api/v1/users/me/membership-requests/${requestId}/cancel`,
        {
          method: 'POST',
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['organizations', 'discover'] });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.userMembershipRequests });
    },
  });
}

/**
 * Fetch tenant membership requests queue (Tenant Admins & Owners)
 */
export function useTenantMembershipRequests(
  tenantSlug: string,
  status?: string,
  options?: { enabled?: boolean },
) {
  const queryString = status ? `?status=${encodeURIComponent(status)}` : '';

  return useQuery({
    queryKey: TENANCY_QUERY_KEYS.tenantMembershipRequests(tenantSlug, status),
    queryFn: () =>
      apiFetch<TenantMembershipRequestItem[]>(
        `/api/v1/t/${tenantSlug}/membership-requests${queryString}`,
      ),
    enabled: Boolean(tenantSlug) && (options?.enabled ?? true),
  });
}

/**
 * Approve a membership request (Tenant Admin & Owner)
 */
export function useApproveMembershipRequest(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      data,
    }: {
      requestId: string;
      data: ApproveMembershipRequestInput;
    }) =>
      apiFetch<{ message: string; requestId: string; role: string; status: 'APPROVED' }>(
        `/api/v1/t/${tenantSlug}/membership-requests/${requestId}/approve`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', tenantSlug, 'membership-requests'] });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.members(tenantSlug) });
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.dashboard(tenantSlug) });
    },
  });
}

/**
 * Reject a membership request (Tenant Admin & Owner)
 */
export function useRejectMembershipRequest(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      requestId,
      data,
    }: {
      requestId: string;
      data: RejectMembershipRequestInput;
    }) =>
      apiFetch<{ message: string; requestId: string; status: 'REJECTED' }>(
        `/api/v1/t/${tenantSlug}/membership-requests/${requestId}/reject`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', tenantSlug, 'membership-requests'] });
    },
  });
}

/**
 * Bulk import organization members from CSV rows (Tenant Admin & Owner)
 */
export function useBulkImportMembers(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: import('@learnsphere/shared').BulkMemberImportRequest) =>
      apiFetch<import('@learnsphere/shared').BulkMemberImportResult>(
        `/api/v1/t/${tenantSlug}/members/bulk-import`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TENANCY_QUERY_KEYS.members(tenantSlug) });
    },
  });
}
