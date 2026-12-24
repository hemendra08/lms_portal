'use client';

import { CourseThumbnail } from '@/components/courses/course-thumbnail';
import { InstructorDashboardView } from '@/components/dashboard/instructor-dashboard-view';
import { OrganizationDashboardView } from '@/components/dashboard/organization-dashboard-view';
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
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { useTenantCourses } from '@/lib/catalog-query';
import { useMyLearning } from '@/lib/enrollment-query';
import { useTenantProfile, useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  GraduationCap,
  PlayCircle,
  Search,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function TenantDashboardPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: session, isPending: isSessionLoading } = useSession();
  const { data: tenant, isLoading: isTenantLoading } = useTenantProfile(tenantSlug);
  const { data: userOrgs } = useUserOrganizations();

  // Queries for student data
  const {
    data: enrollments,
    isLoading: isEnrollmentsLoading,
    error: enrollmentsError,
  } = useMyLearning(tenantSlug);

  // Queries for tenant catalog
  const { data: catalogCourses, isLoading: isCatalogLoading } = useTenantCourses(tenantSlug, {
    status: 'PUBLISHED',
  });

  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOrgAdmin = ['OWNER', 'ADMIN'].includes(userRole);
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  // Role toggle: Admins/Owners see Organization Overview, Instructors see Instructor Hub, Students see Student View
  const [viewMode, setViewMode] = React.useState<'ORGANIZATION' | 'INSTRUCTOR' | 'STUDENT'>(
    'STUDENT',
  );

  React.useEffect(() => {
    if (isOrgAdmin) {
      setViewMode('ORGANIZATION');
    } else if (isInstructorOrHigher) {
      setViewMode('INSTRUCTOR');
    }
  }, [isOrgAdmin, isInstructorOrHigher]);

  // Search & filter state for enrolled courses
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<
    'ALL' | 'ACTIVE' | 'COMPLETED' | 'DROPPED'
  >('ALL');

  // Real statistics derived from database
  const totalEnrolled = enrollments?.length ?? 0;
  const activeEnrollments = enrollments?.filter((e) => e.status === 'ACTIVE') ?? [];
  const completedEnrollments = enrollments?.filter((e) => e.status === 'COMPLETED') ?? [];
  const activeCount = activeEnrollments.length;
  const completedCount = completedEnrollments.length;
  const catalogCount = catalogCourses?.length ?? 0;

  // The student's primary "Continue Learning" course (most recent active enrollment)
  const continueLearningEnrollment = activeEnrollments[0] ?? null;
  const continueLearningCourse = continueLearningEnrollment?.course ?? null;

  // Filtered enrolled courses
  const filteredEnrollments = (enrollments || []).filter((e) => {
    const matchesStatus = statusFilter === 'ALL' || e.status === statusFilter;
    const matchesSearch =
      !searchQuery.trim() ||
      (e.course?.title.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
      (e.course?.instructorName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false);
    return matchesStatus && matchesSearch;
  });

  // Recommended catalog courses (not yet enrolled)
  const enrolledCourseIdSet = new Set((enrollments || []).map((e) => e.courseId));
  const availableToEnroll = (catalogCourses || []).filter((c) => !enrolledCourseIdSet.has(c.id));

  const isLoading = isSessionLoading || isTenantLoading || isEnrollmentsLoading;

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* 1. Editorial Page Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-2">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Welcome back, {session?.user?.name || 'there'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {tenant ? tenant.name : 'Dashboard'}
          </h1>
        </div>

        {/* Action Controls & Role Switcher */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isOrgAdmin ? (
            <div className="flex items-center bg-secondary/80 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setViewMode('ORGANIZATION')}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'ORGANIZATION'
                    ? 'bg-card shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Overview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('INSTRUCTOR')}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'INSTRUCTOR'
                    ? 'bg-card shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Teaching
              </button>
              <button
                type="button"
                onClick={() => setViewMode('STUDENT')}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'STUDENT'
                    ? 'bg-card shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Learning
              </button>
            </div>
          ) : isInstructorOrHigher ? (
            <div className="flex items-center bg-secondary/80 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setViewMode('INSTRUCTOR')}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'INSTRUCTOR'
                    ? 'bg-card shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Teaching
              </button>
              <button
                type="button"
                onClick={() => setViewMode('STUDENT')}
                className={`px-3.5 py-1.5 rounded-lg font-medium transition-all ${
                  viewMode === 'STUDENT'
                    ? 'bg-card shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Learning
              </button>
            </div>
          ) : null}

          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/courses`}>
              <Compass className="h-4 w-4" />
              <span>Browse Courses</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Main Dashboard Views */}
      {isOrgAdmin && viewMode === 'ORGANIZATION' ? (
        <OrganizationDashboardView tenantSlug={tenantSlug} />
      ) : isInstructorOrHigher && viewMode === 'INSTRUCTOR' ? (
        <InstructorDashboardView tenantSlug={tenantSlug} userRole={userRole} />
      ) : (
        <>
          {/* 3. Learning Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <Card className="p-1">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  Enrolled Courses
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-primary">
                  <BookCheck className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-3xl font-bold tabular-nums text-foreground">
                    {totalEnrolled}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="p-1">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  In Progress
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  <Clock className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-3xl font-bold tabular-nums text-foreground">
                    {activeCount}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="p-1">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  Completed
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300">
                  <Award className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-3xl font-bold tabular-nums text-foreground">
                    {completedCount}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="p-1">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold text-muted-foreground">
                  Available Courses
                </CardTitle>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
                  <Compass className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                {isCatalogLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-3xl font-bold tabular-nums text-foreground">
                    {catalogCount}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* 4. Continue Learning (Rich Contrast Spotlight Card) */}
          {continueLearningCourse && (
            <div className="rounded-3xl bg-primary text-primary-foreground p-7 md:p-9 shadow-md">
              <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-3.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">
                      <PlayCircle className="h-3.5 w-3.5" />
                      Continue Learning
                    </span>
                    <span className="inline-flex items-center rounded-full border border-white/20 px-2.5 py-0.5 text-xs font-medium text-primary-foreground/90">
                      {continueLearningCourse.category}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
                      {continueLearningCourse.title}
                    </h2>
                    <p className="text-sm text-primary-foreground/80 line-clamp-2 mt-1.5">
                      {continueLearningCourse.description ||
                        'Pick up right where you left off in this course.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-primary-foreground/80">
                    <User className="h-3.5 w-3.5" />
                    <span>{continueLearningCourse.instructorName || 'Instructor'}</span>
                  </div>

                  {/* Course Progress Indicator */}
                  <div className="space-y-2 pt-2 max-w-md">
                    <div className="flex items-center justify-between text-xs font-medium text-primary-foreground/90">
                      <span>Progress</span>
                      <span>
                        {continueLearningEnrollment?.progress?.progressPercentage || 0}% ·{' '}
                        {continueLearningEnrollment?.progress?.completedLessons || 0}/
                        {continueLearningEnrollment?.progress?.totalLessons || 0} lessons
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white transition-all"
                        style={{
                          width: `${continueLearningEnrollment?.progress?.progressPercentage || 0}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 w-full md:w-auto shrink-0">
                  <Button
                    asChild
                    size="lg"
                    variant="secondary"
                    className="gap-2 font-semibold shadow-sm"
                  >
                    <Link
                      href={`/t/${tenantSlug}/courses/${continueLearningCourse.id}/learn${
                        continueLearningEnrollment?.lastAccessedLessonId
                          ? `?lesson=${continueLearningEnrollment.lastAccessedLessonId}`
                          : ''
                      }`}
                    >
                      <PlayCircle className="h-5 w-5 text-primary" />
                      <span>Resume Lesson</span>
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
                  >
                    <Link href={`/t/${tenantSlug}/courses/${continueLearningCourse.id}`}>
                      <span>View Syllabus</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* 5. Error State */}
          {enrollmentsError && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-3">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">Unable to fetch enrolled courses</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {enrollmentsError instanceof Error
                    ? enrollmentsError.message
                    : 'An unexpected error occurred.'}
                </p>
              </div>
            </div>
          )}

          {/* 6. Enrolled Courses Section with Search & Filter */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
                  <BookOpen className="h-5 w-5 text-primary" />
                  <span>My Enrolled Courses</span>
                </h2>
                <p className="text-xs text-muted-foreground">
                  All courses you are actively attending or have completed in this workspace.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button asChild variant="ghost" size="sm" className="text-xs gap-1">
                  <Link href={`/t/${tenantSlug}/my-learning`}>
                    <span>Open Full Learning Hub</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </div>

            {/* Search & Tabs */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-lg w-fit">
                <Button
                  size="sm"
                  variant={statusFilter === 'ALL' ? 'default' : 'ghost'}
                  className="h-8 text-xs font-medium"
                  onClick={() => setStatusFilter('ALL')}
                >
                  All ({totalEnrolled})
                </Button>
                <Button
                  size="sm"
                  variant={statusFilter === 'ACTIVE' ? 'default' : 'ghost'}
                  className="h-8 text-xs font-medium"
                  onClick={() => setStatusFilter('ACTIVE')}
                >
                  In Progress ({activeCount})
                </Button>
                <Button
                  size="sm"
                  variant={statusFilter === 'COMPLETED' ? 'default' : 'ghost'}
                  className="h-8 text-xs font-medium"
                  onClick={() => setStatusFilter('COMPLETED')}
                >
                  Completed ({completedCount})
                </Button>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search enrolled courses..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 h-9 text-xs"
                />
              </div>
            </div>

            {/* Loading Skeletons */}
            {isLoading && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="border-border">
                    <Skeleton className="h-28 w-full" />
                    <CardHeader className="p-4 space-y-2">
                      <Skeleton className="h-5 w-3/4" />
                      <Skeleton className="h-4 w-full" />
                    </CardHeader>
                  </Card>
                ))}
              </div>
            )}

            {/* Empty State */}
            {!isLoading && filteredEnrollments.length === 0 && (
              <Card className="border-dashed border-2 text-center py-12">
                <CardHeader>
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-2">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-lg">No courses found</CardTitle>
                  <CardDescription className="max-w-md mx-auto">
                    {searchQuery
                      ? 'No enrolled courses match your search criteria.'
                      : totalEnrolled === 0
                        ? 'You have not enrolled in any courses in this organization yet. Browse the catalog to start learning!'
                        : `No courses match the "${statusFilter.toLowerCase()}" filter.`}
                  </CardDescription>
                </CardHeader>
                {totalEnrolled === 0 && (
                  <CardFooter className="justify-center">
                    <Button asChild>
                      <Link href={`/t/${tenantSlug}/courses`}>
                        <Compass className="mr-2 h-4 w-4" />
                        <span>Explore Course Catalog</span>
                      </Link>
                    </Button>
                  </CardFooter>
                )}
              </Card>
            )}

            {/* Course Cards Grid */}
            {!isLoading && filteredEnrollments.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredEnrollments.map((e) => {
                  const c = e.course;
                  if (!c) return null;

                  return (
                    <Card
                      key={e.id}
                      className="group flex flex-col justify-between overflow-hidden hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md transition-all"
                    >
                      <CourseThumbnail title={c.title} thumbnailUrl={c.thumbnailUrl} />

                      <div className="p-5 pb-0 flex items-center justify-between gap-2">
                        <Badge variant="secondary" className="text-xs font-semibold">
                          {c.category}
                        </Badge>
                        {e.status === 'ACTIVE' && (
                          <Badge className="bg-primary text-primary-foreground gap-1 text-xs">
                            <Clock className="h-3 w-3" />
                            <span>In Progress</span>
                          </Badge>
                        )}
                        {e.status === 'COMPLETED' && (
                          <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Completed</span>
                          </Badge>
                        )}
                        {e.status === 'DROPPED' && (
                          <Badge
                            variant="outline"
                            className="border-destructive text-destructive text-xs"
                          >
                            <span>Dropped</span>
                          </Badge>
                        )}
                      </div>

                      <CardHeader className="p-5 pt-4 pb-2">
                        <CardTitle className="text-lg font-bold line-clamp-1 hover:text-primary transition-colors">
                          <Link href={`/t/${tenantSlug}/courses/${c.id}`}>{c.title}</Link>
                        </CardTitle>
                        <CardDescription className="text-sm line-clamp-2 leading-relaxed">
                          {c.description || 'No course description available.'}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="p-5 pt-2 flex-1 flex flex-col justify-end text-xs text-muted-foreground space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5" />
                            <span>{c.instructorName || 'Instructor'}</span>
                          </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Enrolled {new Date(e.enrolledAt).toLocaleDateString()}</span>
                </div>
                        </div>

                        {e.progress && (
                          <div className="space-y-1 pt-1 border-t">
                            <div className="flex items-center justify-between text-[10px] font-medium text-foreground">
                              <span>{e.progress.progressPercentage}% Complete</span>
                              <span className="text-muted-foreground">
                                {e.progress.completedLessons}/{e.progress.totalLessons}
                              </span>
                            </div>
                            <Progress value={e.progress.progressPercentage} className="h-1.5" />
                          </div>
                        )}
                      </CardContent>

                      <CardFooter className="p-4 pt-2 border-t flex items-center gap-2">
                        {e.status === 'ACTIVE' && (
                          <Button
                            asChild
                            size="sm"
                            className="w-full gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                          >
                            <Link
                              href={`/t/${tenantSlug}/courses/${c.id}/learn${
                                e.lastAccessedLessonId ? `?lesson=${e.lastAccessedLessonId}` : ''
                              }`}
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Resume Learning</span>
                            </Link>
                          </Button>
                        )}
                        {e.status === 'COMPLETED' && (
                          <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="w-full gap-1.5 text-xs"
                          >
                            <Link href={`/t/${tenantSlug}/courses/${c.id}/learn`}>
                              <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                              <span>Review Material</span>
                            </Link>
                          </Button>
                        )}
                        {e.status === 'DROPPED' && (
                          <Button asChild size="sm" variant="outline" className="w-full text-xs">
                            <Link href={`/t/${tenantSlug}/courses/${c.id}`}>
                              View Course Details
                            </Link>
                          </Button>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* 7. Available Courses to Explore */}
          <Card className="border-border">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Compass className="h-4 w-4 text-primary" />
                    <span>Explore Organization Courses</span>
                  </CardTitle>
                  <Button asChild variant="ghost" size="sm" className="text-xs p-0 h-auto">
                    <Link href={`/t/${tenantSlug}/courses`}>View All ({catalogCount})</Link>
                  </Button>
                </div>
                <CardDescription className="text-xs">
                  Discover and self-enroll in published courses across this workspace.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {availableToEnroll.length === 0 ? (
                  <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 mx-auto mb-1.5" />
                    <p className="font-semibold text-foreground">You are up to date!</p>
                    <p className="text-[11px] mt-0.5">
                      You are already enrolled in all published courses available in this
                      organization.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {availableToEnroll.slice(0, 3).map((course) => (
                      <div
                        key={course.id}
                        className="flex items-center justify-between p-3 rounded-lg border bg-muted/30 hover:bg-muted/60 transition-colors text-xs"
                      >
                        <div className="space-y-0.5 min-w-0 pr-2">
                          <p className="font-semibold text-foreground truncate">{course.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {course.category} • {course.instructorName || 'Instructor'}
                          </p>
                        </div>
                        <Button
                          asChild
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs shrink-0"
                        >
                          <Link href={`/t/${tenantSlug}/courses/${course.id}`}>Details</Link>
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
        </>
      )}
    </div>
  );
}
