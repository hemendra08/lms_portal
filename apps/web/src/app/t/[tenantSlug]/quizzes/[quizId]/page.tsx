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
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useQuizAttempts, useQuizDetail, useStartQuizAttempt } from '@/lib/quiz-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  FileQuestion,
  HelpCircle,
  History,
  Loader2,
  PlayCircle,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

export default function QuizOverviewPage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;
  const quizId = params.quizId as string;

  const [startError, setStartError] = useState<string | null>(null);

  const { data: userOrgs } = useUserOrganizations();
  const userRole =
    userOrgs?.find((o) => o.organizationSlug === tenantSlug)?.role || 'STUDENT';
  const isStaff =
    userRole === 'OWNER' || userRole === 'ADMIN' || userRole === 'INSTRUCTOR';

  const {
    data: quiz,
    isLoading: isLoadingQuiz,
    isError: isQuizError,
    error: quizError,
  } = useQuizDetail(tenantSlug, quizId);
  const { data: attempts, isLoading: isLoadingAttempts } = useQuizAttempts(tenantSlug, quizId);
  const startAttemptMutation = useStartQuizAttempt(tenantSlug, quizId);

  const activeAttempt = attempts?.find((a) => a.status === 'IN_PROGRESS');
  const completedAttemptsCount = attempts?.filter((a) => a.status !== 'IN_PROGRESS').length ?? 0;
  const isMaxAttemptsReached =
    quiz?.maxAttempts != null && completedAttemptsCount >= quiz.maxAttempts && !activeAttempt;
  const isQuizClosedToLearners = Boolean(quiz && quiz.status !== 'PUBLISHED');

  const handleStartOrResume = async () => {
    setStartError(null);
    try {
      const attempt = await startAttemptMutation.mutateAsync();
      router.push(`/t/${tenantSlug}/quizzes/${quizId}/take/${attempt.id}`);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start quiz attempt.');
    }
  };

  if (isLoadingQuiz || isLoadingAttempts) {
    return (
      <div className="container mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isQuizError || !quiz) {
    return (
      <div className="container mx-auto max-w-4xl p-6">
        <Card className="border-destructive/40 bg-destructive/5 text-center p-8">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive mb-3" />
          <h2 className="text-xl font-bold text-destructive">Failed to load quiz</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {quizError instanceof Error ? quizError.message : 'Quiz not found or inaccessible.'}
          </p>
          <Link href={`/t/${tenantSlug}/quizzes`} className="mt-4 inline-block">
            <Button variant="outline">Back to Quizzes</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-4xl space-y-8 p-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link href={`/t/${tenantSlug}/quizzes`}>
          <Button variant="ghost" size="sm" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Quizzes
          </Button>
        </Link>
      </div>

      {startError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive flex items-center gap-3">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <p>{startError}</p>
        </div>
      )}

      {/* Quiz Hero Overview Card */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  quiz.status === 'PUBLISHED'
                    ? 'default'
                    : quiz.status === 'DRAFT'
                      ? 'secondary'
                      : 'outline'
                }
              >
                {quiz.status}
              </Badge>
              {quiz.courseTitle && <Badge variant="outline">Course: {quiz.courseTitle}</Badge>}
            </div>
          </div>
          <CardTitle className="text-3xl font-bold">{quiz.title}</CardTitle>
          {quiz.description && (
            <CardDescription className="text-base text-foreground/80">
              {quiz.description}
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Key Quiz Parameters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-lg bg-muted/40 p-4 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Questions</p>
              <p className="text-xl font-bold text-foreground flex items-center justify-center gap-1.5 mt-1">
                <FileQuestion className="h-4 w-4 text-primary" />
                {quiz.totalQuestions}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Points</p>
              <p className="text-xl font-bold text-foreground flex items-center justify-center gap-1.5 mt-1">
                <Award className="h-4 w-4 text-amber-500" />
                {quiz.totalPoints}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Time Limit</p>
              <p className="text-xl font-bold text-foreground flex items-center justify-center gap-1.5 mt-1">
                <Clock className="h-4 w-4 text-blue-500" />
                {quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes} mins` : 'Untimed'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Passing Score</p>
              <p className="text-xl font-bold text-foreground flex items-center justify-center gap-1.5 mt-1">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                {quiz.passingScorePercentage}%
              </p>
            </div>
          </div>

          {/* Instructions */}
          {quiz.instructions && (
            <div className="rounded-lg border border-border bg-card p-4 space-y-2">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-primary" />
                Instructions & Rules
              </h4>
              <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed">
                {quiz.instructions}
              </p>
            </div>
          )}

          {/* Attempts remaining banner */}
          <div className="flex items-center justify-between text-sm text-muted-foreground px-1">
            <span>
              Allowed Attempts:{' '}
              <strong className="text-foreground">
                {quiz.maxAttempts ? quiz.maxAttempts : 'Unlimited'}
              </strong>
            </span>
            <span>
              Attempts Completed:{' '}
              <strong className="text-foreground">{completedAttemptsCount}</strong>
            </span>
          </div>
        </CardContent>

        <CardFooter className="border-t pt-6 flex justify-between items-center">
          <Link href={`/t/${tenantSlug}/quizzes`}>
            <Button variant="outline">Cancel</Button>
          </Link>

          {isQuizClosedToLearners && !isStaff ? (
            <Button disabled className="cursor-not-allowed">
              Quiz Unavailable ({quiz.status})
            </Button>
          ) : isMaxAttemptsReached ? (
            <Button disabled className="cursor-not-allowed">
              Max Attempts Reached
            </Button>
          ) : (
            <Button
              size="lg"
              onClick={handleStartOrResume}
              disabled={startAttemptMutation.isPending}
              className="flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-8"
            >
              {startAttemptMutation.isPending ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <PlayCircle className="h-5 w-5" />
              )}
              {activeAttempt ? 'Resume Active Attempt' : 'Start Quiz Attempt'}
            </Button>
          )}
        </CardFooter>
      </Card>

      {/* Attempt History Section */}
      <div className="space-y-4">
        <h3 className="text-xl font-bold flex items-center gap-2">
          <History className="h-5 w-5 text-primary" />
          Attempt History
        </h3>

        {attempts && attempts.length > 0 ? (
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Attempt</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date Started</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {attempts.map((att) => (
                  <TableRow key={att.id}>
                    <TableCell className="font-semibold">Attempt #{att.attemptNumber}</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          att.status === 'SUBMITTED'
                            ? 'default'
                            : att.status === 'IN_PROGRESS'
                              ? 'secondary'
                              : 'outline'
                        }
                      >
                        {att.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(att.startedAt).toLocaleString()}
                    </TableCell>
                    <TableCell>
                      {att.status === 'SUBMITTED' ? (
                        <span className="font-semibold text-foreground">
                          {att.score} / {att.totalPoints} ({att.scorePercentage}%)
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {att.status === 'SUBMITTED' ? (
                        att.passed ? (
                          <Badge className="bg-emerald-600 text-white flex items-center gap-1 w-fit">
                            <CheckCircle2 className="h-3 w-3" />
                            Passed
                          </Badge>
                        ) : (
                          <Badge variant="destructive" className="flex items-center gap-1 w-fit">
                            <XCircle className="h-3 w-3" />
                            Failed
                          </Badge>
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground">In Progress</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {att.status === 'IN_PROGRESS' ? (
                        <Link href={`/t/${tenantSlug}/quizzes/${quizId}/take/${att.id}`}>
                          <Button size="sm" variant="default">
                            Resume
                          </Button>
                        </Link>
                      ) : (
                        <Link href={`/t/${tenantSlug}/quizzes/${quizId}/attempts/${att.id}`}>
                          <Button size="sm" variant="outline">
                            View Results
                          </Button>
                        </Link>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        ) : (
          <Card className="border-dashed p-8 text-center text-muted-foreground text-sm">
            No previous attempts recorded. Click &quot;Start Quiz Attempt&quot; above to begin.
          </Card>
        )}
      </div>
    </div>
  );
}
