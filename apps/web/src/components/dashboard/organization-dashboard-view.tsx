'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOrganizationDashboard, useTenantProfile } from '@/lib/tenancy-query';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  GraduationCap,
  Layers,
  PlusCircle,
  RefreshCw,
  Search,
  Settings,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

interface OrganizationDashboardViewProps {
  tenantSlug: string;
}

export function OrganizationDashboardView({ tenantSlug }: OrganizationDashboardViewProps) {
  const { data, isLoading, isError, error, refetch } = useOrganizationDashboard(tenantSlug);
  const { data: tenantProfile } = useTenantProfile(tenantSlug);

  const [courseSearch, setCourseSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<
    'ALL' | 'PUBLISHED' | 'DRAFT' | 'ARCHIVED'
  >('ALL');

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="border-border">
              <CardHeader className="pb-2">
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent className="space-y-2">
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-3 w-32" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (isError || !data) {
    return (
      <Card className="border-destructive/20 bg-destructive/5 text-center p-8">
        <CardHeader className="items-center pb-2">
          <AlertCircle className="h-10 w-10 text-destructive mb-2" />
          <CardTitle className="text-lg">Failed to Load Organization Dashboard</CardTitle>
          <CardDescription>
            {error instanceof Error
              ? error.message
              : 'An error occurred while loading organization records.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" />
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const {
    memberStats,
    courseStats,
    enrollmentStats,
    quizStats,
    engagementStats,
    courses,
    recentActivity,
  } = data;

  const isBrandConfigured = Boolean(tenantProfile?.logo || tenantProfile?.description);
  const hasCourse = courses.length > 0;
  const hasTeamOrLearners = memberStats.totalMembers > 1;
  const showQuickSetup = !hasCourse || !hasTeamOrLearners;

  const setupSteps = [
    {
      title: 'Customize branding & profile',
      description: 'Add a logo, bio, and accent color for your portal.',
      done: isBrandConfigured,
      href: `/t/${tenantSlug}/settings`,
      cta: 'Open Settings',
    },
    {
      title: 'Create your first course',
      description: 'Add modules, lessons, videos, or downloadable notes.',
      done: hasCourse,
      href: `/t/${tenantSlug}/courses/new`,
      cta: 'Create Course',
    },
    {
      title: 'Invite instructors or learners',
      description: 'Send invite links or open self-registration.',
      done: hasTeamOrLearners,
      href: `/t/${tenantSlug}/members`,
      cta: 'Invite Members',
    },
  ];
  const completedSetupCount = setupSteps.filter((s) => s.done).length;

  // Filtered courses
  const filteredCourses = courses.filter((c) => {
    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
    const matchesSearch =
      !courseSearch.trim() ||
      c.title.toLowerCase().includes(courseSearch.toLowerCase()) ||
      c.category.toLowerCase().includes(courseSearch.toLowerCase()) ||
      (c.instructorName?.toLowerCase().includes(courseSearch.toLowerCase()) ?? false);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-8">
      {/* 1. Quick Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
        <p className="text-sm text-muted-foreground">
          Overview of members, courses, and learner progress.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/courses/new`}>
              <PlusCircle className="h-4 w-4" />
              New Course
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/members`}>
              <UserPlus className="h-4 w-4" />
              Invite Member
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/quizzes/new`}>
              <Award className="h-4 w-4" />
              New Quiz
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
            <Link href={`/t/${tenantSlug}/settings`}>
              <Settings className="h-4 w-4" />
              Settings
            </Link>
          </Button>
        </div>
      </div>

      {/* Quick Setup Checklist for Newly Created Organizations */}
      {showQuickSetup && (
        <Card className="border-primary/25 bg-accent/35 shadow-xs">
          <CardHeader className="pb-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <CardTitle className="text-lg font-bold">Getting Started Checklist</CardTitle>
                <CardDescription>
                  Complete these quick steps to launch your learning organization.
                </CardDescription>
              </div>
              <Badge variant="secondary" className="w-fit text-xs font-semibold">
                {completedSetupCount} of {setupSteps.length} completed
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {setupSteps.map((step) => (
              <div
                key={step.title}
                className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        step.done ? 'text-emerald-600' : 'text-muted-foreground/40'
                      }`}
                    />
                    <span
                      className={`text-sm font-semibold ${
                        step.done ? 'line-through text-muted-foreground' : 'text-foreground'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {step.description}
                  </p>
                </div>

                {!step.done && (
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link href={step.href}>{step.cta}</Link>
                  </Button>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* 2. Top-Level Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Members Card */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Members
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{memberStats.totalMembers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="text-foreground font-medium">{memberStats.activeStudents}</span>{' '}
              students ·{' '}
              <span className="text-foreground font-medium">{memberStats.activeInstructors}</span>{' '}
              instructors
            </p>
          </CardContent>
        </Card>

        {/* Courses Card */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Course Catalog
            </CardTitle>
            <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{courseStats.totalCourses}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                {courseStats.publishedCourses}
              </span>{' '}
              published ·{' '}
              <span className="text-muted-foreground">{courseStats.draftCourses} draft</span>
            </p>
          </CardContent>
        </Card>

        {/* Enrollments & Completion Card */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Completion Rate
            </CardTitle>
            <GraduationCap className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold text-foreground">
                {enrollmentStats.overallCompletionRate}%
              </span>
              <span className="text-xs text-muted-foreground">
                {enrollmentStats.completedEnrollments}/{enrollmentStats.totalEnrollments} finished
              </span>
            </div>
            <Progress value={enrollmentStats.overallCompletionRate} className="h-1.5" />
          </CardContent>
        </Card>

        {/* Assessments Card */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Quiz Pass Rate
            </CardTitle>
            <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {quizStats.passRatePercentage}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {quizStats.passedAttempts} passed / {quizStats.totalAttempts} attempts ·{' '}
              {quizStats.averageScorePercentage}% avg
            </p>
          </CardContent>
        </Card>

        {/* Engagement Card */}
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Engagement
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-violet-600 dark:text-violet-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              {engagementStats.completedLessons}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              lessons completed across {engagementStats.totalLessons} total lessons
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Course-by-Course Performance Breakdown Table */}
      <Card className="border-border shadow-sm">
        <CardHeader className="space-y-4 sm:flex sm:flex-row sm:items-center sm:justify-between sm:space-y-0">
          <div>
            <CardTitle className="text-lg font-semibold text-foreground flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              Courses Overview
            </CardTitle>
            <CardDescription>
              Enrollments, completion rates, and quiz scores across your courses.
            </CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            {/* Search Input */}
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search courses..."
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
                className="pl-8 text-sm h-9"
              />
            </div>

            {/* Status Filter */}
            <div className="flex items-center rounded-md border border-input p-0.5 bg-muted/20">
              {(['ALL', 'PUBLISHED', 'DRAFT', 'ARCHIVED'] as const).map((status) => (
                <button
                  type="button"
                  key={status}
                  onClick={() => setStatusFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                    statusFilter === status
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {status === 'ALL' ? 'All' : status}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {courses.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center border rounded-lg border-dashed border-border bg-muted/5">
              <BookOpen className="h-10 w-10 text-muted-foreground mb-3" />
              <h3 className="text-base font-semibold text-foreground">
                No courses found in organization
              </h3>
              <p className="text-sm text-muted-foreground max-w-sm mt-1 mb-4">
                Get started by creating your first course and adding curriculum modules for your
                students.
              </p>
              <Button asChild size="sm" className="gap-2">
                <Link href={`/t/${tenantSlug}/courses/new`}>
                  <PlusCircle className="h-4 w-4" />
                  Create Your First Course
                </Link>
              </Button>
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground text-sm">
              No courses matched your search query.
            </div>
          ) : (
            <>
              {/* Mobile Stacked Course Cards */}
              <div className="md:hidden space-y-3">
                {filteredCourses.map((course) => (
                  <div
                    key={course.id}
                    className="rounded-lg border border-border bg-card p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/t/${tenantSlug}/courses/${course.id}`}
                          className="text-sm font-semibold text-foreground hover:underline block truncate"
                        >
                          {course.title}
                        </Link>
                        <div className="text-xs text-muted-foreground mt-0.5">
                          {course.category} · {course.instructorName || 'Unassigned'}
                        </div>
                      </div>
                      <Badge
                        variant={
                          course.status === 'PUBLISHED'
                            ? 'default'
                            : course.status === 'DRAFT'
                              ? 'secondary'
                              : 'outline'
                        }
                        className="text-[10px] shrink-0"
                      >
                        {course.status}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Completion</span>
                        <span className="font-semibold">
                          {course.completionRate}% ({course.completedEnrolled} done)
                        </span>
                      </div>
                      <Progress value={course.completionRate} className="h-1.5" />
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/60">
                      <span className="text-muted-foreground">
                        {course.lessonsCount} lessons · {course.activeEnrolled}/{course.totalEnrolled}{' '}
                        enrolled
                      </span>
                      <Button asChild variant="outline" size="sm" className="h-9 gap-1">
                        <Link href={`/t/${tenantSlug}/courses/${course.id}`}>
                          View
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead>Course</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Instructor</TableHead>
                      <TableHead className="text-center">Lessons</TableHead>
                      <TableHead className="text-center">Enrolled</TableHead>
                      <TableHead className="text-center w-40">Completion Rate</TableHead>
                      <TableHead className="text-center">Quizzes / Avg Score</TableHead>
                      <TableHead className="text-right">Manage</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCourses.map((course) => (
                      <TableRow key={course.id} className="hover:bg-muted/40 transition-colors">
                        <TableCell className="font-medium">
                          <div>
                            <Link
                              href={`/t/${tenantSlug}/courses/${course.id}`}
                              className="text-foreground hover:underline font-semibold"
                            >
                              {course.title}
                            </Link>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {course.category}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              course.status === 'PUBLISHED'
                                ? 'default'
                                : course.status === 'DRAFT'
                                  ? 'secondary'
                                  : 'outline'
                            }
                            className="text-xs"
                          >
                            {course.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {course.instructorName || 'Unassigned'}
                        </TableCell>
                        <TableCell className="text-center text-sm font-medium">
                          {course.lessonsCount}
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          <span className="font-semibold text-foreground">
                            {course.activeEnrolled}
                          </span>
                          <span className="text-muted-foreground text-xs">
                            {' '}
                            / {course.totalEnrolled}
                          </span>
                        </TableCell>
                        <TableCell className="text-center">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold">{course.completionRate}%</span>
                              <span className="text-muted-foreground">
                                ({course.completedEnrolled} done)
                              </span>
                            </div>
                            <Progress value={course.completionRate} className="h-1.5" />
                          </div>
                        </TableCell>
                        <TableCell className="text-center text-sm">
                          {course.quizzesCount === 0 ? (
                            <span className="text-muted-foreground text-xs">None</span>
                          ) : (
                            <div>
                              <span className="font-medium">{course.quizzesCount} quiz</span>
                              {course.averageQuizScore !== null &&
                              course.averageQuizScore !== undefined ? (
                                <div className="text-xs text-muted-foreground">
                                  {course.averageQuizScore}% avg
                                </div>
                              ) : (
                                <div className="text-xs text-muted-foreground">No attempts</div>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button asChild variant="ghost" size="sm" className="h-8 gap-1">
                            <Link href={`/t/${tenantSlug}/courses/${course.id}`}>
                              View
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* 4. Bottom Grid: Recent Learning Activity & Organization Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Learning Activity Feed */}
        <Card className="lg:col-span-2 border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Recent Activity
            </CardTitle>
            <CardDescription>
              Latest lessons opened and completed by learners.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <div className="py-8 text-center text-muted-foreground text-sm border rounded-md border-dashed border-border bg-muted/5">
                No recent learning activity recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border">
                {recentActivity.map((activity) => (
                  <div
                    key={activity.id}
                    className="p-3 flex items-center justify-between text-sm hover:bg-muted/30 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      {activity.action === 'COMPLETED' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      )}
                      <div>
                        <span className="font-semibold text-foreground">
                          {activity.learnerName}
                        </span>{' '}
                        <span className="text-muted-foreground">
                          {activity.action === 'COMPLETED' ? 'completed' : 'accessed'}
                        </span>{' '}
                        <span className="font-medium text-foreground">
                          {activity.lessonTitle || 'a lesson'}
                        </span>
                        {activity.courseTitle && (
                          <span className="text-xs text-muted-foreground block">
                            Course: {activity.courseTitle}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">
                      {new Date(activity.createdAt).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Member Composition & Security Card */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Members
            </CardTitle>
            <CardDescription>Active members by role.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <UserCheck className="h-4 w-4 text-primary" />
                  Administrators & Owners
                </span>
                <span className="font-semibold text-foreground">{memberStats.activeAdmins}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <GraduationCap className="h-4 w-4 text-emerald-600" />
                  Instructors
                </span>
                <span className="font-semibold text-foreground">
                  {memberStats.activeInstructors}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Users className="h-4 w-4 text-blue-600" />
                  Learners / Students
                </span>
                <span className="font-semibold text-foreground">{memberStats.activeStudents}</span>
              </div>
            </div>

            <div className="pt-4 border-t border-border">
              <Button asChild variant="outline" size="sm" className="w-full gap-2">
                <Link href={`/t/${tenantSlug}/members`}>
                  <Users className="h-4 w-4" />
                  Manage Members
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
