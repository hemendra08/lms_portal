'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useTenantCourses } from '@/lib/catalog-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import type { CourseCategory, CourseStatus } from '@learnsphere/shared';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Edit,
  Filter,
  GraduationCap,
  PlusCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function CoursesPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('ALL');

  const filters = React.useMemo(() => {
    return {
      search: searchQuery.trim() || undefined,
      category: selectedCategory !== 'ALL' ? (selectedCategory as CourseCategory) : undefined,
      status: selectedStatus !== 'ALL' ? (selectedStatus as CourseStatus) : undefined,
    };
  }, [searchQuery, selectedCategory, selectedStatus]);

  const {
    data: courses,
    isLoading,
    isError,
    error,
    refetch,
  } = useTenantCourses(tenantSlug, filters);

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'PUBLISHED':
        return 'success';
      case 'DRAFT':
        return 'warning';
      case 'ARCHIVED':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'ENGINEERING':
        return 'bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-500/20';
      case 'DESIGN':
        return 'bg-purple-500/10 text-purple-700 dark:text-purple-400 border-purple-500/20';
      case 'BUSINESS':
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20';
      case 'SCIENCE':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20';
      default:
        return 'bg-secondary text-secondary-foreground border-border';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Course Catalog</h1>
            {courses && (
              <Badge variant="outline" className="font-semibold text-xs">
                {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Explore and manage learning curriculums within this organization
          </p>
        </div>

        {isInstructorOrHigher && (
          <Button asChild size="sm" className="gap-2 shrink-0">
            <Link href={`/t/${tenantSlug}/courses/new`}>
              <PlusCircle className="h-4 w-4" />
              <span>Create Course</span>
            </Link>
          </Button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <Card className="border-border p-4">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search courses by title, slug, or keywords"
              placeholder="Search courses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <Select value={selectedCategory} onValueChange={setSelectedCategory}>
                <SelectTrigger className="w-[140px] h-9 text-xs">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Categories</SelectItem>
                  <SelectItem value="ENGINEERING">Engineering</SelectItem>
                  <SelectItem value="DESIGN">Design</SelectItem>
                  <SelectItem value="BUSINESS">Business</SelectItem>
                  <SelectItem value="SCIENCE">Science</SelectItem>
                  <SelectItem value="HUMANITIES">Humanities</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isInstructorOrHigher && (
              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="PUBLISHED">Published</SelectItem>
                  <SelectItem value="DRAFT">Drafts</SelectItem>
                  <SelectItem value="ARCHIVED">Archived</SelectItem>
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </Card>

      {/* 1. Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="border-border">
              <div className="h-40 bg-muted animate-pulse rounded-t-lg" />
              <CardHeader className="space-y-2">
                <div className="flex justify-between">
                  <Skeleton className="h-5 w-20 rounded-full" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
                <Skeleton className="h-6 w-3/4 mt-2" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardFooter className="pt-2">
                <Skeleton className="h-9 w-full rounded-md" />
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* 2. Error State */}
      {!isLoading && isError && (
        <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
          <CardHeader className="space-y-2 items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Unable to Load Courses</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : 'Unknown error'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center pt-2">
            <Button variant="outline" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* 3. Empty State */}
      {!isLoading && !isError && courses && courses.length === 0 && (
        <Card className="border-dashed border-2 border-border text-center p-12">
          <CardHeader className="space-y-3 items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <BookOpen className="h-7 w-7" />
            </div>
            <CardTitle className="text-xl font-bold">No Courses Found</CardTitle>
            <CardDescription className="max-w-md mx-auto">
              {searchQuery || selectedCategory !== 'ALL' || selectedStatus !== 'ALL'
                ? 'No courses matched your current filter criteria. Try clearing search filters.'
                : 'There are no courses authored in this workspace yet. Create the first course to launch your educational catalog.'}
            </CardDescription>
          </CardHeader>
          {isInstructorOrHigher && (
            <CardFooter className="justify-center pt-2">
              <Button asChild size="sm" className="gap-2">
                <Link href={`/t/${tenantSlug}/courses/new`}>
                  <PlusCircle className="h-4 w-4" />
                  <span>Create First Course</span>
                </Link>
              </Button>
            </CardFooter>
          )}
        </Card>
      )}

      {/* 4. Populated Grid View */}
      {!isLoading && !isError && courses && courses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {courses.map((course) => {
            const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(userRole);
            const canEdit = isOwnerOrAdmin || course.instructorMembershipId === currentOrg?.id;

            return (
              <Card
                key={course.id}
                className="group border-border hover:border-primary/50 transition-all hover:shadow-md flex flex-col justify-between overflow-hidden"
              >
                {/* Course Header Banner */}
                <div className="h-36 bg-gradient-to-br from-primary/10 via-secondary to-primary/5 p-4 flex flex-col justify-between relative border-b border-border/50">
                  <div className="flex items-center justify-between gap-2 z-10">
                    <span
                      className={`text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full border ${getCategoryColor(
                        course.category,
                      )}`}
                    >
                      {course.category}
                    </span>
                    <Badge
                      variant={getStatusBadgeVariant(course.status)}
                      className="text-[10px] uppercase font-semibold"
                    >
                      {course.status}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground z-10">
                    <GraduationCap className="h-4 w-4 text-primary" />
                    <span className="font-mono text-[11px] truncate">
                      /t/{tenantSlug}/courses/{course.slug}
                    </span>
                  </div>
                </div>

                <CardHeader className="space-y-2">
                  <CardTitle className="text-lg font-bold text-foreground group-hover:text-primary transition-colors line-clamp-1">
                    {course.title}
                  </CardTitle>
                  <CardDescription className="text-xs line-clamp-2 leading-relaxed">
                    {course.description || 'No description provided for this course.'}
                  </CardDescription>
                </CardHeader>

                <CardFooter className="border-t border-border/50 pt-3 flex items-center justify-between text-xs text-muted-foreground">
                  <div className="flex items-center gap-2 truncate max-w-[160px]">
                    <div className="h-6 w-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold shrink-0">
                      {course.instructorName ? course.instructorName.substring(0, 1) : 'I'}
                    </div>
                    <span className="truncate">{course.instructorName || 'Instructor'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canEdit && (
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-muted-foreground hover:text-foreground"
                      >
                        <Link href={`/t/${tenantSlug}/courses/${course.id}/edit`}>
                          <Edit className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}
                    <Button asChild size="sm" className="h-8 gap-1.5">
                      <Link href={`/t/${tenantSlug}/courses/${course.slug}`}>
                        <span>View</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  </div>
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
