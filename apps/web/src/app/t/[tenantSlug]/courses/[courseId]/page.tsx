'use client';

import { CourseThumbnail } from '@/components/courses/course-thumbnail';
import { Badge } from '@/components/ui/badge';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useCourseDetails, useUpdateCourse } from '@/lib/catalog-query';
import { useCourseCurriculum } from '@/lib/curriculum-query';
import { useDropEnrollment, useMyEnrollment, useSelfEnroll } from '@/lib/enrollment-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit,
  FileText,
  Layers,
  Loader2,
  MoreHorizontal,
  PlayCircle,
  Send,
  UserCheck,
  Users,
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
  const { data: curriculum } = useCourseCurriculum(tenantSlug, courseId);
  const { data: myEnrollment } = useMyEnrollment(tenantSlug, course?.id || '');
  const updateCourseMutation = useUpdateCourse(tenantSlug, course?.id || '');
  const selfEnrollMutation = useSelfEnroll(tenantSlug, course?.id || '');
  const dropEnrollMutation = useDropEnrollment(tenantSlug, course?.id || '');
  const [enrollError, setEnrollError] = React.useState<string | null>(null);
  const [dropDialogOpen, setDropDialogOpen] = React.useState(false);
  const { toast } = useToast();

  const isEnrolled = myEnrollment?.status === 'ACTIVE';
  const isCompleted = myEnrollment?.status === 'COMPLETED';

  const canEdit = Boolean(
    course && (isOwnerOrAdmin || course.instructorMembershipId === currentOrg?.id),
  );

  const handleStatusChange = async (newStatus: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED') => {
    if (!course) return;
    try {
      await updateCourseMutation.mutateAsync({ status: newStatus });
      toast({
        title:
          newStatus === 'PUBLISHED'
            ? 'Course published'
            : newStatus === 'DRAFT'
              ? 'Course reverted to draft'
              : 'Course archived',
      });
    } catch (err) {
      toast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Unable to update course status.',
        variant: 'error',
      });
    }
  };

  const handleSelfEnroll = async () => {
    try {
      setEnrollError(null);
      await selfEnrollMutation.mutateAsync();
      toast({ title: 'Enrolled in course' });
    } catch (err) {
      setEnrollError(err instanceof Error ? err.message : 'Failed to enroll in course');
    }
  };

  const handleConfirmDropCourse = async () => {
    if (!myEnrollment || !course) return;
    try {
      await dropEnrollMutation.mutateAsync({
        enrollmentId: myEnrollment.id,
        data: {},
      });
      setDropDialogOpen(false);
      toast({ title: 'Dropped course' });
    } catch (err) {
      toast({
        title: 'Failed to drop course',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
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
              {error instanceof Error
                ? error.message
                : 'The requested course does not exist or you do not have permission to view it.'}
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

        <div className="flex items-center gap-2">
          {/* Enrollment CTA for Learners */}
          {course.status === 'PUBLISHED' && !isEnrolled && !isCompleted && (
            <Button
              size="sm"
              onClick={handleSelfEnroll}
              disabled={selfEnrollMutation.isPending}
              className="gap-1.5 bg-primary text-primary-foreground"
            >
              {selfEnrollMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              <span>Enroll in Course</span>
            </Button>
          )}

          {isEnrolled && (
            <>
              <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs py-1 px-2.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Enrolled</span>
              </Badge>
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={`/t/${tenantSlug}/courses/${course.id}/assignments`}>
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span>Assignments</span>
                </Link>
              </Button>
              <Button
                asChild
                size="sm"
                variant="default"
                className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
              >
                <Link href={`/t/${tenantSlug}/courses/${course.id}/learn`}>
                  <PlayCircle className="h-4 w-4" />
                  <span>Continue Learning</span>
                </Link>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setDropDialogOpen(true)}
                disabled={dropEnrollMutation.isPending}
                className="text-xs text-muted-foreground hover:text-destructive"
              >
                Drop
              </Button>
            </>
          )}

          {isCompleted && (
            <>
              <Badge className="bg-blue-600 hover:bg-blue-700 text-white gap-1 text-xs py-1 px-2.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Completed</span>
              </Badge>
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={`/t/${tenantSlug}/courses/${course.id}/assignments`}>
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span>Assignments</span>
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={`/t/${tenantSlug}/courses/${course.id}/learn`}>
                  <PlayCircle className="h-4 w-4" />
                  <span>Review Course</span>
                </Link>
              </Button>
            </>
          )}

          {/* Instructor & Admin Controls */}
          {canEdit && (
            <>
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <Link href={`/t/${tenantSlug}/courses/${course.id}/builder`}>
                  <Layers className="h-3.5 w-3.5 text-primary" />
                  <span>Course Builder</span>
                </Link>
              </Button>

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
                  <span>Publish</span>
                </Button>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" variant="outline" className="gap-1.5">
                    <MoreHorizontal className="h-4 w-4" />
                    <span>Manage</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  <DropdownMenuItem asChild>
                    <Link href={`/t/${tenantSlug}/courses/${course.id}/assignments`} className="gap-2 cursor-pointer">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>Assignments</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/t/${tenantSlug}/courses/${course.id}/roster`} className="gap-2 cursor-pointer">
                      <Users className="h-4 w-4 text-primary" />
                      <span>Student Roster</span>
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link href={`/t/${tenantSlug}/courses/${course.id}/edit`} className="gap-2 cursor-pointer">
                      <Edit className="h-4 w-4" />
                      <span>Edit Details</span>
                    </Link>
                  </DropdownMenuItem>
                  {(course.status === 'PUBLISHED' || course.status !== 'ARCHIVED') && (
                    <DropdownMenuSeparator />
                  )}
                  {course.status === 'PUBLISHED' && (
                    <DropdownMenuItem
                      onClick={() => handleStatusChange('DRAFT')}
                      disabled={updateCourseMutation.isPending}
                      className="cursor-pointer"
                    >
                      Revert to Draft
                    </DropdownMenuItem>
                  )}
                  {course.status !== 'ARCHIVED' && (
                    <DropdownMenuItem
                      onClick={() => handleStatusChange('ARCHIVED')}
                      disabled={updateCourseMutation.isPending}
                      className="gap-2 text-destructive focus:text-destructive cursor-pointer"
                    >
                      <Archive className="h-4 w-4" />
                      <span>Archive Course</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      {enrollError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-xs text-destructive flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{enrollError}</span>
        </div>
      )}

      {/* Course Overview Card */}
      <Card className="border-border/80 overflow-hidden shadow-sm">
        <CourseThumbnail
          title={course.title}
          thumbnailUrl={course.thumbnailUrl}
          className="max-h-72"
        />
        <div className="bg-primary text-primary-foreground p-7 md:p-9 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
              {course.category}
            </span>
            <span className="inline-flex items-center rounded-full border border-white/25 px-3 py-0.5 text-xs font-semibold">
              {course.status}
            </span>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">
              {course.title}
            </h1>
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
                <p className="text-sm font-semibold text-foreground">
                  {course.instructorName || 'Assigned Instructor'}
                </p>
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

            {course.capacity && (
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center text-muted-foreground shrink-0">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Class Capacity</p>
                  <p className="text-sm font-semibold text-foreground">
                    {course.capacity} maximum enrolled students
                  </p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Course Curriculum Section */}
      <Card className="border border-border">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="space-y-1">
            <CardTitle className="text-lg flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              <span>Curriculum & Lessons</span>
            </CardTitle>
            <CardDescription>
              {curriculum?.modules.length ?? 0}{' '}
              {curriculum?.modules.length === 1 ? 'section' : 'sections'} organized in this course
            </CardDescription>
          </div>

          {canEdit && (
            <Button asChild size="sm" variant="default" className="gap-1.5">
              <Link href={`/t/${tenantSlug}/courses/${course.id}/builder`}>
                <Layers className="h-4 w-4" />
                <span>Open Course Builder</span>
              </Link>
            </Button>
          )}
        </CardHeader>

        <CardContent>
          {!curriculum?.modules || curriculum.modules.length === 0 ? (
            <div className="text-center py-8 border border-dashed rounded-lg space-y-2">
              <Layers className="h-8 w-8 text-muted-foreground mx-auto" />
              <p className="text-sm font-medium text-foreground">No sections created yet</p>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                {canEdit
                  ? 'Launch the Course Builder to add sections, create markdown lessons, and embed videos.'
                  : 'The instructor has not added learning material to this course yet.'}
              </p>
              {canEdit && (
                <Button asChild size="sm" className="mt-2">
                  <Link href={`/t/${tenantSlug}/courses/${course.id}/builder`}>
                    Build Curriculum
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {curriculum.modules.map((mod, modIdx) => (
                <div key={mod.id} className="border rounded-lg p-3 bg-muted/20">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-sm text-foreground">
                      {modIdx + 1}. {mod.title}
                    </h4>
                    <span className="text-xs text-muted-foreground">
                      {mod.lessons.length} {mod.lessons.length === 1 ? 'lesson' : 'lessons'}
                    </span>
                  </div>

                  {mod.lessons.length > 0 ? (
                    <div className="space-y-1.5 pl-3 border-l-2 border-primary/30">
                      {mod.lessons.map((lesson) => (
                        <Link
                          key={lesson.id}
                          href={`/t/${tenantSlug}/courses/${course.id}/learn?lesson=${lesson.id}`}
                          className="flex items-center justify-between py-1 text-xs text-muted-foreground hover:text-foreground transition-colors group"
                        >
                          <span className="group-hover:underline text-foreground">
                            {lesson.title}
                          </span>
                          <Badge
                            variant={lesson.status === 'PUBLISHED' ? 'success' : 'secondary'}
                            className="text-[10px] h-4 px-1"
                          >
                            {lesson.status}
                          </Badge>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic pl-3">
                      No lessons in this section
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={dropDialogOpen}
        onOpenChange={setDropDialogOpen}
        title="Drop this course?"
        description="You will be unenrolled from this course. You can always enroll again later if enrollment is open."
        confirmLabel="Drop Course"
        isPending={dropEnrollMutation.isPending}
        onConfirm={handleConfirmDropCourse}
      />
    </div>
  );
}
