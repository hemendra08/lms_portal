import type {
  AnnouncementResponse,
  AnnouncementsListQuery,
  AnnouncementsListResponse,
  CreateAnnouncementInput,
  NotificationPreferencesResponse,
  NotificationResponse,
  NotificationsListQuery,
  NotificationsListResponse,
  UnreadCountResponse,
  UpdateAnnouncementInput,
  UpdateNotificationPreferencesInput,
} from '@learnsphere/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from './api-client';

/**
 * ----------------------------------------------------
 * Notification Query Keys
 * ----------------------------------------------------
 */
export const notificationKeys = {
  all: ['notifications'] as const,
  tenantList: (tenantSlug: string, query?: Partial<NotificationsListQuery>) =>
    [...notificationKeys.all, 'tenantList', tenantSlug, query] as const,
  tenantUnread: (tenantSlug: string) =>
    [...notificationKeys.all, 'tenantUnread', tenantSlug] as const,
  globalList: (query?: Partial<NotificationsListQuery>) =>
    [...notificationKeys.all, 'globalList', query] as const,
  globalUnread: () => [...notificationKeys.all, 'globalUnread'] as const,
  preferences: () => ['notification-preferences'] as const,
  announcements: {
    all: ['announcements'] as const,
    tenantList: (tenantSlug: string, query?: Partial<AnnouncementsListQuery>) =>
      [...notificationKeys.announcements.all, 'tenantList', tenantSlug, query] as const,
    detail: (tenantSlug: string, announcementId: string) =>
      [...notificationKeys.announcements.all, 'detail', tenantSlug, announcementId] as const,
  },
};

/**
 * ----------------------------------------------------
 * Notification Hooks
 * ----------------------------------------------------
 */

export function useTenantNotifications(
  tenantSlug: string,
  query?: Partial<NotificationsListQuery>,
  options?: { enabled?: boolean },
) {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.type) params.set('type', query.type);
  if (query?.search) params.set('search', query.search);
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));

  const qs = params.toString() ? `?${params.toString()}` : '';

  return useQuery<NotificationsListResponse>({
    queryKey: notificationKeys.tenantList(tenantSlug, query),
    queryFn: () => apiFetch<NotificationsListResponse>(`/api/v1/t/${tenantSlug}/notifications${qs}`),
    enabled: Boolean(tenantSlug) && (options?.enabled ?? true),
  });
}

export function useTenantUnreadCount(tenantSlug: string, options?: { enabled?: boolean }) {
  return useQuery<UnreadCountResponse>({
    queryKey: notificationKeys.tenantUnread(tenantSlug),
    queryFn: () => apiFetch<UnreadCountResponse>(`/api/v1/t/${tenantSlug}/notifications/unread-count`),
    enabled: Boolean(tenantSlug) && (options?.enabled ?? true),
    refetchInterval: 30000, // 30s background poll for header badge
  });
}

export function useGlobalNotifications(
  query?: Partial<NotificationsListQuery>,
  options?: { enabled?: boolean },
) {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.type) params.set('type', query.type);
  if (query?.search) params.set('search', query.search);
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));

  const qs = params.toString() ? `?${params.toString()}` : '';

  return useQuery<NotificationsListResponse>({
    queryKey: notificationKeys.globalList(query),
    queryFn: () => apiFetch<NotificationsListResponse>(`/api/v1/notifications${qs}`),
    enabled: options?.enabled ?? true,
  });
}

export function useGlobalUnreadCount(options?: { enabled?: boolean }) {
  return useQuery<UnreadCountResponse>({
    queryKey: notificationKeys.globalUnread(),
    queryFn: () => apiFetch<UnreadCountResponse>('/api/v1/notifications/unread-count'),
    enabled: options?.enabled ?? true,
    refetchInterval: 30000,
  });
}

export function useMarkNotificationRead(tenantSlug?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (notificationId: string) => {
      const endpoint = tenantSlug
        ? `/api/v1/t/${tenantSlug}/notifications/${notificationId}/read`
        : `/api/v1/notifications/${notificationId}/read`;
      return apiFetch<NotificationResponse>(endpoint, { method: 'PATCH' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsRead(tenantSlug?: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => {
      const endpoint = tenantSlug
        ? `/api/v1/t/${tenantSlug}/notifications/mark-all-read`
        : '/api/v1/notifications/mark-all-read';
      return apiFetch<{ success: boolean; updatedCount: number }>(endpoint, { method: 'POST' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

/**
 * ----------------------------------------------------
 * Announcement Hooks
 * ----------------------------------------------------
 */

export function useTenantAnnouncements(
  tenantSlug: string,
  query?: Partial<AnnouncementsListQuery>,
) {
  const params = new URLSearchParams();
  if (query?.courseId) params.set('courseId', query.courseId);
  if (query?.status) params.set('status', query.status);
  if (query?.search) params.set('search', query.search);
  if (query?.page) params.set('page', String(query.page));
  if (query?.limit) params.set('limit', String(query.limit));

  const qs = params.toString() ? `?${params.toString()}` : '';

  return useQuery<AnnouncementsListResponse>({
    queryKey: notificationKeys.announcements.tenantList(tenantSlug, query),
    queryFn: () => apiFetch<AnnouncementsListResponse>(`/api/v1/t/${tenantSlug}/announcements${qs}`),
    enabled: !!tenantSlug,
  });
}

export function useAnnouncementDetails(tenantSlug: string, announcementId: string) {
  return useQuery<AnnouncementResponse>({
    queryKey: notificationKeys.announcements.detail(tenantSlug, announcementId),
    queryFn: () => apiFetch<AnnouncementResponse>(`/api/v1/t/${tenantSlug}/announcements/${announcementId}`),
    enabled: !!tenantSlug && !!announcementId,
  });
}

export function useCreateAnnouncement(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateAnnouncementInput) =>
      apiFetch<AnnouncementResponse>(`/api/v1/t/${tenantSlug}/announcements`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.announcements.all });
      queryClient.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useUpdateAnnouncement(tenantSlug: string, announcementId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateAnnouncementInput) =>
      apiFetch<AnnouncementResponse>(`/api/v1/t/${tenantSlug}/announcements/${announcementId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.announcements.all });
    },
  });
}

export function useDeleteAnnouncement(tenantSlug: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (announcementId: string) =>
      apiFetch<{ success: boolean; message: string }>(
        `/api/v1/t/${tenantSlug}/announcements/${announcementId}`,
        { method: 'DELETE' },
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.announcements.all });
    },
  });
}

/**
 * ----------------------------------------------------
 * Notification Preferences Hooks
 * ----------------------------------------------------
 */

export function useNotificationPreferences() {
  return useQuery<NotificationPreferencesResponse>({
    queryKey: notificationKeys.preferences(),
    queryFn: () => apiFetch<NotificationPreferencesResponse>('/api/v1/users/me/notification-preferences'),
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateNotificationPreferencesInput) =>
      apiFetch<NotificationPreferencesResponse>('/api/v1/users/me/notification-preferences', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: notificationKeys.preferences() });
    },
  });
}
