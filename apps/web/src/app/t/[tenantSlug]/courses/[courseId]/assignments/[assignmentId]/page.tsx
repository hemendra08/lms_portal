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
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useAssignmentDetail,
  useAssignmentSubmissions,
  useGradeSubmission,
  useRequestResubmission,
  useSubmitAssignment,
  useUpdateAssignment,
} from '@/lib/assignment-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import { type AssignmentSubmissionResponse, sanitizeHref } from '@learnsphere/shared';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileText,
  FileUp,
  Loader2,
  MessageSquare,
  PenSquare,
  RefreshCw,
  Send,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function AssignmentDetailPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';
  const courseId = (params.courseId as string) || '';
  const assignmentId = (params.assignmentId as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  const {
    data: assignment,
    isLoading,
    isError,
    error,
    refetch,
  } = useAssignmentDetail(tenantSlug, assignmentId);

  const { data: submissionsQueue, isLoading: isQueueLoading } = useAssignmentSubmissions(
    tenantSlug,
    assignmentId,
    isInstructorOrHigher,
  );

  const updateAssignmentMutation = useUpdateAssignment(tenantSlug, assignmentId, courseId);
  const submitAssignmentMutation = useSubmitAssignment(tenantSlug, assignmentId);
  const gradeSubmissionMutation = useGradeSubmission(tenantSlug, assignmentId);
  const requestResubmissionMutation = useRequestResubmission(tenantSlug, assignmentId);

  // Student submission form states
  const { toast } = useToast();
  const [submissionText, setSubmissionText] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [showResubmitForm, setShowResubmitForm] = React.useState(false);

  // Instructor grading dialog state
  const [gradingSubmission, setGradingSubmission] =
    React.useState<AssignmentSubmissionResponse | null>(null);
  const [gradePoints, setGradePoints] = React.useState<number>(0);
  const [feedback, setFeedback] = React.useState('');
  const [gradeError, setGradeError] = React.useState<string | null>(null);

  // Instructor revision dialog state
  const [revisionSubmission, setRevisionSubmission] =
    React.useState<AssignmentSubmissionResponse | null>(null);
  const [revisionFeedback, setRevisionFeedback] = React.useState('');
  const [revisionError, setRevisionError] = React.useState<string | null>(null);

  const activeSubmission = assignment?.activeSubmission ?? null;
  const isGraded = activeSubmission?.status === 'GRADED';
  const isRevisionRequested = activeSubmission?.status === 'RESUBMISSION_REQUESTED';
  const isSubmitted = activeSubmission?.status === 'SUBMITTED';

  const handlePublishToggle = async () => {
    if (!assignment) return;
    const nextStatus = assignment.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      await updateAssignmentMutation.mutateAsync({ status: nextStatus });
      toast({
        variant: 'success',
        title: nextStatus === 'PUBLISHED' ? 'Assignment published' : 'Assignment moved to draft',
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Unable to update assignment status.',
      });
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!submissionText.trim() && !selectedFile) {
      setSubmitError('Please provide either text notes or a file upload');
      return;
    }

    if (selectedFile) {
      const ext = selectedFile.name.split('.').pop()?.toLowerCase() || '';
      const allowed = assignment?.allowedFileTypes || ['pdf', 'docx', 'zip', 'txt'];
      if (!allowed.includes(ext)) {
        setSubmitError(`File type .${ext} is not allowed. Supported: ${allowed.join(', ')}`);
        return;
      }
      const maxBytes = (assignment?.maxFileSizeMb || 15) * 1024 * 1024;
      if (selectedFile.size > maxBytes) {
        setSubmitError(`File size exceeds maximum of ${assignment?.maxFileSizeMb || 15}MB`);
        return;
      }
    }

    try {
      setIsSubmitting(true);
      await submitAssignmentMutation.mutateAsync({
        text: submissionText.trim() || undefined,
        file: selectedFile || undefined,
      });
      setSubmissionText('');
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setShowResubmitForm(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit assignment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gradingSubmission) return;
    setGradeError(null);

    if (gradePoints < 0 || gradePoints > (assignment?.maxPoints || 100)) {
      setGradeError(`Grade points must be between 0 and ${assignment?.maxPoints || 100}`);
      return;
    }

    try {
      await gradeSubmissionMutation.mutateAsync({
        submissionId: gradingSubmission.id,
        gradePoints,
        feedback,
      });
      setGradingSubmission(null);
      setFeedback('');
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : 'Failed to record grade');
    }
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionSubmission) return;
    setRevisionError(null);

    if (!revisionFeedback.trim()) {
      setRevisionError('Feedback instructions are required when requesting revisions');
      return;
    }

    try {
      await requestResubmissionMutation.mutateAsync({
        submissionId: revisionSubmission.id,
        feedback: revisionFeedback,
      });
      setRevisionSubmission(null);
      setRevisionFeedback('');
    } catch (err) {
      setRevisionError(err instanceof Error ? err.message : 'Failed to request revision');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-6 w-36" />
        <Skeleton className="h-10 w-72" />
        <Card>
          <CardHeader>
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-24 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !assignment) {
    return (
      <Card className="border-destructive/20 bg-destructive/5 text-center p-8 max-w-md mx-auto">
        <CardHeader className="items-center pb-2">
          <AlertCircle className="h-10 w-10 text-destructive mb-2" />
          <CardTitle className="text-base font-semibold">Assignment Unavailable</CardTitle>
          <CardDescription className="text-xs">
            {error instanceof Error
              ? error.message
              : 'Assignment could not be found or access was denied.'}
          </CardDescription>
        </CardHeader>
        <CardFooter className="justify-center pt-2">
          <Button onClick={() => refetch()} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* 1. Breadcrumb & Title */}
      <div className="space-y-2 border-b pb-4">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="p-0 h-auto text-xs text-muted-foreground gap-1.5 hover:text-foreground"
        >
          <Link href={`/t/${tenantSlug}/courses/${courseId}/assignments`}>
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Course Assignments</span>
          </Link>
        </Button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {assignment.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Badge
                variant="outline"
                className={`text-[10px] font-semibold ${
                  assignment.status === 'PUBLISHED'
                    ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                    : 'border-amber-500/30 text-amber-600 bg-amber-500/10'
                }`}
              >
                {assignment.status}
              </Badge>
              <span>•</span>
              <span className="flex items-center gap-1 font-medium text-foreground">
                <FileCheck className="h-3.5 w-3.5 text-primary" />
                <span>{assignment.maxPoints} Points Max</span>
              </span>
              <span>•</span>
              <span>Passing: {assignment.passingPoints} pts</span>
              {assignment.dueDate && (
                <>
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-blue-600" />
                    <span>Due {new Date(assignment.dueDate).toLocaleDateString()}</span>
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Instructor Controls */}
          {isInstructorOrHigher && (
            <Button
              size="sm"
              variant={assignment.status === 'PUBLISHED' ? 'outline' : 'default'}
              onClick={handlePublishToggle}
              disabled={updateAssignmentMutation.isPending}
              className="text-xs shrink-0"
            >
              {assignment.status === 'PUBLISHED' ? 'Unpublish to Draft' : 'Publish Assignment'}
            </Button>
          )}
        </div>
      </div>

      {/* 2. Instructions Card */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <span>Assignment Instructions</span>
          </CardTitle>
          <CardDescription className="text-xs">
            Review instructions carefully before submitting your work.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="p-4 rounded-lg bg-muted/30 border border-border leading-relaxed whitespace-pre-wrap text-foreground">
            {assignment.instructions}
          </div>

          <div className="flex flex-wrap items-center justify-between text-xs text-muted-foreground border-t pt-3 gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-foreground">Allowed Submission Types:</span>
              {assignment.allowFileUploads && (
                <Badge variant="secondary" className="text-[10px]">
                  File Attachment
                </Badge>
              )}
              {assignment.allowTextSubmissions && (
                <Badge variant="secondary" className="text-[10px]">
                  Text Notes
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px]">
              <Clock className="h-3.5 w-3.5" />
              <span>Max Attempts: {assignment.allowedAttempts}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. Student Workflow: Submissions & Results */}
      {!isInstructorOrHigher && (
        <div className="space-y-4">
          {/* A. If Graded: Show Results Card */}
          {isGraded && activeSubmission && (
            <Card className="border-emerald-500/30 bg-emerald-500/5">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-bold flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                    <Award className="h-5 w-5" />
                    <span>
                      Assignment Graded: {activeSubmission.passed ? 'PASSED' : 'NEEDS IMPROVEMENT'}
                    </span>
                  </CardTitle>
                  <div className="text-right">
                    <div className="text-2xl font-extrabold text-foreground">
                      {activeSubmission.gradePoints} / {assignment.maxPoints}
                    </div>
                    <span className="text-[11px] text-muted-foreground font-medium">
                      Score: {activeSubmission.gradePercentage}%
                    </span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs pt-1">
                {activeSubmission.feedback && (
                  <div className="p-3 rounded-lg bg-background border border-emerald-500/20 space-y-1">
                    <p className="font-semibold text-foreground flex items-center gap-1">
                      <MessageSquare className="h-3.5 w-3.5 text-primary" />
                      <span>Instructor Feedback:</span>
                    </p>
                    <p className="text-muted-foreground italic">"{activeSubmission.feedback}"</p>
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">
                  Graded on{' '}
                  {activeSubmission.gradedAt
                    ? new Date(activeSubmission.gradedAt).toLocaleDateString()
                    : ''}
                </p>
              </CardContent>
            </Card>
          )}

          {/* B. If Revision Requested */}
          {isRevisionRequested && activeSubmission && (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-amber-700 dark:text-amber-400">
                  <AlertCircle className="h-4 w-4" />
                  <span>Resubmission Requested by Instructor</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {activeSubmission.feedback && (
                  <div className="p-3 rounded-lg bg-background border border-amber-500/20">
                    <p className="font-semibold text-foreground mb-1">Required Revisions:</p>
                    <p className="text-muted-foreground italic">"{activeSubmission.feedback}"</p>
                  </div>
                )}
                {!showResubmitForm && (
                  <Button
                    size="sm"
                    onClick={() => setShowResubmitForm(true)}
                    className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit Revised Work (Attempt #{activeSubmission.attemptNumber + 1})</span>
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* C. If Submitted (Under Review) */}
          {isSubmitted && activeSubmission && !isRevisionRequested && (
            <Card className="border-blue-500/30 bg-blue-500/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-blue-700 dark:text-blue-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Submission Received (Attempt #{activeSubmission.attemptNumber})</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Submitted on {new Date(activeSubmission.submittedAt).toLocaleDateString()} at{' '}
                  {new Date(activeSubmission.submittedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  . Your work is currently awaiting instructor evaluation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {activeSubmission.submissionText && (
                  <div className="p-3 rounded-lg bg-background border text-xs text-muted-foreground whitespace-pre-wrap">
                    {activeSubmission.submissionText}
                  </div>
                )}
                {activeSubmission.attachmentFilename && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg border bg-background text-xs">
                    <FileText className="h-4 w-4 text-primary" />
                    <span className="font-medium text-foreground">
                      {activeSubmission.attachmentFilename}
                    </span>
                    <Button
                      asChild
                      size="sm"
                      variant="ghost"
                      className="h-6 text-[11px] ml-auto gap-1"
                    >
                      <a href={sanitizeHref(activeSubmission.attachmentUrl) || '#'} download>
                        <Download className="h-3 w-3" />
                        <span>Download</span>
                      </a>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* D. Submission Form (When not submitted, or resubmission active) */}
          {(!activeSubmission || showResubmitForm) && (
            <Card className="border-border">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <FileUp className="h-4 w-4 text-primary" />
                  <span>Submit Assignment</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Enter your text answers and/or attach your completed project files.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleStudentSubmit} className="space-y-4 text-xs">
                  {submitError && (
                    <div className="p-3 text-xs bg-destructive/10 text-destructive rounded-lg flex items-center gap-2 border border-destructive/20">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {assignment.allowTextSubmissions && (
                    <div className="space-y-1">
                      <Label htmlFor="subText" className="text-xs font-semibold">
                        Written Submission / Notes
                      </Label>
                      <textarea
                        id="subText"
                        rows={5}
                        placeholder="Type or paste your written answers, mathematical proof, or submission notes here..."
                        value={submissionText}
                        onChange={(e) => setSubmissionText(e.target.value)}
                        className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      />
                    </div>
                  )}

                  {assignment.allowFileUploads && (
                    <div className="space-y-1">
                      <Label htmlFor="subFile" className="text-xs font-semibold">
                        File Attachment (
                        {(assignment.allowedFileTypes || ['pdf', 'docx', 'zip', 'txt'])
                          .map((t) => `.${t}`)
                          .join(', ')}{' '}
                        — Max {assignment.maxFileSizeMb}MB)
                      </Label>
                      <Input
                        ref={fileInputRef}
                        id="subFile"
                        type="file"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        className="text-xs h-9 cursor-pointer"
                        accept={(assignment.allowedFileTypes || ['pdf', 'docx', 'zip', 'txt'])
                          .map((t) => `.${t}`)
                          .join(',')}
                      />
                    </div>
                  )}

                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSubmitting}
                    className="w-full sm:w-auto gap-2 text-xs"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    <span>{showResubmitForm ? 'Submit Revision' : 'Submit Assignment'}</span>
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 4. Instructor Workflow: Submissions & Grading Queue */}
      {isInstructorOrHigher && (
        <Card className="border-border">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  <span>Student Submissions & Grading Queue</span>
                </CardTitle>
                <CardDescription className="text-xs">
                  Review student coursework, download protected attachments, and record qualitative
                  feedback.
                </CardDescription>
              </div>
              <Badge variant="outline" className="text-xs">
                {submissionsQueue?.length ?? 0} Submissions
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {isQueueLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !submissionsQueue || submissionsQueue.length === 0 ? (
              <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
                <Users className="h-8 w-8 mx-auto mb-1.5 opacity-40" />
                <p className="font-semibold text-foreground">No student submissions yet</p>
                <p className="text-[11px] mt-0.5">
                  Submissions will appear here in real-time as learners submit.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 text-xs">
                      <TableHead className="font-semibold">Learner</TableHead>
                      <TableHead className="font-semibold text-center">Attempt</TableHead>
                      <TableHead className="font-semibold">Status</TableHead>
                      <TableHead className="font-semibold text-center">Score</TableHead>
                      <TableHead className="font-semibold">Submitted</TableHead>
                      <TableHead className="font-semibold text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {submissionsQueue.map((sub) => (
                      <TableRow key={sub.id} className="text-xs hover:bg-muted/30">
                        <TableCell className="font-medium">
                          <p className="font-semibold text-foreground truncate">
                            {sub.learnerName}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {sub.learnerEmail}
                          </p>
                        </TableCell>
                        <TableCell className="text-center font-medium">
                          #{sub.attemptNumber}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-[9px] font-semibold ${
                              sub.status === 'GRADED'
                                ? 'border-emerald-500/30 text-emerald-600 bg-emerald-500/10'
                                : sub.status === 'RESUBMISSION_REQUESTED'
                                  ? 'border-amber-500/30 text-amber-600 bg-amber-500/10'
                                  : 'border-blue-500/30 text-blue-600 bg-blue-500/10'
                            }`}
                          >
                            {sub.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-center font-bold">
                          {sub.gradePoints !== null && sub.gradePoints !== undefined
                            ? `${sub.gradePoints}/${assignment.maxPoints}`
                            : '—'}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-[11px]">
                          {new Date(sub.submittedAt).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {sub.attachmentUrl && (
                              <Button
                                asChild
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs px-2"
                              >
                                <a
                                  href={sanitizeHref(sub.attachmentUrl) || '#'}
                                  download
                                  title="Download Student File"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </a>
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setGradeError(null);
                                setGradingSubmission(sub);
                                setGradePoints(sub.gradePoints ?? assignment.maxPoints);
                                setFeedback(sub.feedback ?? '');
                              }}
                              className="h-7 text-xs px-2.5"
                            >
                              <PenSquare className="h-3 w-3 mr-1 text-primary" />
                              Grade
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setRevisionError(null);
                                setRevisionSubmission(sub);
                                setRevisionFeedback('');
                              }}
                              className="h-7 text-xs px-2 text-amber-600 hover:text-amber-700"
                              title="Request Revision"
                            >
                              <RefreshCw className="h-3 w-3" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* 5. Instructor Grade Dialog */}
      {gradingSubmission && (
        <Dialog open={Boolean(gradingSubmission)} onOpenChange={() => setGradingSubmission(null)}>
          <DialogContent className="max-w-md">
            <form onSubmit={handleGradeSubmit}>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  <Award className="h-5 w-5 text-emerald-600" />
                  <span>Grade Submission: {gradingSubmission.learnerName}</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Attempt #{gradingSubmission.attemptNumber} • Max Points: {assignment.maxPoints}
                </DialogDescription>
              </DialogHeader>

              {gradeError && (
                <div className="mt-2 p-2.5 text-xs bg-destructive/10 text-destructive rounded-lg flex items-center gap-2 border border-destructive/20">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{gradeError}</span>
                </div>
              )}

              <div className="space-y-3.5 py-4 text-xs">
                {gradingSubmission.submissionText && (
                  <div className="space-y-1">
                    <Label className="text-[11px] font-semibold text-muted-foreground">
                      Student Text:
                    </Label>
                    <div className="p-2.5 rounded-lg border bg-muted/30 text-xs max-h-36 overflow-y-auto whitespace-pre-wrap">
                      {gradingSubmission.submissionText}
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="gradePts" className="text-xs font-semibold">
                    Score (out of {assignment.maxPoints}) *
                  </Label>
                  <Input
                    id="gradePts"
                    type="number"
                    min={0}
                    max={assignment.maxPoints}
                    value={gradePoints}
                    onChange={(e) => setGradePoints(Number(e.target.value))}
                    className="h-8 text-xs"
                    required
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="fb" className="text-xs font-semibold">
                    Qualitative Feedback *
                  </Label>
                  <textarea
                    id="fb"
                    rows={4}
                    placeholder="Provide actionable praise, corrections, and rubric notes..."
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    required
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setGradingSubmission(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={gradeSubmissionMutation.isPending}
                  className="gap-1.5"
                >
                  {gradeSubmissionMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Save Grade & Feedback</span>
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* 6. Instructor Revision Request Dialog */}
      {revisionSubmission && (
        <Dialog open={Boolean(revisionSubmission)} onOpenChange={() => setRevisionSubmission(null)}>
          <DialogContent className="max-w-md">
            <form onSubmit={handleRevisionSubmit}>
              <DialogHeader>
                <DialogTitle className="text-base font-bold flex items-center gap-2 text-amber-600">
                  <RefreshCw className="h-4 w-4" />
                  <span>Request Student Resubmission</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Ask {revisionSubmission.learnerName} to revise their coursework.
                </DialogDescription>
              </DialogHeader>

              {revisionError && (
                <div className="mt-2 p-2.5 text-xs bg-destructive/10 text-destructive rounded-lg flex items-center gap-2 border border-destructive/20">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{revisionError}</span>
                </div>
              )}

              <div className="space-y-3.5 py-4 text-xs">
                <div className="space-y-1">
                  <Label htmlFor="revFb" className="text-xs font-semibold">
                    Revision Notes & Instructions *
                  </Label>
                  <textarea
                    id="revFb"
                    rows={4}
                    placeholder="Explain what was missing or needs improvement before the assignment can be graded..."
                    value={revisionFeedback}
                    onChange={(e) => setRevisionFeedback(e.target.value)}
                    className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-xs shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    required
                  />
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setRevisionSubmission(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={requestResubmissionMutation.isPending}
                  className="gap-1.5 bg-amber-600 hover:bg-amber-700 text-white"
                >
                  {requestResubmissionMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>Send Revision Request</span>
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
