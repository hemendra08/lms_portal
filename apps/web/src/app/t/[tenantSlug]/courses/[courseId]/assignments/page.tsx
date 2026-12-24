'use client';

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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourseAssignments, useCreateAssignment } from '@/lib/assignment-query';
import { useCourseDetails } from '@/lib/catalog-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Clock,
  FileCheck,
  FileText,
  Loader2,
  PlusCircle,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function CourseAssignmentsPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';
  const courseId = (params.courseId as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  const { data: course, isLoading: isCourseLoading } = useCourseDetails(tenantSlug, courseId);
  const {
    data: assignments,
    isLoading: isAssignmentsLoading,
    isError,
    error,
    refetch,
  } = useCourseAssignments(tenantSlug, courseId);

  const createAssignmentMutation = useCreateAssignment(tenantSlug, courseId);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [isCreateOpen, setIsCreateOpen] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  // Form fields
  const [title, setTitle] = React.useState('');
  const [instructions, setInstructions] = React.useState('');
  const [maxPoints, setMaxPoints] = React.useState(100);
  const [passingPoints, setPassingPoints] = React.useState(70);
  const [dueDate, setDueDate] = React.useState('');
  const [allowedAttempts, setAllowedAttempts] = React.useState(1);
  const [allowFileUploads, setAllowFileUploads] = React.useState(true);
  const [allowTextSubmissions, setAllowTextSubmissions] = React.useState(true);
  const [maxFileSizeMb, setMaxFileSizeMb] = React.useState(15);

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    if (!title.trim() || title.length < 3) {
      setCreateError('Title must be at least 3 characters long');
      return;
    }
    if (!instructions.trim() || instructions.length < 5) {
      setCreateError('Instructions must be at least 5 characters long');
      return;
    }
    if (!allowFileUploads && !allowTextSubmissions) {
      setCreateError('Enable at least one submission type (File Uploads or Text Submissions)');
      return;
    }
    if (Number(passingPoints) > Number(maxPoints)) {
      setCreateError('Passing points cannot exceed max points');
      return;
    }

    try {
      await createAssignmentMutation.mutateAsync({
        title,
        instructions,
        maxPoints: Number(maxPoints),
        passingPoints: Number(passingPoints),
        dueDate: dueDate ? new Date(dueDate).toISOString() : null,
        allowedAttempts: Number(allowedAttempts),
        allowFileUploads,
        allowTextSubmissions,
        maxFileSizeMb: Number(maxFileSizeMb),
        allowedFileTypes: ['pdf', 'docx', 'zip', 'txt'],
      });

      setIsCreateOpen(false);
      // Reset form
      setTitle('');
      setInstructions('');
      setMaxPoints(100);
      setPassingPoints(70);
      setDueDate('');
      setAllowedAttempts(1);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Failed to create assignment');
    }
  };

  const filteredAssignments = (assignments || []).filter((asg) =>
    asg.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const isLoading = isCourseLoading || isAssignmentsLoading;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* 1. Header & Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b pb-4">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            asChild
            className="p-0 h-auto text-xs text-muted-foreground gap-1.5 hover:text-foreground mb-1"
          >
            <Link href={`/t/${tenantSlug}/courses/${courseId}`}>
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to {course?.title || 'Course'}</span>
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Course Assignments
            </h1>
            <Badge variant="outline" className="text-xs">
              {assignments?.length ?? 0} {assignments?.length === 1 ? 'Task' : 'Tasks'}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Practical coursework, qualitative student submissions, and instructor manual grading.
          </p>
        </div>

        {/* Instructor Action: Create Assignment */}
        {isInstructorOrHigher && (
          <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5 shadow-xs">
                <PlusCircle className="h-4 w-4" />
                <span>Create Assignment</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <form onSubmit={handleCreateAssignment}>
                <DialogHeader>
                  <DialogTitle className="text-base font-bold flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    <span>Create Course Assignment</span>
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Define submission requirements, grading points, and deadlines for students.
                  </DialogDescription>
                </DialogHeader>

                {createError && (
                  <div className="mt-3 p-3 text-xs bg-destructive/10 text-destructive rounded-lg flex items-center gap-2 border border-destructive/20">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="space-y-3.5 py-4 text-xs">
                  <div className="space-y-1">
                    <Label htmlFor="title" className="text-xs font-semibold">
                      Assignment Title *
                    </Label>
                    <Input
                      id="title"
                      placeholder="e.g. Distributed Consensus Essay"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="h-8 text-xs"
                      required
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="instructions" className="text-xs font-semibold">
                      Instructions & Prompt *
                    </Label>
                    <textarea
                      id="instructions"
                      rows={4}
                      placeholder="Detailed instructions, formatting guidelines, and evaluation rubrics..."
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="maxPoints" className="text-xs font-semibold">
                        Maximum Points
                      </Label>
                      <Input
                        id="maxPoints"
                        type="number"
                        min={1}
                        max={1000}
                        value={maxPoints}
                        onChange={(e) => setMaxPoints(Number(e.target.value))}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="passingPoints" className="text-xs font-semibold">
                        Passing Points
                      </Label>
                      <Input
                        id="passingPoints"
                        type="number"
                        min={1}
                        max={1000}
                        value={passingPoints}
                        onChange={(e) => setPassingPoints(Number(e.target.value))}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <Label htmlFor="dueDate" className="text-xs font-semibold">
                        Submission Deadline
                      </Label>
                      <Input
                        id="dueDate"
                        type="datetime-local"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="attempts" className="text-xs font-semibold">
                        Allowed Attempts
                      </Label>
                      <Input
                        id="attempts"
                        type="number"
                        min={1}
                        max={10}
                        value={allowedAttempts}
                        onChange={(e) => setAllowedAttempts(Number(e.target.value))}
                        className="h-8 text-xs"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-xs">
                      <input
                        type="checkbox"
                        checked={allowFileUploads}
                        onChange={(e) => setAllowFileUploads(e.target.checked)}
                        className="rounded border-input text-primary focus:ring-primary"
                      />
                      <span>Allow File Uploads (.pdf, .docx, .zip)</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-xs">
                      <input
                        type="checkbox"
                        checked={allowTextSubmissions}
                        onChange={(e) => setAllowTextSubmissions(e.target.checked)}
                        className="rounded border-input text-primary focus:ring-primary"
                      />
                      <span>Allow Text Notes</span>
                    </label>
                  </div>

                  {allowFileUploads && (
                    <div className="space-y-1">
                      <Label htmlFor="maxSize" className="text-xs font-semibold">
                        Max File Size (MB)
                      </Label>
                      <Input
                        id="maxSize"
                        type="number"
                        min={1}
                        max={50}
                        value={maxFileSizeMb}
                        onChange={(e) => setMaxFileSizeMb(Number(e.target.value))}
                        className="h-8 text-xs w-32"
                      />
                    </div>
                  )}
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsCreateOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={createAssignmentMutation.isPending}
                    className="gap-1.5"
                  >
                    {createAssignmentMutation.isPending && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    <span>Create Assignment</span>
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {/* 2. Search Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search assignments by title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-8 text-xs"
          />
        </div>
      </div>

      {/* 3. Loading State */}
      {isLoading && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="border-border">
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-3 w-64" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-10 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* 4. Error State */}
      {isError && (
        <Card className="border-destructive/20 bg-destructive/5 text-center p-6">
          <CardHeader className="items-center pb-2">
            <AlertCircle className="h-8 w-8 text-destructive mb-1" />
            <CardTitle className="text-sm font-semibold">Failed to Load Assignments</CardTitle>
            <CardDescription className="text-xs">
              {error instanceof Error
                ? error.message
                : 'An error occurred loading course assignments.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center pt-2">
            <Button onClick={() => refetch()} variant="outline" size="sm" className="gap-2">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry</span>
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* 5. Empty State */}
      {!isLoading && !isError && filteredAssignments.length === 0 && (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <FileText className="h-10 w-10 text-muted-foreground/50 mx-auto mb-2" />
          <p className="text-sm font-semibold text-foreground">No assignments found</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            {assignments?.length === 0
              ? 'No assignments have been assigned to this course yet.'
              : 'No assignments matched your search filter.'}
          </p>
          {isInstructorOrHigher && assignments?.length === 0 && (
            <Button size="sm" onClick={() => setIsCreateOpen(true)} className="mt-4 gap-1.5">
              <PlusCircle className="h-4 w-4" />
              <span>Create First Assignment</span>
            </Button>
          )}
        </div>
      )}

      {/* 6. Assignment Cards Grid */}
      {!isLoading && !isError && filteredAssignments.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredAssignments.map((asg) => (
            <Card
              key={asg.id}
              className="border-border hover:shadow-xs transition-shadow flex flex-col justify-between"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <CardTitle className="text-base font-bold text-foreground hover:text-primary transition-colors">
                      <Link href={`/t/${tenantSlug}/courses/${courseId}/assignments/${asg.id}`}>
                        {asg.title}
                      </Link>
                    </CardTitle>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <FileCheck className="h-3.5 w-3.5 text-primary" />
                        <span>{asg.maxPoints} Points Max</span>
                      </span>
                      <span>•</span>
                      <span>Pass: {asg.passingPoints} pts</span>
                    </div>
                  </div>

                  <Badge
                    variant="outline"
                    className={`text-[10px] font-semibold ${
                      asg.status === 'PUBLISHED'
                        ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                        : 'border-amber-500/30 text-amber-600 bg-amber-500/10'
                    }`}
                  >
                    {asg.status}
                  </Badge>
                </div>

                <p className="text-xs text-muted-foreground line-clamp-2 mt-2 leading-relaxed">
                  {asg.instructions}
                </p>
              </CardHeader>

              <CardContent className="py-0 space-y-2">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground border-t pt-3">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {asg.dueDate ? (
                        <>Due {new Date(asg.dueDate).toLocaleDateString()}</>
                      ) : (
                        'No deadline set'
                      )}
                    </span>
                  </div>

                  {isInstructorOrHigher && asg.submissionsCount !== undefined && (
                    <div className="flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-blue-600" />
                      <span>{asg.submissionsCount} Submissions</span>
                    </div>
                  )}
                </div>
              </CardContent>

              <CardFooter className="pt-3 border-t mt-3 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  <span>
                    {asg.allowedAttempts} {asg.allowedAttempts === 1 ? 'attempt' : 'attempts'}
                  </span>
                </div>

                <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                  <Link href={`/t/${tenantSlug}/courses/${courseId}/assignments/${asg.id}`}>
                    {isInstructorOrHigher ? 'Review Queue' : 'View & Submit'}
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
