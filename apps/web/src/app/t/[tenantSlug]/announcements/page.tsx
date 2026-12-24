'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useTenantCourses } from '@/lib/catalog-query';
import { useCreateAnnouncement, useTenantAnnouncements } from '@/lib/notifications-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import type {
  AnnouncementStatus,
  AnnouncementTargetAudience,
  CreateAnnouncementInput,
} from '@learnsphere/shared';
import {
  AlertCircle,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  Megaphone,
  PlusCircle,
  RefreshCw,
  Search,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import React, { useState } from 'react';

type StatusFilter = 'ALL' | AnnouncementStatus;

export default function TenantAnnouncementsPage() {
  const params = useParams() as { tenantSlug: string };
  const tenantSlug = params.tenantSlug;

  const [status, setStatus] = useState<StatusFilter>('PUBLISHED');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  // Form state for creating announcement
  const [formState, setFormState] = useState<CreateAnnouncementInput>({
    title: '',
    content: '',
    targetAudience: 'ALL_MEMBERS',
    status: 'PUBLISHED',
  });
  const [formError, setFormError] = useState<string | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: userOrgs } = useUserOrganizations();
  const currentMembership = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentMembership?.role || 'STUDENT';
  const canCreate = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  const { data, isLoading, isError, error, refetch } = useTenantAnnouncements(tenantSlug, {
    status,
    search: debouncedSearch || undefined,
    page,
    limit: 10,
  });

  const { data: coursesData } = useTenantCourses(tenantSlug);
  const createMutation = useCreateAnnouncement(tenantSlug);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formState.title.trim()) {
      setFormError('Title is required');
      return;
    }
    if (!formState.content.trim()) {
      setFormError('Announcement content is required');
      return;
    }

    let scheduledIso: string | undefined;
    if (formState.status === 'SCHEDULED') {
      if (!formState.scheduledFor) {
        setFormError('Please choose a future date and time for a scheduled announcement');
        return;
      }
      const parsedDate = new Date(formState.scheduledFor);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.getTime() <= Date.now()) {
        setFormError('Scheduled date and time must be in the future');
        return;
      }
      scheduledIso = parsedDate.toISOString();
    }

    try {
      await createMutation.mutateAsync({
        ...formState,
        courseId: formState.courseId || undefined,
        scheduledFor: scheduledIso,
      });
      setCreateDialogOpen(false);
      setFormState({
        title: '',
        content: '',
        targetAudience: 'ALL_MEMBERS',
        status: 'PUBLISHED',
      });
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to create announcement');
    }
  };

  const getAudienceLabel = (aud: AnnouncementTargetAudience) => {
    switch (aud) {
      case 'ALL_MEMBERS':
        return 'All Members';
      case 'STUDENTS_ONLY':
        return 'Students Only';
      case 'INSTRUCTORS_ONLY':
        return 'Instructors Only';
      case 'ENROLLED_STUDENTS':
        return 'Enrolled Students';
      default:
        return aud;
    }
  };

  const getStatusBadgeVariant = (
    st: AnnouncementStatus,
  ): 'default' | 'secondary' | 'outline' | 'destructive' => {
    switch (st) {
      case 'PUBLISHED':
        return 'default';
      case 'DRAFT':
        return 'secondary';
      case 'SCHEDULED':
        return 'outline';
      default:
        return 'destructive';
    }
  };

  // Error State
  if (isError) {
    return (
      <div className="flex-1 p-6 md:p-10 max-w-5xl mx-auto space-y-6">
        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-lg font-semibold text-destructive">Unable to Load Announcements</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {error instanceof Error
              ? error.message
              : 'A network error occurred while retrieving announcements.'}
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Try Again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 md:p-10 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Announcements</h1>
          <p className="text-sm text-muted-foreground">
            Official announcements, schedule notices, and updates from instructors.
          </p>
        </div>

        {canCreate && (
          <Button
            size="sm"
            onClick={() => setCreateDialogOpen(true)}
            className="gap-2 self-start sm:self-auto"
          >
            <PlusCircle className="h-4 w-4" /> New Announcement
          </Button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search announcements..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-xs text-muted-foreground font-medium mr-1">Status:</span>
          {(['PUBLISHED', 'ALL', 'DRAFT', 'SCHEDULED'] as const).map((st) => (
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
              {st === 'ALL' ? 'All' : st.toLowerCase()}
            </Button>
          ))}
        </div>
      </div>

      {/* Announcements List */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-6">
              <div className="space-y-3">
                <Skeleton className="h-6 w-1/3" />
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-16 w-full" />
              </div>
            </Card>
          ))}
        </div>
      ) : !data || data.items.length === 0 ? (
        <Card className="py-16 text-center">
          <CardContent className="space-y-3">
            <div className="p-4 bg-muted/50 rounded-full w-fit mx-auto text-muted-foreground">
              <Megaphone className="h-8 w-8 stroke-1" />
            </div>
            <h3 className="text-base font-semibold">No announcements found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              {search || status !== 'PUBLISHED'
                ? 'Try adjusting your search query or status filter.'
                : 'There are currently no active announcements in this organization.'}
            </p>
            {canCreate && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCreateDialogOpen(true)}
                className="gap-2"
              >
                <PlusCircle className="h-4 w-4" /> Post the first announcement
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {data.items.map((announcement) => (
            <Card
              key={announcement.id}
              className="transition-shadow hover:shadow-md border bg-card"
            >
              <CardContent className="p-6 space-y-3">
                {/* Header row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/t/${tenantSlug}/announcements/${announcement.id}`}
                      className="text-base font-semibold hover:underline text-foreground"
                    >
                      {announcement.title}
                    </Link>
                    <Badge
                      variant={getStatusBadgeVariant(announcement.status)}
                      className="text-[10px] px-1.5 py-0 capitalize"
                    >
                      {announcement.status.toLowerCase()}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                      {getAudienceLabel(announcement.targetAudience)}
                    </Badge>
                    {announcement.courseTitle && (
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                        Course: {announcement.courseTitle}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-muted-foreground shrink-0">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {new Date(
                        announcement.publishedAt || announcement.createdAt,
                      ).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {/* Author row */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <User className="h-3.5 w-3.5" />
                  <span>
                    Posted by{' '}
                    <strong className="font-medium text-foreground">
                      {announcement.authorName || 'Staff Member'}
                    </strong>{' '}
                    ({announcement.authorRole || 'Instructor'})
                  </span>
                </div>

                {/* Content excerpt */}
                <p className="text-sm text-muted-foreground line-clamp-3 leading-relaxed whitespace-pre-line">
                  {announcement.content}
                </p>

                {/* Actions */}
                <div className="pt-2 flex items-center justify-between border-t border-border/60">
                  <Link
                    href={`/t/${tenantSlug}/announcements/${announcement.id}`}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                  >
                    Read full announcement
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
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
                {data.pagination.total} announcements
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

      {/* Create Announcement Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>Publish New Announcement</DialogTitle>
              <DialogDescription>
                Post an announcement to the entire organization or a specific course cohort.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {formError && (
                <div className="rounded-md bg-destructive/10 border border-destructive/20 p-3 text-xs text-destructive flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Title */}
              <div className="space-y-1.5">
                <Label htmlFor="title">Title</Label>
                <Input
                  id="title"
                  placeholder="e.g., Campus Schedule Notice or Midterm Review"
                  value={formState.title}
                  onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                  required
                />
              </div>

              {/* Scope / Course */}
              <div className="space-y-1.5">
                <Label htmlFor="course">Scope</Label>
                <Select
                  value={formState.courseId || 'ORG'}
                  onValueChange={(val) =>
                    setFormState((p) => ({
                      ...p,
                      courseId: val === 'ORG' ? undefined : val,
                    }))
                  }
                >
                  <SelectTrigger id="course">
                    <SelectValue placeholder="Organization-wide" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ORG">Organization-Wide (All Courses)</SelectItem>
                    {coursesData?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        Course: {c.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Target Audience */}
              <div className="space-y-1.5">
                <Label htmlFor="audience">Target Audience</Label>
                <Select
                  value={formState.targetAudience}
                  onValueChange={(val) =>
                    setFormState((p) => ({
                      ...p,
                      targetAudience: val as AnnouncementTargetAudience,
                    }))
                  }
                >
                  <SelectTrigger id="audience">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL_MEMBERS">All Members</SelectItem>
                    <SelectItem value="STUDENTS_ONLY">Students Only</SelectItem>
                    <SelectItem value="INSTRUCTORS_ONLY">Instructors Only</SelectItem>
                    {formState.courseId && (
                      <SelectItem value="ENROLLED_STUDENTS">Enrolled Students Only</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              {/* Status */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="status">Publish Status</Label>
                  <Select
                    value={formState.status}
                    onValueChange={(val) =>
                      setFormState((p) => ({ ...p, status: val as AnnouncementStatus }))
                    }
                  >
                    <SelectTrigger id="status">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PUBLISHED">Publish Immediately</SelectItem>
                      <SelectItem value="DRAFT">Save as Draft</SelectItem>
                      <SelectItem value="SCHEDULED">Schedule for Later</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formState.status === 'SCHEDULED' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="scheduledFor">Schedule Date & Time</Label>
                    <Input
                      id="scheduledFor"
                      type="datetime-local"
                      value={
                        typeof formState.scheduledFor === 'string'
                          ? formState.scheduledFor
                          : ''
                      }
                      onChange={(e) =>
                        setFormState((p) => ({ ...p, scheduledFor: e.target.value }))
                      }
                      required
                    />
                  </div>
                )}
              </div>

              {/* Content */}
              <div className="space-y-1.5">
                <Label htmlFor="content">Announcement Content</Label>
                <Textarea
                  id="content"
                  placeholder="Write announcement details..."
                  rows={5}
                  value={formState.content}
                  onChange={(e) => setFormState((p) => ({ ...p, content: e.target.value }))}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCreateDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Publishing...' : 'Publish Announcement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
