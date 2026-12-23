'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  useGlobalNotifications,
  useGlobalUnreadCount,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useTenantNotifications,
  useTenantUnreadCount,
} from '@/lib/notifications-query';
import { sanitizeHref } from '@learnsphere/shared';
import {
  Bell,
  BookOpen,
  CheckCheck,
  ExternalLink,
  Megaphone,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { NotificationPreferencesDialog } from './notification-preferences-dialog';

interface NotificationBellProps {
  tenantSlug?: string | undefined;
}

export function NotificationBell({ tenantSlug }: NotificationBellProps) {
  const router = useRouter();
  const [prefOpen, setPrefOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Queries: scoped to tenant if provided, else global
  const isTenantMode = Boolean(tenantSlug);
  const { data: tenantUnread } = useTenantUnreadCount(tenantSlug || '', { enabled: isTenantMode });
  const { data: globalUnread } = useGlobalUnreadCount({ enabled: !isTenantMode });

  const unreadCount = tenantSlug ? tenantUnread?.count ?? 0 : globalUnread?.count ?? 0;

  const { data: tenantNotifs, isLoading: tenantLoading } = useTenantNotifications(
    tenantSlug || '',
    { limit: 5 },
    { enabled: isTenantMode },
  );
  const { data: globalNotifs, isLoading: globalLoading } = useGlobalNotifications(
    { limit: 5 },
    { enabled: !isTenantMode },
  );

  const notifications = tenantSlug ? tenantNotifs?.items : globalNotifs?.items;
  const isLoading = tenantSlug ? tenantLoading : globalLoading;

  const markReadMutation = useMarkNotificationRead(tenantSlug);
  const markAllMutation = useMarkAllNotificationsRead(tenantSlug);

  const handleNotificationClick = async (notificationId: string, linkUrl?: string | null) => {
    try {
      await markReadMutation.mutateAsync(notificationId);
    } catch {
      // Non-blocking
    }

    const safeHref = sanitizeHref(linkUrl);
    if (safeHref) {
      setDropdownOpen(false);
      router.push(safeHref);
    }
  };

  const renderIcon = (type: string) => {
    switch (type) {
      case 'ACADEMIC':
        return <BookOpen className="h-4 w-4 text-blue-500 shrink-0" />;
      case 'ANNOUNCEMENT':
        return <Megaphone className="h-4 w-4 text-amber-500 shrink-0" />;
      case 'MEMBERSHIP':
        return <Users className="h-4 w-4 text-emerald-500 shrink-0" />;
      default:
        return <ShieldAlert className="h-4 w-4 text-purple-500 shrink-0" />;
    }
  };

  const allNotificationsHref = tenantSlug ? `/t/${tenantSlug}/notifications` : '/notifications';

  return (
    <>
      <DropdownMenu open={dropdownOpen} onOpenChange={setDropdownOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative h-11 w-11 md:h-9 md:w-9 rounded-full text-muted-foreground hover:text-foreground"
            aria-label="View notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent
          align="end"
          className="w-[calc(100vw-1.5rem)] max-w-sm sm:w-96 p-0 shadow-lg border rounded-xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b bg-card">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm">Notifications</span>
              {unreadCount > 0 && (
                <Badge variant="secondary" className="text-xs px-1.5 py-0">
                  {unreadCount} unread
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs px-2 text-muted-foreground hover:text-foreground"
                  onClick={() => markAllMutation.mutate()}
                  disabled={markAllMutation.isPending}
                >
                  <CheckCheck className="h-3.5 w-3.5 mr-1" />
                  Mark read
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setDropdownOpen(false);
                  setPrefOpen(true);
                }}
                title="Notification preferences"
              >
                <Settings className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* List items */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-border">
            {isLoading ? (
              <div className="p-4 space-y-3">
                <div className="h-10 bg-muted/50 rounded animate-pulse" />
                <div className="h-10 bg-muted/50 rounded animate-pulse" />
                <div className="h-10 bg-muted/50 rounded animate-pulse" />
              </div>
            ) : !notifications || notifications.length === 0 ? (
              <div className="py-8 text-center px-4 space-y-1">
                <Bell className="h-8 w-8 mx-auto text-muted-foreground/40 stroke-1" />
                <p className="text-sm font-medium text-foreground">All caught up!</p>
                <p className="text-xs text-muted-foreground">
                  No notifications to display right now.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  onClick={() => handleNotificationClick(n.id, n.linkUrl)}
                  className={`w-full text-left flex items-start gap-3 p-3 transition-colors cursor-pointer hover:bg-muted/50 ${
                    !n.isRead ? 'bg-primary/[0.03]' : ''
                  }`}
                >
                  <div className="mt-0.5">{renderIcon(n.type)}</div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <p
                        className={`text-xs truncate ${
                          !n.isRead ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground'
                        }`}
                      >
                        {n.title}
                      </p>
                      {!n.isRead && (
                        <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {n.message}
                    </p>
                    <p className="text-[10px] text-muted-foreground/75">
                      {new Date(n.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="border-t p-2 bg-muted/20 text-center">
            <Link
              href={allNotificationsHref}
              onClick={() => setDropdownOpen(false)}
              className="inline-flex items-center justify-center gap-1.5 w-full py-1 text-xs font-medium text-primary hover:underline"
            >
              See all notifications
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <NotificationPreferencesDialog open={prefOpen} onOpenChange={setPrefOpen} />
    </>
  );
}
