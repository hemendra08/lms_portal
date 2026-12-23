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
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api-client';
import { useDropEnrollment, useMyLearning } from '@/lib/enrollment-query';
import type { EnrollmentResponse } from '@learnsphere/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  GraduationCap,
  Loader2,
  PlayCircle,
  RotateCcw,
  Search,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

export default function MyLearningPage() {
  const params = useParams();
  const tenantSlug = (params.slug as string) || (params.tenantSlug as string);

  const [activeTab, setActiveTab] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'DROPPED'>('ALL');
  const [search, setSearch] = useState('');

  const { toast } = useToast();
  const queryClient = useQueryClient();

  // Drop course modal state
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [dropReason, setDropReason] = useState('');
  const [reenrollingCourseId, setReenrollingCourseId] = useState<string | null>(null);

  const filterStatus = activeTab === 'ALL' ? undefined : activeTab;
  const {
    data: enrollments,
    isLoading,
    error,
  } = useMyLearning(tenantSlug, {
    status: filterStatus,
    search: search ? search : undefined,
  });

  const dropMutation = useDropEnrollment(tenantSlug, selectedCourseId || '');
  const reenrollMutation = useMutation({
    mutationFn: async (courseId: string) => {
      return apiFetch<EnrollmentResponse>(`/api/v1/t/${tenantSlug}/courses/${courseId}/enroll`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    onSuccess: (_res, courseId) => {
      queryClient.invalidateQueries({ queryKey: ['my-learning', tenantSlug] });
      queryClient.invalidateQueries({ queryKey: ['my-enrollment', tenantSlug, courseId] });
      queryClient.invalidateQueries({ queryKey: ['roster', tenantSlug, courseId] });
    },
  });

  const handleOpenDropModal = (enrollmentId: string, courseId: string) => {
    setSelectedEnrollmentId(enrollmentId);
    setSelectedCourseId(courseId);
    setDropReason('');
    setDropModalOpen(true);
  };

  const handleConfirmDrop = async () => {
    if (!selectedEnrollmentId || !selectedCourseId) return;
    try {
      await dropMutation.mutateAsync({
        enrollmentId: selectedEnrollmentId,
        data: { reason: dropReason.trim() || undefined },
      });
      setDropModalOpen(false);
      toast({
        variant: 'success',
        title: 'Course dropped',
        description: 'Your enrollment status has been updated to Dropped.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'error',
        title: 'Failed to drop course',
        description: err instanceof Error ? err.message : 'Unable to drop this course.',
      });
    }
  };

  const handleReenroll = async (courseId: string) => {
    try {
      setReenrollingCourseId(courseId);
      await reenrollMutation.mutateAsync(courseId);
      toast({
        variant: 'success',
        title: 'Re-enrolled in course',
        description: 'Your course access is active again.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'error',
        title: 'Re-enrollment failed',
        description: err instanceof Error ? err.message : 'Unable to re-enroll in this course.',
      });
    } finally {
      setReenrollingCourseId(null);
    }
  };

  const filteredEnrollments = (enrollments || []).filter((e) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    const courseTitle = e.course?.title.toLowerCase() || '';
    const instructor = e.course?.instructorName?.toLowerCase() || '';
    return courseTitle.includes(term) || instructor.includes(term);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <BookmarkCheck className="h-6 w-6 text-primary" />
            <span>My Learning</span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Track your enrolled courses, resume lessons, and manage your learning progress.
          </p>
        </div>
        <Button asChild variant="outline" className="gap-2 self-start md:self-auto">
          <Link href={`/t/${tenantSlug}/courses`}>
            <BookOpen className="h-4 w-4" />
            <span>Browse Catalog</span>
          </Link>
        </Button>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-lg w-fit">
          <Button
            size="sm"
            variant={activeTab === 'ALL' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setActiveTab('ALL')}
          >
            All Courses
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'ACTIVE' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setActiveTab('ACTIVE')}
          >
            In Progress
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'COMPLETED' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setActiveTab('COMPLETED')}
          >
            Completed
          </Button>
          <Button
            size="sm"
            variant={activeTab === 'DROPPED' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setActiveTab('DROPPED')}
          >
            Dropped
          </Button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search my courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
        </div>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Loading your enrolled courses...</p>
        </div>
      )}

      {/* Error state */}
      {error && !isLoading && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
          <h3 className="mt-2 text-sm font-semibold text-destructive">Failed to load courses</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {error instanceof Error
              ? error.message
              : 'An error occurred fetching your learning data.'}
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !error && filteredEnrollments.length === 0 && (
        <Card className="border-dashed border-2 text-center py-12">
          <CardHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-2">
              <GraduationCap className="h-6 w-6" />
            </div>
            <CardTitle className="text-lg">No courses found</CardTitle>
            <CardDescription className="max-w-md mx-auto">
              {search
                ? 'No enrolled courses match your search criteria.'
                : activeTab === 'ACTIVE'
                  ? 'You do not have any active in-progress courses.'
                  : activeTab === 'COMPLETED'
                    ? 'You have not completed any courses yet.'
                    : activeTab === 'DROPPED'
                      ? 'No dropped courses on record.'
                      : 'You have not enrolled in any courses in this organization yet.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Button asChild>
              <Link href={`/t/${tenantSlug}/courses`}>
                <BookOpen className="mr-2 h-4 w-4" />
                <span>Explore Course Catalog</span>
              </Link>
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Course Grid */}
      {!isLoading && !error && filteredEnrollments.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filteredEnrollments.map((enrollment) => {
            const course = enrollment.course;
            if (!course) return null;

            return (
              <Card
                key={enrollment.id}
                className="group flex flex-col justify-between overflow-hidden hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <CourseThumbnail title={course.title} thumbnailUrl={course.thumbnailUrl} />

                {/* Top Category & Status Row */}
                <div className="p-5 pb-0 flex items-center justify-between gap-2">
                  <Badge variant="secondary" className="text-xs font-semibold">
                    {course.category}
                  </Badge>
                  {enrollment.status === 'ACTIVE' && (
                    <Badge className="bg-primary text-primary-foreground gap-1 text-xs">
                      <Clock className="h-3 w-3" />
                      <span>In Progress</span>
                    </Badge>
                  )}
                  {enrollment.status === 'COMPLETED' && (
                    <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Completed</span>
                    </Badge>
                  )}
                  {enrollment.status === 'DROPPED' && (
                    <Badge
                      variant="outline"
                      className="border-destructive text-destructive gap-1 text-xs"
                    >
                      <span>Dropped</span>
                    </Badge>
                  )}
                </div>

                {/* Course Body */}
                <CardHeader className="p-5 pt-4 pb-2">
                  <CardTitle className="text-lg font-bold line-clamp-1">
                    <Link
                      href={`/t/${tenantSlug}/courses/${course.id}`}
                      className="hover:text-primary transition-colors"
                    >
                      {course.title}
                    </Link>
                  </CardTitle>
                  <CardDescription className="line-clamp-2 text-sm leading-relaxed">
                    {course.description || 'No description provided.'}
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-5 pt-2 flex-1 flex flex-col justify-end text-xs text-muted-foreground space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      <span>{course.instructorName || 'Instructor'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Enrolled on {new Date(enrollment.enrolledAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Progress Indicator */}
                  {enrollment.progress && (
                    <div className="space-y-1 pt-1 border-t">
                      <div className="flex items-center justify-between text-[11px] font-medium text-foreground">
                        <span>Progress ({enrollment.progress.progressPercentage}%)</span>
                        <span className="text-muted-foreground">
                          {enrollment.progress.completedLessons}/{enrollment.progress.totalLessons}{' '}
                          lessons
                        </span>
                      </div>
                      <Progress value={enrollment.progress.progressPercentage} className="h-1.5" />
                      {enrollment.status === 'ACTIVE' && (
                        <p className="text-[10px] text-muted-foreground">
                          {enrollment.progress.remainingLessons} remaining
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>

                {/* Card Footer Actions */}
                <CardFooter className="p-4 pt-2 border-t flex items-center justify-between gap-2">
                  {enrollment.status === 'ACTIVE' && (
                    <>
                      <Button
                        asChild
                        size="sm"
                        className="w-full gap-1.5 bg-emerald-600 hover:bg-emerald-700"
                      >
                        <Link
                          href={`/t/${tenantSlug}/courses/${course.id}/learn${
                            enrollment.lastAccessedLessonId
                              ? `?lesson=${enrollment.lastAccessedLessonId}`
                              : ''
                          }`}
                        >
                          <PlayCircle className="h-4 w-4" />
                          <span>Resume Learning</span>
                        </Link>
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-xs text-muted-foreground hover:text-destructive"
                        onClick={() => handleOpenDropModal(enrollment.id, course.id)}
                      >
                        Drop
                      </Button>
                    </>
                  )}

                  {enrollment.status === 'COMPLETED' && (
                    <Button asChild size="sm" variant="outline" className="w-full gap-1.5">
                      <Link
                        href={`/t/${tenantSlug}/courses/${course.id}/learn${
                          enrollment.lastAccessedLessonId
                            ? `?lesson=${enrollment.lastAccessedLessonId}`
                            : ''
                        }`}
                      >
                        <PlayCircle className="h-4 w-4" />
                        <span>Review Lessons</span>
                      </Link>
                    </Button>
                  )}

                  {enrollment.status === 'DROPPED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full gap-1.5 text-primary hover:text-primary"
                      onClick={() => handleReenroll(course.id)}
                      disabled={reenrollingCourseId === course.id}
                    >
                      {reenrollingCourseId === course.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" />
                      )}
                      <span>Re-enroll</span>
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Drop Course Confirmation */}
      <Dialog open={dropModalOpen} onOpenChange={setDropModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Drop Course</DialogTitle>
            <DialogDescription>
              Are you sure you want to drop this course? Your enrollment status will become Dropped,
              and you will no longer receive course updates. You can re-enroll at any time.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <Label htmlFor="drop-reason" className="text-xs">
              Reason for dropping (Optional)
            </Label>
            <Input
              id="drop-reason"
              placeholder="e.g. Schedule conflict, taking other courses..."
              value={dropReason}
              onChange={(e) => setDropReason(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDropModalOpen(false)}>
              Keep Enrolled
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDrop}
              disabled={dropMutation.isPending}
            >
              {dropMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <span>Confirm Drop</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
