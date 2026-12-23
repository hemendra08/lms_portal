'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useGlobalNotifications,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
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
  GraduationCap,
  Megaphone,
  RefreshCw,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';

type CategoryFilter = 'ALL' | NotificationType;
type StatusFilter = 'ALL' | 'UNREAD' | 'READ';

export default function GlobalNotificationsPage() {
  const router = useRouter();

  const [category, setCategory] = useState<CategoryFilter>('ALL');
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data, isLoading, isError, error, refetch } = useGlobalNotifications({
    type: category,
    status,
    search: debouncedSearch || undefined,
    page,
    limit: 15,
  });

  const markReadMutation = useMarkNotificationRead();
  const markAllMutation = useMarkAllNotificationsRead();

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

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link href="/organizations" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-foreground">LearnSphere</h1>
              <p className="text-[10px] text-muted-foreground uppercase font-medium">All Notifications</p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/organizations">Back to Workspaces</Link>
          </Button>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-10 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Your Activity Feed</h2>
            <p className="text-sm text-muted-foreground">
              Cross-organization notifications, academic alerts, and account activity.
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

        {/* Filters */}
        <div className="space-y-3">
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

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search across all notifications..."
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

        {/* Content */}
        {isError ? (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center space-y-3">
            <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
            <h3 className="text-lg font-semibold text-destructive">Failed to Load Notifications</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              {error instanceof Error
                ? error.message
                : 'A network error occurred while loading your notifications.'}
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-4 w-4" /> Try Again
            </Button>
          </div>
        ) : isLoading ? (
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
          <Card className="py-16 text-center">
            <CardContent className="space-y-3">
              <div className="p-4 bg-muted/50 rounded-full w-fit mx-auto text-muted-foreground">
                <Bell className="h-8 w-8 stroke-1" />
              </div>
              <h3 className="text-base font-semibold">No notifications found</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {search || category !== 'ALL' || status !== 'ALL'
                  ? 'Try adjusting your filters or search terms.'
                  : 'You have no notifications yet across your workspaces.'}
              </p>
            </CardContent>
          </Card>
        ) : (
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
                            !notification.isRead
                              ? 'font-semibold text-foreground'
                              : 'font-medium text-foreground/80'
                          }`}
                        >
                          {notification.title}
                        </span>
                        {notification.tenantName && (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 font-normal">
                            {notification.tenantName}
                          </Badge>
                        )}
                        <Badge
                          variant={getBadgeVariant(notification.type)}
                          className="text-[10px] px-1.5 py-0 capitalize"
                        >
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
                        <span>Go to resource</span>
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
      </main>
    </div>
  );
}
