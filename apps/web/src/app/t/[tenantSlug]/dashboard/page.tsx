'use client';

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
  Sparkles,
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
      {/* 1. Welcome & Role Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl bg-card border border-border p-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              {tenant ? tenant.name : 'Loading Learning Workspace...'}
            </h1>
            {tenant?.status && (
              <Badge
                variant="outline"
                className="border-emerald-500/30 text-emerald-600 bg-emerald-500/10 font-semibold text-xs"
              >
                {tenant.status}
              </Badge>
            )}
          </div>
          <div className="text-sm text-muted-foreground flex items-center gap-1.5">
            <span>Welcome back,</span>
            <span className="font-semibold text-foreground">
              {session?.user?.name || 'Student'}
            </span>
            <span>—</span>
            <span>Your role in this workspace is</span>
            <Badge variant="secondary" className="font-semibold text-[11px] uppercase">
              {userRole}
            </Badge>
          </div>
        </div>

        {/* Action Controls & Role Switcher */}
        <div className="flex items-center gap-2">
          {isOrgAdmin ? (
            <div className="flex items-center bg-muted/70 p-1 rounded-lg border text-xs">
              <button
                type="button"
                onClick={() => setViewMode('ORGANIZATION')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  viewMode === 'ORGANIZATION'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Organization Overview
              </button>
              <button
                type="button"
                onClick={() => setViewMode('INSTRUCTOR')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  viewMode === 'INSTRUCTOR'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Instructor Hub
              </button>
              <button
                type="button"
                onClick={() => setViewMode('STUDENT')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  viewMode === 'STUDENT'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Student View
              </button>
            </div>
          ) : isInstructorOrHigher ? (
            <div className="flex items-center bg-muted/70 p-1 rounded-lg border text-xs">
              <button
                type="button"
                onClick={() => setViewMode('INSTRUCTOR')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  viewMode === 'INSTRUCTOR'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Instructor Hub
              </button>
              <button
                type="button"
                onClick={() => setViewMode('STUDENT')}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
                  viewMode === 'STUDENT'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Student View
              </button>
            </div>
          ) : null}

          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/courses`}>
              <Compass className="h-4 w-4" />
              <span>Browse Catalog</span>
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
          {/* 3. Real Learning Activity Metrics (No Fake Data) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Enrolled */}
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Enrolled Courses
                </CardTitle>
                <BookCheck className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-2xl font-extrabold text-foreground">{totalEnrolled}</div>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  Courses in your learning portal
                </p>
              </CardContent>
            </Card>

            {/* Active Learning */}
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  In Progress
                </CardTitle>
                <Clock className="h-4 w-4 text-emerald-600" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-2xl font-extrabold text-foreground">{activeCount}</div>
                )}
                <p className="text-xs text-muted-foreground mt-1">
                  Active courses currently underway
                </p>
              </CardContent>
            </Card>

            {/* Completed */}
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Completed
                </CardTitle>
                <Award className="h-4 w-4 text-blue-600" />
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-2xl font-extrabold text-foreground">{completedCount}</div>
                )}
                <p className="text-xs text-muted-foreground mt-1">Courses finished successfully</p>
              </CardContent>
            </Card>

            {/* Available Catalog */}
            <Card className="border-border">
              <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
                <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Available Catalog
                </CardTitle>
                <Compass className="h-4 w-4 text-amber-600" />
              </CardHeader>
              <CardContent>
                {isCatalogLoading ? (
                  <Skeleton className="h-7 w-12" />
                ) : (
                  <div className="text-2xl font-extrabold text-foreground">{catalogCount}</div>
                )}
                <p className="text-xs text-muted-foreground mt-1">Published organization courses</p>
              </CardContent>
            </Card>
          </div>

          {/* 4. Continue Learning (Hero Banner) */}
          {continueLearningCourse && (
            <Card className="overflow-hidden border-2 border-primary/30 shadow-sm bg-gradient-to-br from-card via-card to-primary/5">
              <div className="p-6 md:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-xs">
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>Ready to Resume</span>
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {continueLearningCourse.category}
                    </Badge>
                  </div>

                  <div>
                    <h2 className="text-xl md:text-2xl font-bold tracking-tight text-foreground">
                      {continueLearningCourse.title}
                    </h2>
                    <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                      {continueLearningCourse.description ||
                        'Continue your syllabus journey in this course.'}
                    </p>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground pt-1">
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5" />
                      <span>{continueLearningCourse.instructorName || 'Lead Instructor'}</span>
                    </div>
                    <span>•</span>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                      <span>Status: Active Enrollment</span>
                    </div>
                  </div>

                  {/* Course Progress Indicator */}
                  <div className="space-y-1.5 pt-2 max-w-md">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-foreground">Course Completion</span>
                      <span className="text-muted-foreground">
                        {continueLearningEnrollment?.progress?.progressPercentage || 0}% (
                        {continueLearningEnrollment?.progress?.completedLessons || 0}/
                        {continueLearningEnrollment?.progress?.totalLessons || 0} lessons)
                      </span>
                    </div>
                    <Progress
                      value={continueLearningEnrollment?.progress?.progressPercentage || 0}
                      className="h-2"
                    />
                    {continueLearningEnrollment?.progress?.remainingLessons !== undefined && (
                      <p className="text-[11px] text-muted-foreground">
                        {continueLearningEnrollment.progress.remainingLessons} remaining lessons to
                        completion
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 w-full md:w-auto shrink-0">
                  <Button
                    asChild
                    size="lg"
                    className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                  >
                    <Link
                      href={`/t/${tenantSlug}/courses/${continueLearningCourse.id}/learn${
                        continueLearningEnrollment?.lastAccessedLessonId
                          ? `?lesson=${continueLearningEnrollment.lastAccessedLessonId}`
                          : ''
                      }`}
                    >
                      <PlayCircle className="h-5 w-5" />
                      <span>Resume Learning</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/t/${tenantSlug}/courses/${continueLearningCourse.id}`}>
                      <span>View Full Syllabus</span>
                    </Link>
                  </Button>
                </div>
              </div>
            </Card>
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
                      className="flex flex-col overflow-hidden hover:shadow-md transition-shadow border-border"
                    >
                      <div className="h-24 bg-gradient-to-br from-primary/10 via-secondary/50 to-muted p-4 flex flex-col justify-between border-b">
                        <div className="flex items-center justify-between">
                          <Badge variant="secondary" className="text-[10px] font-semibold">
                            {c.category}
                          </Badge>
                          {e.status === 'ACTIVE' && (
                            <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-[10px]">
                              <Clock className="h-2.5 w-2.5" />
                              <span>In Progress</span>
                            </Badge>
                          )}
                          {e.status === 'COMPLETED' && (
                            <Badge className="bg-blue-600 hover:bg-blue-700 text-white gap-1 text-[10px]">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              <span>Completed</span>
                            </Badge>
                          )}
                          {e.status === 'DROPPED' && (
                            <Badge
                              variant="outline"
                              className="border-destructive text-destructive text-[10px]"
                            >
                              <span>Dropped</span>
                            </Badge>
                          )}
                        </div>
                      </div>

                      <CardHeader className="p-4 pb-2">
                        <CardTitle className="text-base font-bold line-clamp-1 hover:text-primary transition-colors">
                          <Link href={`/t/${tenantSlug}/courses/${c.id}`}>{c.title}</Link>
                        </CardTitle>
                        <CardDescription className="text-xs line-clamp-2">
                          {c.description || 'No course description available.'}
                        </CardDescription>
                      </CardHeader>

                      <CardContent className="p-4 pt-1 flex-1 flex flex-col justify-end text-xs text-muted-foreground space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5" />
                            <span>{c.instructorName || 'Instructor'}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/80">
                            <Calendar className="h-3.5 w-3.5" />
                            <span>Enrolled on {new Date(e.enrolledAt).toLocaleDateString()}</span>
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

          {/* 7. Upcoming Assessments & Milestone 12 Coming Soon Notice */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="border-border">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" />
                    <span>Upcoming Assessments</span>
                  </CardTitle>
                  <Badge variant="outline" className="text-[10px] text-muted-foreground">
                    Milestone 12
                  </Badge>
                </div>
                <CardDescription className="text-xs">
                  Scheduled quizzes, multiple-choice tests, and project evaluations.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border border-dashed p-6 text-center">
                  <Calendar className="h-8 w-8 text-muted-foreground/60 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-foreground">
                    No upcoming quizzes scheduled
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 max-w-xs mx-auto">
                    Assessment and Quiz engine will be delivered in Milestone 12. Quizzes assigned
                    to your enrolled courses will appear here.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* 8. Available Courses to Explore */}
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
          </div>
        </>
      )}

      {/* 9. Tenant Isolation Invariant Footer Badge */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-muted-foreground border-t pt-4 gap-2">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Tenant Context: {tenant?.name || tenantSlug}</span>
          <span className="font-mono text-[11px]">
            ({tenant?.id ? `id: ${tenant.id.substring(0, 12)}...` : ''})
          </span>
        </div>
        <p className="text-[11px]">LearnSphere LMS Platform — Day-1 Strict Multi-Tenancy</p>
      </div>
    </div>
  );
}
