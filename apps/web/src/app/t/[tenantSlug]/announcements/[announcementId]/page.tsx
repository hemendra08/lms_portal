'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  useAnnouncementDetails,
  useDeleteAnnouncement,
  useUpdateAnnouncement,
} from '@/lib/notifications-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Loader2,
  RefreshCw,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import React, { useState } from 'react';

export default function AnnouncementDetailPage() {
  const params = useParams() as { tenantSlug: string; announcementId: string };
  const { tenantSlug, announcementId } = params;
  const router = useRouter();

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const { data: userOrgs } = useUserOrganizations();
  const currentMembership = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentMembership?.role || 'STUDENT';

  const { data: announcement, isLoading, isError, error, refetch } = useAnnouncementDetails(
    tenantSlug,
    announcementId,
  );

  const { toast } = useToast();
  const deleteMutation = useDeleteAnnouncement(tenantSlug);
  const updateMutation = useUpdateAnnouncement(tenantSlug, announcementId);

  const handlePublishNow = async () => {
    try {
      await updateMutation.mutateAsync({ status: 'PUBLISHED', scheduledFor: null });
      toast({
        variant: 'success',
        title: 'Announcement published',
        description: 'Notification alerts are being sent to target members.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'error',
        title: 'Publish failed',
        description: err instanceof Error ? err.message : 'Unable to publish announcement.',
      });
    }
  };

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(announcementId);
      toast({
        variant: 'success',
        title: 'Announcement deleted',
      });
      router.push(`/t/${tenantSlug}/announcements`);
    } catch (err: unknown) {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete announcement.',
      });
    }
  };

  const isStaff = userRole === 'OWNER' || userRole === 'ADMIN';
  const isAuthor =
    userRole === 'INSTRUCTOR' &&
    Boolean(announcement && currentMembership?.id && announcement.authorMembershipId === currentMembership.id);
  const canDelete = isStaff || isAuthor;

  // 1. Error state
  if (isError) {
    return (
      <div className="flex-1 p-6 md:p-10 max-w-4xl mx-auto space-y-6">
        <Button variant="ghost" size="sm" asChild className="gap-2 -ml-2 text-muted-foreground">
          <Link href={`/t/${tenantSlug}/announcements`}>
            <ArrowLeft className="h-4 w-4" /> Back to Announcements
          </Link>
        </Button>

        <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-6 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
          <h2 className="text-lg font-semibold text-destructive">Announcement Not Found</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {error instanceof Error
              ? error.message
              : 'This announcement does not exist or you do not have permission to view it.'}
          </p>
          <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Try Again
          </Button>
        </div>
      </div>
    );
  }

  // 2. Loading state
  if (isLoading || !announcement) {
    return (
      <div className="flex-1 p-6 md:p-10 max-w-4xl mx-auto space-y-6">
        <Skeleton className="h-8 w-40" />
        <Card className="p-6 space-y-4">
          <Skeleton className="h-8 w-3/4" />
          <div className="flex gap-2">
            <Skeleton className="h-5 w-20" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-32 w-full" />
        </Card>
      </div>
    );
  }

  return (
    <div className="flex-1 p-6 md:p-10 max-w-4xl mx-auto space-y-6">
      {/* Back button */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild className="gap-2 -ml-2 text-muted-foreground">
          <Link href={`/t/${tenantSlug}/announcements`}>
            <ArrowLeft className="h-4 w-4" /> Back to Announcements
          </Link>
        </Button>

        {canDelete && (
          <div className="flex items-center gap-2">
            {announcement.status !== 'PUBLISHED' && announcement.status !== 'ARCHIVED' && (
              <Button
                variant="default"
                size="sm"
                onClick={handlePublishNow}
                disabled={updateMutation.isPending}
                className="gap-2"
              >
                {updateMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Publish Now
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDeleteDialogOpen(true)}
              className="gap-2"
            >
              <Trash2 className="h-4 w-4" /> Delete Announcement
            </Button>
          </div>
        )}
      </div>

      {/* Main Announcement Card */}
      <Card className="border shadow-sm bg-card">
        <CardHeader className="space-y-3 border-b pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="text-xs px-2 py-0.5 capitalize">
              {announcement.status.toLowerCase()}
            </Badge>
            <Badge variant="outline" className="text-xs px-2 py-0.5">
              Audience: {announcement.targetAudience.replace('_', ' ')}
            </Badge>
            {announcement.courseTitle && (
              <Badge variant="secondary" className="text-xs px-2 py-0.5">
                Course: {announcement.courseTitle}
              </Badge>
            )}
          </div>

          <CardTitle className="text-2xl font-bold tracking-tight text-foreground">
            {announcement.title}
          </CardTitle>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
            <div className="flex items-center gap-1.5">
              <User className="h-3.5 w-3.5" />
              <span>
                Posted by{' '}
                <strong className="font-medium text-foreground">
                  {announcement.authorName || 'Staff'}
                </strong>{' '}
                ({announcement.authorRole || 'Instructor'})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5" />
              <span>
                Published on{' '}
                {new Date(
                  announcement.publishedAt || announcement.createdAt,
                ).toLocaleDateString(undefined, {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="prose dark:prose-invert max-w-none text-sm md:text-base leading-relaxed whitespace-pre-line text-foreground/90">
            {announcement.content}
          </div>
        </CardContent>
      </Card>

      {/* Delete Confirmation Modal */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Announcement</DialogTitle>
            <DialogDescription>
              Are you sure you want to permanently remove this announcement? Members will no
              longer see it in their announcements board.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDeleteDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <Trash2 className="h-4 w-4 mr-1" />
              )}
              Confirm Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
