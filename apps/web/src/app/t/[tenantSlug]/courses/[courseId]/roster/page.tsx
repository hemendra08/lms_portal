'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import {
  useAssignEnrollment,
  useCourseRoster,
  useDeleteEnrollment,
  useDropEnrollment,
  useEnrollmentHistory,
  useUpdateEnrollmentStatus,
} from '@/lib/enrollment-query';
import { useStudentProgressDetail } from '@/lib/progress-query';
import { useTenantMembers } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  History,
  Loader2,
  MoreHorizontal,
  RotateCcw,
  Search,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

export default function CourseRosterPage() {
  const params = useParams();
  const tenantSlug = (params.slug as string) || (params.tenantSlug as string);
  const courseId = params.courseId as string;

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'COMPLETED' | 'DROPPED'>(
    'ALL',
  );
  const [search, setSearch] = useState('');

  // Assign Student Modal State
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [assignReason, setAssignReason] = useState('');

  // History Dialog State
  const [historyEnrollmentId, setHistoryEnrollmentId] = useState<string | null>(null);
  const [historyStudentName, setHistoryStudentName] = useState('');

  // Drop Modal State
  const [dropEnrollmentId, setDropEnrollmentId] = useState<string | null>(null);
  const [dropStudentName, setDropStudentName] = useState('');
  const [dropReason, setDropReason] = useState('');

  // Student Progress Breakdown Modal State
  const [progressEnrollmentId, setProgressEnrollmentId] = useState<string | null>(null);
  const [progressStudentName, setProgressStudentName] = useState('');

  const filterStatusParam = statusFilter === 'ALL' ? undefined : statusFilter;
  const {
    data: rosterData,
    isLoading,
    error,
  } = useCourseRoster(tenantSlug, courseId, {
    status: filterStatusParam,
    search: search ? search : undefined,
  });

  const { data: tenantMembers } = useTenantMembers(tenantSlug);
  const { data: historyEntries, isLoading: isHistoryLoading } = useEnrollmentHistory(
    tenantSlug,
    courseId,
    historyEnrollmentId,
  );

  const { data: studentProgressData, isLoading: isStudentProgressLoading } =
    useStudentProgressDetail(tenantSlug, courseId, progressEnrollmentId);

  const assignMutation = useAssignEnrollment(tenantSlug, courseId);
  const dropMutation = useDropEnrollment(tenantSlug, courseId);
  const updateStatusMutation = useUpdateEnrollmentStatus(tenantSlug, courseId);
  const deleteMutation = useDeleteEnrollment(tenantSlug, courseId);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const { toast } = useToast();

  // Filter members available for assignment (exclude actively enrolled members)
  const enrolledMemberIds = new Set(
    (rosterData?.enrollments || [])
      .filter((e) => e.status === 'ACTIVE')
      .map((e) => e.learnerMembershipId),
  );
  const availableMembers = (tenantMembers || []).filter(
    (m) => m.status === 'ACTIVE' && !enrolledMemberIds.has(m.id),
  );

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return;

    try {
      await assignMutation.mutateAsync({
        learnerMembershipId: selectedMemberId,
        reason: assignReason.trim() || undefined,
      });

      setIsAssignOpen(false);
      setSelectedMemberId('');
      setAssignReason('');
      toast({ variant: 'success', title: 'Student enrolled in course' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to enroll student',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const handleOpenDrop = (enrollmentId: string, studentName: string) => {
    setDropEnrollmentId(enrollmentId);
    setDropStudentName(studentName);
    setDropReason('');
  };

  const handleConfirmDrop = async () => {
    if (!dropEnrollmentId) return;
    try {
      await dropMutation.mutateAsync({
        enrollmentId: dropEnrollmentId,
        data: { reason: dropReason.trim() || undefined },
      });
      setDropEnrollmentId(null);
      toast({ variant: 'success', title: 'Student dropped from course' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to drop student',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const handleMarkStatus = async (
    enrollmentId: string,
    status: 'ACTIVE' | 'COMPLETED' | 'DROPPED',
  ) => {
    try {
      await updateStatusMutation.mutateAsync({
        enrollmentId,
        data: { status },
      });
      toast({ variant: 'success', title: `Enrollment marked as ${status.toLowerCase()}` });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to update enrollment status',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    try {
      await deleteMutation.mutateAsync(deleteTargetId);
      setDeleteTargetId(null);
      toast({ title: 'Enrollment record removed' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to remove enrollment',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const handleOpenHistory = (enrollmentId: string, studentName: string) => {
    setHistoryEnrollmentId(enrollmentId);
    setHistoryStudentName(studentName);
  };

  const course = rosterData?.course;
  const enrollments = rosterData?.enrollments || [];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href={`/t/${tenantSlug}/courses/${courseId}`}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Course Details</span>
          </Link>
        </Button>

        <Button onClick={() => setIsAssignOpen(true)} className="gap-2">
          <UserPlus className="h-4 w-4" />
          <span>Enroll Student</span>
        </Button>
      </div>

      {/* Course Stats Header Card */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="text-xl flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                <span>{course?.title || 'Course'} — Enrollment Roster</span>
              </CardTitle>
              <CardDescription>
                Manage enrolled students, assign organization members, track completions, and
                inspect enrollment timelines.
              </CardDescription>
            </div>

            <div className="flex items-center gap-3">
              {course?.capacity !== null && course?.capacity !== undefined ? (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-muted/40 text-xs">
                  <span className="text-muted-foreground font-medium">Capacity:</span>
                  <span className="font-bold text-foreground">
                    {course.activeEnrollmentCount} / {course.capacity} seats filled
                  </span>
                  {course.isFull && (
                    <Badge variant="destructive" className="text-[10px] uppercase">
                      Full
                    </Badge>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-muted/40 text-xs">
                  <span className="text-muted-foreground font-medium">Capacity:</span>
                  <span className="font-semibold text-foreground">Unlimited</span>
                  <span className="text-muted-foreground">
                    ({course?.activeEnrollmentCount || 0} active)
                  </span>
                </div>
              )}
            </div>
          </div>
        </CardHeader>

        {course?.prerequisiteCourse && (
          <CardContent className="pt-0 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Prerequisite Requirement:</span> Learners
            must complete{' '}
            <span className="font-semibold text-primary">{course.prerequisiteCourse.title}</span>{' '}
            before self-enrolling.
          </CardContent>
        )}
      </Card>

      {/* Filters & Search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 p-1 bg-muted/60 rounded-lg w-fit">
          <Button
            size="sm"
            variant={statusFilter === 'ALL' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setStatusFilter('ALL')}
          >
            All Students
          </Button>
          <Button
            size="sm"
            variant={statusFilter === 'ACTIVE' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setStatusFilter('ACTIVE')}
          >
            Active
          </Button>
          <Button
            size="sm"
            variant={statusFilter === 'COMPLETED' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setStatusFilter('COMPLETED')}
          >
            Completed
          </Button>
          <Button
            size="sm"
            variant={statusFilter === 'DROPPED' ? 'default' : 'ghost'}
            className="h-8 text-xs font-medium"
            onClick={() => setStatusFilter('DROPPED')}
          >
            Dropped
          </Button>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search learners by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-9 text-sm"
          />
        </div>
      </div>

      {/* Roster Table */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="mt-3 text-sm text-muted-foreground">Loading course roster...</p>
        </div>
      )}

      {error && !isLoading && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-center">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive" />
          <h3 className="mt-2 text-sm font-semibold text-destructive">Failed to load roster</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {error instanceof Error
              ? error.message
              : 'You might not have permission to view this roster.'}
          </p>
        </div>
      )}

      {!isLoading && !error && enrollments.length === 0 && (
        <Card className="border-dashed border-2 text-center py-12">
          <CardHeader>
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-2">
              <Users className="h-6 w-6" />
            </div>
            <CardTitle className="text-lg">No enrolled learners found</CardTitle>
            <CardDescription className="max-w-md mx-auto">
              {search
                ? 'No students match your search criteria.'
                : 'No learners have enrolled in this course yet. Use the "Enroll Student" button to assign students.'}
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {!isLoading && !error && enrollments.length > 0 && (
        <div className="rounded-md border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Progress</TableHead>
                <TableHead>Enrolled At</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {enrollments.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm text-foreground">
                        {e.learner?.name || 'Unnamed Learner'}
                      </span>
                      <span className="text-xs text-muted-foreground">{e.learner?.email}</span>
                    </div>
                  </TableCell>

                  <TableCell>
                    {e.enrollmentType === 'SELF' ? (
                      <Badge variant="outline" className="text-[11px] font-normal">
                        Self
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="text-[11px] font-normal">
                        Assigned
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell>
                    {e.status === 'ACTIVE' && (
                      <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-[11px]">
                        <Clock className="h-3 w-3" />
                        <span>Active</span>
                      </Badge>
                    )}
                    {e.status === 'COMPLETED' && (
                      <Badge className="bg-blue-600 hover:bg-blue-700 text-white gap-1 text-[11px]">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Completed</span>
                      </Badge>
                    )}
                    {e.status === 'DROPPED' && (
                      <Badge
                        variant="outline"
                        className="border-destructive text-destructive text-[11px]"
                      >
                        Dropped
                      </Badge>
                    )}
                  </TableCell>

                  <TableCell>
                    {e.progress ? (
                      <div className="space-y-1 w-28">
                        <div className="flex items-center justify-between text-[11px] font-medium">
                          <span>{e.progress.progressPercentage}%</span>
                          <span className="text-[10px] text-muted-foreground">
                            {e.progress.completedLessons}/{e.progress.totalLessons}
                          </span>
                        </div>
                        <Progress value={e.progress.progressPercentage} className="h-1.5" />
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>

                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(e.enrolledAt).toLocaleDateString()}
                  </TableCell>

                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuLabel>Manage Enrollment</DropdownMenuLabel>
                        <DropdownMenuSeparator />

                        <DropdownMenuItem
                          onClick={() => {
                            setProgressEnrollmentId(e.id);
                            setProgressStudentName(e.learner?.name || 'Student');
                          }}
                          className="gap-2 cursor-pointer font-medium text-primary"
                        >
                          <BookOpen className="h-4 w-4" />
                          <span>View Student Progress</span>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        {e.status !== 'COMPLETED' && (
                          <DropdownMenuItem
                            onClick={() => handleMarkStatus(e.id, 'COMPLETED')}
                            className="gap-2 cursor-pointer"
                          >
                            <CheckCircle2 className="h-4 w-4 text-blue-600" />
                            <span>Mark as Completed</span>
                          </DropdownMenuItem>
                        )}

                        {e.status !== 'ACTIVE' && (
                          <DropdownMenuItem
                            onClick={() => handleMarkStatus(e.id, 'ACTIVE')}
                            className="gap-2 cursor-pointer"
                          >
                            <RotateCcw className="h-4 w-4 text-emerald-600" />
                            <span>Reactivate to Active</span>
                          </DropdownMenuItem>
                        )}

                        {e.status === 'ACTIVE' && (
                          <DropdownMenuItem
                            onClick={() => handleOpenDrop(e.id, e.learner?.name || 'Student')}
                            className="gap-2 cursor-pointer text-amber-600 focus:text-amber-600"
                          >
                            <UserMinus className="h-4 w-4" />
                            <span>Drop Student</span>
                          </DropdownMenuItem>
                        )}

                        <DropdownMenuItem
                          onClick={() => handleOpenHistory(e.id, e.learner?.name || 'Student')}
                          className="gap-2 cursor-pointer"
                        >
                          <History className="h-4 w-4 text-muted-foreground" />
                          <span>Status History</span>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() => setDeleteTargetId(e.id)}
                          className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                        >
                          <span>Remove Record</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Modal: Assign Student */}
      <Dialog open={isAssignOpen} onOpenChange={setIsAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleAssignSubmit}>
            <DialogHeader>
              <DialogTitle>Enroll Student</DialogTitle>
              <DialogDescription>
                Assign an active member of this organization to this course.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="learner-select">
                  Select Member <span className="text-destructive">*</span>
                </Label>
                <Select value={selectedMemberId} onValueChange={setSelectedMemberId} required>
                  <SelectTrigger id="learner-select">
                    <SelectValue placeholder="Choose a member..." />
                  </SelectTrigger>
                  <SelectContent>
                    {availableMembers.length === 0 ? (
                      <div className="p-2 text-center text-xs text-muted-foreground">
                        All active members are already enrolled.
                      </div>
                    ) : (
                      availableMembers.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name} ({m.email}) — {m.role}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-reason">Assignment Note (Optional)</Label>
                <Input
                  id="assign-reason"
                  placeholder="e.g. Assigned as part of new employee onboarding"
                  value={assignReason}
                  onChange={(e) => setAssignReason(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAssignOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={assignMutation.isPending || !selectedMemberId}
                className="gap-1.5"
              >
                {assignMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <UserCheck className="h-4 w-4" />
                <span>Enroll Student</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Drop Student Confirmation */}
      <Dialog
        open={Boolean(dropEnrollmentId)}
        onOpenChange={(open) => !open && setDropEnrollmentId(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Drop Student from Course</DialogTitle>
            <DialogDescription>
              Are you sure you want to drop{' '}
              <span className="font-semibold text-foreground">{dropStudentName}</span> from this
              course? Their status will change to Dropped.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <Label htmlFor="admin-drop-reason" className="text-xs">
              Reason (Optional)
            </Label>
            <Input
              id="admin-drop-reason"
              placeholder="e.g. Requested removal by student or cohort rescheduled"
              value={dropReason}
              onChange={(e) => setDropReason(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDropEnrollmentId(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDrop}
              disabled={dropMutation.isPending}
            >
              {dropMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <span>Drop Student</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Status History Timeline */}
      <Dialog
        open={Boolean(historyEnrollmentId)}
        onOpenChange={(open) => !open && setHistoryEnrollmentId(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              <span>Enrollment Timeline — {historyStudentName}</span>
            </DialogTitle>
            <DialogDescription>
              Chronological log of all enrollment status transitions and assignments.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3 max-h-96 overflow-y-auto">
            {isHistoryLoading && (
              <div className="py-8 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                <p className="mt-2 text-xs text-muted-foreground">Loading history entries...</p>
              </div>
            )}

            {!isHistoryLoading && (!historyEntries || historyEntries.length === 0) && (
              <p className="text-center text-xs text-muted-foreground py-6">
                No history entries recorded for this enrollment.
              </p>
            )}

            {!isHistoryLoading &&
              historyEntries?.map((entry) => (
                <div key={entry.id} className="p-3 rounded-lg border bg-muted/30 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <span className="text-muted-foreground">{entry.fromStatus || 'START'}</span>
                      <span>→</span>
                      <span className="text-primary font-bold">{entry.toStatus}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </div>
                  {entry.reason && (
                    <p className="text-muted-foreground italic">
                      Note: &ldquo;{entry.reason}&rdquo;
                    </p>
                  )}
                  {entry.actorName && (
                    <p className="text-[11px] text-muted-foreground/80">
                      Action by: {entry.actorName}
                    </p>
                  )}
                </div>
              ))}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setHistoryEnrollmentId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: View Student Progress Breakdown */}
      <Dialog
        open={Boolean(progressEnrollmentId)}
        onOpenChange={(open) => !open && setProgressEnrollmentId(null)}
      >
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-primary" />
              <span>Student Progress: {progressStudentName}</span>
            </DialogTitle>
            <DialogDescription>
              Detailed lesson completion records and learning activity history.
            </DialogDescription>
          </DialogHeader>

          {isStudentProgressLoading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-3">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-xs text-muted-foreground">Loading progress details...</p>
            </div>
          ) : !studentProgressData ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              No progress records found for this student.
            </p>
          ) : (
            <div className="space-y-5 pt-2">
              {/* Progress Summary Card */}
              <div className="rounded-xl border bg-muted/30 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Course Completion
                  </span>
                  <Badge
                    variant={studentProgressData.progress.isCompleted ? 'default' : 'secondary'}
                    className="text-xs font-semibold"
                  >
                    {studentProgressData.progress.progressPercentage}% Completed
                  </Badge>
                </div>
                <Progress value={studentProgressData.progress.progressPercentage} className="h-2" />
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {studentProgressData.progress.completedLessons} completed,{' '}
                    {studentProgressData.progress.remainingLessons} remaining
                  </span>
                  <span>Total: {studentProgressData.progress.totalLessons} lessons</span>
                </div>
              </div>

              {/* Completed Lessons Checklist */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Completed Lessons ({studentProgressData.completedLessonsList.length})</span>
                </h4>
                {studentProgressData.completedLessonsList.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic border rounded-lg p-3 text-center border-dashed">
                    No lessons completed yet.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto border rounded-lg p-2 bg-card">
                    {studentProgressData.completedLessonsList.map((les) => (
                      <div
                        key={les.lessonId}
                        className="flex items-center justify-between p-1.5 text-xs rounded hover:bg-muted/50"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate font-medium">{les.title}</span>
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0 ml-2">
                          {new Date(les.completedAt).toLocaleDateString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Learning Activity Timeline */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-primary" />
                  <span>Recent Learning Activity History</span>
                </h4>
                {studentProgressData.recentActivity.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic border rounded-lg p-3 text-center border-dashed">
                    No recent activity records.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto border rounded-lg p-3 bg-card">
                    {studentProgressData.recentActivity.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-2 border-b last:border-0 pb-1.5 last:pb-0 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={`text-[9px] px-1 py-0 ${
                                act.action === 'COMPLETED'
                                  ? 'border-emerald-500 text-emerald-600'
                                  : act.action === 'ACCESSED'
                                    ? 'border-blue-500 text-blue-600'
                                    : 'border-muted-foreground text-muted-foreground'
                              }`}
                            >
                              {act.action}
                            </Badge>
                            <span className="font-medium text-foreground">
                              {act.lessonTitle || 'Lesson'}
                            </span>
                          </div>
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0">
                          {new Date(act.createdAt).toLocaleString(undefined, {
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
              </div>
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setProgressEnrollmentId(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        onOpenChange={(open) => {
          if (!open) setDeleteTargetId(null);
        }}
        title="Remove enrollment record?"
        description="This will permanently remove this student's enrollment record from the course."
        confirmLabel="Remove Record"
        isPending={deleteMutation.isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
