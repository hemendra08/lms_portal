'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import {
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useTenantNotifications,
} from '@/lib/notifications-query';
import type { NotificationType } from '@learnsphere/shared';
import { sanitizeHref } from '@learnsphere/shared';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Megaphone,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useState } from 'react';

type CategoryFilter = 'ALL' | NotificationType;
type StatusFilter = 'ALL' | 'UNREAD' | 'READ';

export default function TenantNotificationsPage() {
  const params = useParams() as { tenantSlug: string };
  const tenantSlug = params.tenantSlug;
  const router = useRouter();

  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  // Debounce search
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isError, error, refetch } = useTenantNotifications(tenantSlug, {
    type: category,
    status,
    search: debouncedSearch || undefined,
    page,
    limit: 15,
  });

  const markReadMutation = useMarkNotificationRead(tenantSlug);
  const markAllMutation = useMarkAllNotificationsRead(tenantSlug);

  const handleNotificationClick = async (notificationId: string, linkUrl?: string | null) => {
    try {
      await markReadMutation.mutateAsync(notificationId);
    } catch {
      // Non-fatal
    }
    const safeUrl = sanitizeHref(linkUrl);
    if (safeUrl) {
      router.push(safeUrl);
    }
  };

  const renderIcon = (type: string) => {
    switch (type) {
      case 'ACADEMIC':
        return <BookOpen className="h-5 w-5 text-blue-500" />;
      case 'ANNOUNCEMENT':
        return <Megaphone className="h-5 w-5 text-amber-500" />;
      case 'MEMBERSHIP':
        return <Users className="h-5 w-5 text-emerald-500" />;
      default:
        return <ShieldAlert className="h-5 w-5 text-purple-500" />;
    }
  };

  const getBadgeVariant = (type: string): 'default' | 'secondary' | 'outline' | 'destructive' => {
    switch (type) {
      case 'ACADEMIC':
        return 'default';
      case 'ANNOUNCEMENT':
        return 'secondary';
      case 'MEMBERSHIP':
        return 'outline';
      default:
        return 'destructive';
    }
  };

  // 1. Error State
  if (isError) {
    const errStatus = error instanceof ApiError ? error.status : undefined;
    const isForbidden = errStatus === 403 || errStatus === 404;
    return (
      <div className="flex-1 p-6 md:p-10 max-w-4xl mx-auto space-y-6">
        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-lg font-semibold text-destructive">
            {isForbidden ? 'Access Denied' : 'Unable to Load Notifications'}
          </h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {isForbidden
              ? 'You do not have active membership in this organization.'
              : error instanceof Error
                ? error.message
                : 'A network error occurred while retrieving your notifications.'}
          </p>
          {!isForbidden ? (
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-4 w-4" /> Try Again
            </Button>
          ) : (
            <Button size="sm" asChild>
              <Link href="/organizations">Return to Organizations</Link>
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notification Center</h1>
          <p className="text-sm text-muted-foreground">
            Stay updated with your courses, assignments, quizzes, and announcements.
          </p>
        </div>

        {data && data.unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => markAllMutation.mutate()}
            disabled={markAllMutation.isPending}
            className="gap-2 self-start sm:self-auto"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All as Read
          </Button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="space-y-3">
        {/* Category Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b pb-2">
          {(['ALL', 'ACADEMIC', 'ANNOUNCEMENT', 'MEMBERSHIP', 'SYSTEM'] as const).map((cat) => (
            <Button
              key={cat}
              variant={category === cat ? 'default' : 'ghost'}
              size="sm"
              onClick={() => {
                setCategory(cat);
                setPage(1);
              }}
              className="text-xs h-8 capitalize"
            >
              {cat === 'ALL' ? 'All Notifications' : cat.toLowerCase()}
            </Button>
          ))}
        </div>

        {/* Search & Status Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search notifications..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-medium mr-1">Status:</span>
            {(['ALL', 'UNREAD', 'READ'] as const).map((st) => (
              <Button
                key={st}
                variant={status === st ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => {
                  setStatus(st);
                  setPage(1);
                }}
                className="text-xs h-8 capitalize"
              >
                {st.toLowerCase()}
              </Button>
            ))}
          </div>
        </div>
      </div>

      {/* Content Area */}
      {isLoading ? (
        // Loading State
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-4">
              <div className="flex items-start gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-3 w-3/4" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        // Empty State
        <Card className="py-16 text-center">
          <CardContent className="space-y-3">
            <div className="p-4 bg-muted/50 rounded-full w-fit mx-auto text-muted-foreground">
              <Bell className="h-8 w-8 stroke-1" />
            </div>
            <h3 className="text-base font-semibold">No notifications found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {search || category !== 'ALL' || status !== 'ALL'
                ? 'Try adjusting your filters or search terms to find what you are looking for.'
                : 'You have no notifications in this workspace yet. Key updates and announcements will appear here.'}
            </p>
            {(search || category !== 'ALL' || status !== 'ALL') && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setCategory('ALL');
                  setStatus('ALL');
                  setPage(1);
                }}
              >
                Clear Filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        // Success / Interactive List
        <div className="space-y-2.5">
          {data.items.map((notification) => (
            <Card
              key={notification.id}
              onClick={() => handleNotificationClick(notification.id, notification.linkUrl)}
              className={`transition-all duration-150 hover:shadow-md cursor-pointer border ${
                !notification.isRead
                  ? 'bg-card border-primary/20 shadow-sm'
                  : 'bg-card/60 opacity-85 hover:opacity-100'
              }`}
            >
              <CardContent className="p-4 flex items-start gap-3.5">
                <div className="p-2.5 rounded-xl bg-muted/60 mt-0.5 shrink-0">
                  {renderIcon(notification.type)}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className={`text-sm truncate ${
                          !notification.isRead ? 'font-semibold text-foreground' : 'font-medium text-foreground/80'
                        }`}
                      >
                        {notification.title}
                      </span>
                      <Badge variant={getBadgeVariant(notification.type)} className="text-[10px] px-1.5 py-0 capitalize">
                        {notification.type.toLowerCase()}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(notification.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {!notification.isRead && (
                        <span className="h-2 w-2 rounded-full bg-primary" title="Unread" />
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {notification.message}
                  </p>

                  {notification.linkUrl && (
                    <div className="pt-1 flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
                      <span>View details</span>
                      <ExternalLink className="h-3 w-3" />
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}

          {/* Pagination */}
          {data.pagination.total > data.pagination.limit && (
            <div className="flex items-center justify-between pt-4 border-t text-xs text-muted-foreground">
              <span>
                Showing {(data.pagination.page - 1) * data.pagination.limit + 1} to{' '}
                {Math.min(data.pagination.page * data.pagination.limit, data.pagination.total)} of{' '}
                {data.pagination.total} notifications
              </span>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={data.pagination.page <= 1}
                  className="h-8 gap-1"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={data.pagination.page * data.pagination.limit >= data.pagination.total}
                  className="h-8 gap-1"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
