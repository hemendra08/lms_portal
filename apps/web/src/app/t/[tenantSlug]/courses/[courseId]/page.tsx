'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourseDetails, useUpdateCourse } from '@/lib/catalog-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  Edit,
  Layers,
  Loader2,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function CourseDetailsPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';
  const courseId = (params.courseId as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(userRole);

  const { data: course, isLoading, isError, error } = useCourseDetails(tenantSlug, courseId);
  const updateCourseMutation = useUpdateCourse(tenantSlug, course?.id || '');

  const canEdit = Boolean(course && (isOwnerOrAdmin || course.instructorMembershipId === currentOrg?.id));

  const handleStatusChange = async (newStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') => {
    if (!course) return;
    await updateCourseMutation.mutateAsync({ status: newStatus });
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-9 w-32" />
        <Card className="border-border">
          <CardHeader className="space-y-3">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !course) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-4">
        <Card className="max-w-md w-full border-destructive/20 text-center p-6">
          <CardHeader className="space-y-2 items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl font-bold">Course Unavailable</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : 'The requested course does not exist or you do not have permission to view it.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center pt-2">
            <Button asChild size="sm" variant="outline">
              <Link href={`/t/${tenantSlug}/courses`}>Back to Catalog</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href={`/t/${tenantSlug}/courses`}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Courses</span>
          </Link>
        </Button>

        {canEdit && (
          <div className="flex items-center gap-2">
            {course.status === 'DRAFT' && (
              <Button
                size="sm"
                variant="default"
                onClick={() => handleStatusChange('PUBLISHED')}
                disabled={updateCourseMutation.isPending}
                className="gap-1.5"
              >
                {updateCourseMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Publish Course</span>
              </Button>
            )}

            {course.status === 'PUBLISHED' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleStatusChange('DRAFT')}
                disabled={updateCourseMutation.isPending}
              >
                Revert to Draft
              </Button>
            )}

            {course.status !== 'ARCHIVED' && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleStatusChange('ARCHIVED')}
                disabled={updateCourseMutation.isPending}
                className="gap-1.5 text-muted-foreground hover:text-destructive"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Archive</span>
              </Button>
            )}

            <Button asChild size="sm" variant="secondary" className="gap-1.5">
              <Link href={`/t/${tenantSlug}/courses/${course.id}/edit`}>
                <Edit className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Course Overview Card */}
      <Card className="border-border shadow-sm">
        <div className="h-48 bg-gradient-to-r from-primary/10 via-secondary to-primary/5 p-6 flex flex-col justify-between border-b border-border/50">
          <div className="flex items-center justify-between">
            <Badge variant="outline" className="font-semibold uppercase text-xs bg-background/80">
              {course.category}
            </Badge>
            <Badge
              variant={
                course.status === 'PUBLISHED'
                  ? 'success'
                  : course.status === 'DRAFT'
                    ? 'warning'
                    : 'outline'
              }
              className="text-xs uppercase font-semibold"
            >
              {course.status}
            </Badge>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold text-foreground tracking-tight">
              {course.title}
            </h1>
            <p className="font-mono text-xs text-muted-foreground">/courses/{course.slug}</p>
          </div>
        </div>

        <CardContent className="space-y-6 pt-6">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-foreground uppercase tracking-wider">
              About this course
            </h3>
            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
              {course.description || 'No description provided for this course yet.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border/50 pt-4">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                {course.instructorName ? course.instructorName[0] : 'I'}
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Lead Instructor</p>
                <p className="text-sm font-semibold text-foreground">{course.instructorName || 'Assigned Instructor'}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center text-muted-foreground shrink-0">
                <Calendar className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Created Date</p>
                <p className="text-sm font-medium text-foreground">
                  {new Date(course.createdAt).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Curriculum Milestone Placeholder */}
      <Card className="border-dashed border-2 border-border p-6 text-center space-y-2">
        <Layers className="h-8 w-8 text-muted-foreground mx-auto" />
        <h3 className="font-semibold text-foreground">Curriculum Sections & Lessons</h3>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          Sections and lessons for this course will be authorable in Milestone 09: Lesson Content & Curriculum Builder.
        </p>
      </Card>
    </div>
  );
}
