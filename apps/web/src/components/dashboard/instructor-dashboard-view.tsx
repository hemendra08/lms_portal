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
import { useInstructorDashboard } from '@/lib/instructor-query';
import {
  AlertCircle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  FileQuestion,
  GraduationCap,
  Layers,
  PenSquare,
  PlusCircle,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';

interface InstructorDashboardViewProps {
  tenantSlug: string;
  userRole?: string;
}

export function InstructorDashboardView({
  tenantSlug,
  userRole = 'INSTRUCTOR',
}: InstructorDashboardViewProps) {
  const { data, isLoading, isError, error, refetch } = useInstructorDashboard(tenantSlug);

  const [courseSearch, setCourseSearch] = React.useState('');
  const [courseStatusFilter, setCourseStatusFilter] = React.useState<'ALL' | 'PUBLISHED' | 'DRAFT'>(
    'ALL',
  );

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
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
          <CardTitle className="text-lg">Failed to Load Instructor Dashboard</CardTitle>
          <CardDescription>
            {error instanceof Error
              ? error.message
              : 'An error occurred while loading instructor records.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-2">
          <Button onClick={() => refetch()} variant="outline" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { stats, assignedCourses, recentEnrollments, recentQuizSubmissions, recentActivity } = data;

  // Filter assigned courses
  const filteredCourses = assignedCourses.filter((course) => {
    const matchesStatus = courseStatusFilter === 'ALL' || course.status === courseStatusFilter;
    const matchesSearch =
      !courseSearch.trim() ||
      course.title.toLowerCase().includes(courseSearch.toLowerCase()) ||
      course.category.toLowerCase().includes(courseSearch.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-8">
      {/* 1. Quick Workflow Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted/40 p-4 rounded-xl border border-border">
        <div className="flex items-center gap-2">
          <GraduationCap className="h-5 w-5 text-primary" />
          <span className="text-sm font-semibold text-foreground">
            {['OWNER', 'ADMIN'].includes(userRole)
              ? 'Organization Oversight Cockpit'
              : 'Instructor Teaching Dashboard'}
          </span>
          <Badge variant="outline" className="text-xs">
            {stats.totalCourses} {stats.totalCourses === 1 ? 'Course' : 'Courses'}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="gap-1.5 shadow-xs">
            <Link href={`/t/${tenantSlug}/courses/new`}>
              <PlusCircle className="h-4 w-4" />
              <span>Create Course</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/quizzes/new`}>
              <FileQuestion className="h-4 w-4" />
              <span>Create Quiz</span>
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link href={`/t/${tenantSlug}/members`}>
              <Users className="h-4 w-4" />
              <span>Manage Roster</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Assigned Courses */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Assigned Courses</span>
              <BookOpen className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{stats.totalCourses}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground flex items-center gap-2">
            <span className="text-emerald-600 font-semibold">
              {stats.publishedCourses} published
            </span>
            <span>•</span>
            <span>{stats.draftCourses} draft</span>
          </CardContent>
        </Card>

        {/* Metric 2: Total Enrollments */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Learners Enrolled</span>
              <Users className="h-4 w-4 text-blue-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{stats.totalEnrollments}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground flex items-center gap-2">
            <span className="text-blue-600 font-semibold">{stats.activeEnrollments} active</span>
            <span>•</span>
            <span className="text-emerald-600 font-semibold">
              {stats.completedEnrollments} completed
            </span>
          </CardContent>
        </Card>

        {/* Metric 3: Quizzes Built */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Quizzes & Tests</span>
              <FileQuestion className="h-4 w-4 text-amber-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{stats.totalQuizzes}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground flex items-center gap-2">
            <span>{stats.totalQuizAttempts} total submissions</span>
          </CardContent>
        </Card>

        {/* Metric 4: Quiz Pass Rate & Average Score */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider flex items-center justify-between">
              <span>Avg Pass Rate</span>
              <Award className="h-4 w-4 text-emerald-600" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{stats.quizPassRate}%</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-muted-foreground flex items-center gap-2">
            <span>Average Score:</span>
            <span className="font-semibold text-foreground">{stats.averageQuizScore}%</span>
          </CardContent>
        </Card>
      </div>

      {/* 3. Assigned Courses Table & Management Shortcuts */}
      <Card className="border-border">
        <CardHeader className="pb-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                <span>Assigned Course Management</span>
              </CardTitle>
              <CardDescription className="text-xs">
                Courses you teach and administer within this organization.
              </CardDescription>
            </div>

            {/* Filter and Search */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48 sm:w-56">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder="Search course title..."
                  value={courseSearch}
                  onChange={(e) => setCourseSearch(e.target.value)}
                  className="pl-8 h-8 text-xs"
                />
              </div>

              <div className="flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
                {(['ALL', 'PUBLISHED', 'DRAFT'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCourseStatusFilter(mode)}
                    className={`px-2.5 py-1 rounded font-medium transition-colors ${
                      courseStatusFilter === mode
                        ? 'bg-background shadow-xs text-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {mode === 'ALL' ? 'All' : mode === 'PUBLISHED' ? 'Published' : 'Drafts'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredCourses.length === 0 ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <BookOpen className="h-10 w-10 text-muted-foreground/50 mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">
                {assignedCourses.length === 0
                  ? 'No courses assigned to you yet'
                  : 'No courses match your filter'}
              </p>
              <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
                {assignedCourses.length === 0
                  ? 'Get started by creating your first course and adding learning modules.'
                  : 'Try adjusting your search criteria or filter tabs above.'}
              </p>
              {assignedCourses.length === 0 && (
                <Button asChild size="sm" className="mt-4 gap-1.5">
                  <Link href={`/t/${tenantSlug}/courses/new`}>
                    <PlusCircle className="h-4 w-4" />
                    <span>Create Your First Course</span>
                  </Link>
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Mobile Stacked Course Cards */}
              <div className="md:hidden space-y-3">
                {filteredCourses.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-border bg-card p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <Link
                          href={`/t/${tenantSlug}/courses/${c.id}`}
                          className="font-semibold text-sm text-foreground hover:text-primary hover:underline block truncate"
                        >
                          {c.title}
                        </Link>
                        <div className="text-xs text-muted-foreground">{c.category}</div>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] font-semibold shrink-0 ${
                          c.status === 'PUBLISHED'
                            ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                            : 'border-amber-500/30 text-amber-600 bg-amber-500/10'
                        }`}
                      >
                        {c.status}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/40 p-2.5 text-center text-xs">
                      <div>
                        <div className="font-semibold text-foreground">{c.lessonsCount}</div>
                        <div className="text-[11px] text-muted-foreground">Lessons</div>
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{c.enrolledCount}</div>
                        <div className="text-[11px] text-muted-foreground">Students</div>
                      </div>
                      <div>
                        <div className="font-semibold text-foreground">{c.quizzesCount}</div>
                        <div className="text-[11px] text-muted-foreground">Quizzes</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button asChild size="sm" variant="outline" className="flex-1 h-10 text-xs">
                        <Link href={`/t/${tenantSlug}/courses/${c.id}/builder`}>
                          <Layers className="h-3.5 w-3.5 mr-1.5 text-primary" />
                          Builder
                        </Link>
                      </Button>
                      <Button asChild size="sm" variant="outline" className="flex-1 h-10 text-xs">
                        <Link href={`/t/${tenantSlug}/courses/${c.id}/roster`}>
                          <Users className="h-3.5 w-3.5 mr-1.5 text-blue-600" />
                          Roster
                        </Link>
                      </Button>
                      <Button
                        asChild
                        size="sm"
                        variant="ghost"
                        className="h-10 w-10 px-0 shrink-0"
                        aria-label={`Edit ${c.title}`}
                      >
                        <Link href={`/t/${tenantSlug}/courses/${c.id}/edit`}>
                          <PenSquare className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 text-xs">
                      <TableHead className="font-semibold">Course Title</TableHead>
                      <TableHead className="font-semibold">Status</TableHead>
                      <TableHead className="font-semibold text-center">Lessons</TableHead>
                      <TableHead className="font-semibold text-center">Students</TableHead>
                      <TableHead className="font-semibold text-center">Quizzes</TableHead>
                      <TableHead className="font-semibold text-right">Shortcuts</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCourses.map((c) => (
                      <TableRow key={c.id} className="text-xs hover:bg-muted/30">
                        <TableCell className="font-medium">
                          <div className="space-y-0.5">
                            <Link
                              href={`/t/${tenantSlug}/courses/${c.id}`}
                              className="font-semibold text-foreground hover:text-primary transition-colors hover:underline"
                            >
                              {c.title}
                            </Link>
                            <div className="text-[11px] text-muted-foreground">{c.category}</div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-[10px] font-semibold ${
                              c.status === 'PUBLISHED'
                                ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                                : 'border-amber-500/30 text-amber-600 bg-amber-500/10'
                            }`}
                          >
                            {c.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-medium">{c.lessonsCount}</TableCell>
                        <TableCell className="text-center font-medium">
                          <Link
                            href={`/t/${tenantSlug}/courses/${c.id}/roster`}
                            className="hover:text-primary hover:underline"
                          >
                            {c.enrolledCount}
                          </Link>
                        </TableCell>
                        <TableCell className="text-center font-medium">{c.quizzesCount}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] px-2.5"
                            >
                              <Link href={`/t/${tenantSlug}/courses/${c.id}/builder`}>
                                <Layers className="h-3 w-3 mr-1 text-primary" />
                                Builder
                              </Link>
                            </Button>
                            <Button
                              asChild
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px] px-2.5"
                            >
                              <Link href={`/t/${tenantSlug}/courses/${c.id}/roster`}>
                                <Users className="h-3 w-3 mr-1 text-blue-600" />
                                Roster
                              </Link>
                            </Button>
                            <Button
                              asChild
                              size="sm"
                              variant="ghost"
                              className="h-7 text-[11px] px-2"
                            >
                              <Link href={`/t/${tenantSlug}/courses/${c.id}/edit`}>
                                <PenSquare className="h-3 w-3" />
                              </Link>
                            </Button>
                          </div>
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

      {/* 4. Two Columns: Recent Student Roster & Recent Quiz Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column A: Recent Enrollments & Progress */}
        <Card className="border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  <span>Student Enrollments & Progress</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Real-time course completion status across your learners.
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm" className="text-xs h-7">
                <Link href={`/t/${tenantSlug}/members`}>View All</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {recentEnrollments.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                <Users className="h-6 w-6 mx-auto mb-1 opacity-50" />
                <p className="font-semibold text-foreground">No student enrollments yet</p>
                <p className="text-[11px] mt-0.5">
                  Students who enroll in your courses will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentEnrollments.slice(0, 5).map((e) => (
                  <div
                    key={e.id}
                    className="p-3 rounded-lg border bg-muted/20 hover:bg-muted/40 transition-colors space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground truncate">{e.learnerName}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {e.learnerEmail}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={`text-[10px] shrink-0 font-medium ${
                          e.status === 'COMPLETED'
                            ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                            : 'border-blue-500/30 text-blue-600 bg-blue-500/10'
                        }`}
                      >
                        {e.status}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted-foreground truncate max-w-[200px]">
                          {e.courseTitle}
                        </span>
                        <span className="font-semibold text-foreground">
                          {e.progressPercentage}%
                        </span>
                      </div>
                      <Progress value={e.progressPercentage} className="h-1.5" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Column B: Recent Assessment Submissions */}
        <Card className="border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <FileQuestion className="h-4 w-4 text-amber-600" />
                  <span>Recent Quiz Submissions</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Automated grading results and student test attempts.
                </CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm" className="text-xs h-7">
                <Link href={`/t/${tenantSlug}/quizzes`}>View Quizzes</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {recentQuizSubmissions.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                <FileQuestion className="h-6 w-6 mx-auto mb-1 opacity-50" />
                <p className="font-semibold text-foreground">No quiz submissions yet</p>
                <p className="text-[11px] mt-0.5">
                  Quiz submissions will automatically appear here once taken.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentQuizSubmissions.slice(0, 5).map((sub) => (
                  <div
                    key={sub.id}
                    className="p-3 rounded-lg border bg-muted/20 hover:bg-muted/40 transition-colors flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-semibold text-foreground truncate">{sub.learnerName}</p>
                        <Badge
                          variant="outline"
                          className={`text-[9px] px-1.5 py-0 ${
                            sub.passed
                              ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                              : 'border-destructive/30 text-destructive bg-destructive/10'
                          }`}
                        >
                          {sub.passed ? 'PASSED' : 'FAILED'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">{sub.quizTitle}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {new Date(sub.submittedAt).toLocaleDateString()} at{' '}
                        {new Date(sub.submittedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-foreground">
                        {sub.scorePercentage}%
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {sub.score}/{sub.totalPoints} pts
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 5. Recent Learning Activity Stream */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            <span>Recent Student Activity Feed</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Live audit log of student lesson completions and workspace interactions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {recentActivity.length === 0 ? (
            <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
              <Clock className="h-6 w-6 mx-auto mb-1 opacity-50" />
              <p className="font-semibold text-foreground">No recent learning activity</p>
              <p className="text-[11px] mt-0.5">
                Lesson and course events will appear as learners progress.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentActivity.slice(0, 6).map((act) => (
                <div
                  key={act.id}
                  className="py-2.5 flex items-center justify-between text-xs gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div className="truncate">
                      <span className="font-semibold text-foreground">{act.learnerName}</span>
                      <span className="text-muted-foreground"> completed lesson </span>
                      <span className="font-medium text-foreground">
                        {act.lessonTitle || 'Lesson'}
                      </span>
                      {act.courseTitle && (
                        <span className="text-muted-foreground"> in {act.courseTitle}</span>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 whitespace-nowrap">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
