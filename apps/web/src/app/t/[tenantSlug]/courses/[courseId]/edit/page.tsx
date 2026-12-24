'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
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
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/lib/api-client';
import { useCourseDetails, useDeleteCourse, useUpdateCourse } from '@/lib/catalog-query';
import { useTenantMembers, useUserOrganizations } from '@/lib/tenancy-query';
import type { CourseCategory, CourseStatus } from '@learnsphere/shared';
import { AlertCircle, ArrowLeft, Globe, Layers, Loader2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';

export default function EditCoursePage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = (params.tenantSlug as string) || '';
  const courseId = (params.courseId as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(userRole);

  const { data: members } = useTenantMembers(tenantSlug);
  const eligibleInstructors = React.useMemo(() => {
    if (!members) return [];
    return members.filter((m) => ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(m.role));
  }, [members]);

  const {
    data: course,
    isLoading,
    isError,
    error: fetchError,
  } = useCourseDetails(tenantSlug, courseId);
  const updateCourseMutation = useUpdateCourse(tenantSlug, course?.id || '');
  const deleteCourseMutation = useDeleteCourse(tenantSlug);

  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [thumbnailUrl, setThumbnailUrl] = React.useState('');
  const [category, setCategory] = React.useState<CourseCategory>('ENGINEERING');
  const [status, setStatus] = React.useState<CourseStatus>('DRAFT');
  const [instructorMembershipId, setInstructorMembershipId] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const { toast } = useToast();

  // Initialize form when course data loads
  React.useEffect(() => {
    if (course) {
      setTitle(course.title);
      setDescription(course.description || '');
      setThumbnailUrl(course.thumbnailUrl || '');
      setCategory(course.category);
      setStatus(course.status);
      setInstructorMembershipId(course.instructorMembershipId);
    }
  }, [course]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    setError(null);

    try {
      const updated = await updateCourseMutation.mutateAsync({
        title: title.trim(),
        description: description.trim() || undefined,
        thumbnailUrl: thumbnailUrl.trim() || null,
        category,
        status,
        instructorMembershipId: isOwnerOrAdmin ? instructorMembershipId : undefined,
      });

      toast({ title: 'Course updated' });
      router.push(`/t/${tenantSlug}/courses/${updated.slug}`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to update course');
      }
    }
  };

  const handleConfirmDelete = async () => {
    if (!course) return;
    try {
      await deleteCourseMutation.mutateAsync(course.id);
      setDeleteDialogOpen(false);
      toast({ title: 'Course deleted' });
      router.push(`/t/${tenantSlug}/courses`);
    } catch (err: unknown) {
      setDeleteDialogOpen(false);
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to delete course');
      }
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Skeleton className="h-9 w-32" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !course) {
    return (
      <div className="max-w-md mx-auto text-center p-6 space-y-4">
        <AlertCircle className="h-10 w-10 text-destructive mx-auto" />
        <h2 className="text-lg font-bold">Course Not Found</h2>
        <p className="text-sm text-muted-foreground">
          {fetchError instanceof Error ? fetchError.message : 'Unable to locate course for editing'}
        </p>
        <Button asChild size="sm">
          <Link href={`/t/${tenantSlug}/courses`}>Return to Catalog</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href={`/t/${tenantSlug}/courses/${course.slug}`}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Details</span>
          </Link>
        </Button>

        <Button size="sm" variant="outline" asChild className="gap-1.5">
          <Link href={`/t/${tenantSlug}/courses/${course.id}/builder`}>
            <Layers className="h-4 w-4 text-primary" />
            <span>Open Course Builder</span>
          </Link>
        </Button>
      </div>

      <Card className="border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-xl font-bold">Edit Course</CardTitle>
          <CardDescription>
            Update course details, publishing status, and assigned instructor
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="edit-title">Course Title</Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
                maxLength={120}
                disabled={updateCourseMutation.isPending}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-category">Category</Label>
                <Select
                  value={category}
                  onValueChange={(val) => setCategory(val as CourseCategory)}
                  disabled={updateCourseMutation.isPending}
                >
                  <SelectTrigger id="edit-category">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ENGINEERING">Engineering</SelectItem>
                    <SelectItem value="DESIGN">Design</SelectItem>
                    <SelectItem value="BUSINESS">Business</SelectItem>
                    <SelectItem value="SCIENCE">Science</SelectItem>
                    <SelectItem value="HUMANITIES">Humanities</SelectItem>
                    <SelectItem value="OTHER">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-status">Status</Label>
                <Select
                  value={status}
                  onValueChange={(val) => setStatus(val as CourseStatus)}
                  disabled={updateCourseMutation.isPending}
                >
                  <SelectTrigger id="edit-status">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DRAFT">Draft</SelectItem>
                    <SelectItem value="PUBLISHED">Published</SelectItem>
                    <SelectItem value="ARCHIVED">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {isOwnerOrAdmin && eligibleInstructors.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="edit-instructor">Assigned Instructor</Label>
                <Select
                  value={instructorMembershipId}
                  onValueChange={setInstructorMembershipId}
                  disabled={updateCourseMutation.isPending}
                >
                  <SelectTrigger id="edit-instructor">
                    <SelectValue placeholder="Select Instructor" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleInstructors.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="edit-desc">Description</Label>
              <textarea
                id="edit-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                disabled={updateCourseMutation.isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-thumbnail">Thumbnail URL</Label>
              <div className="relative">
                <Input
                  id="edit-thumbnail"
                  type="url"
                  placeholder="https://..."
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  disabled={updateCourseMutation.isPending}
                />
                <Globe className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </CardContent>

          <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDeleteDialogOpen(true)}
              disabled={deleteCourseMutation.isPending || updateCourseMutation.isPending}
              className="gap-1.5"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete Course</span>
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => router.back()}
                disabled={updateCourseMutation.isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateCourseMutation.isPending || !title}>
                {updateCourseMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </CardFooter>
        </form>
      </Card>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete this course?"
        description="This will permanently delete the course and all its lessons. This action cannot be undone."
        confirmLabel="Delete Course"
        isPending={deleteCourseMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
