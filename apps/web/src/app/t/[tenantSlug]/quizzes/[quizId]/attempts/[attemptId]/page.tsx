'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuizAttempt } from '@/lib/quiz-query';
import type { QuizAttemptAnswerResponse } from '@learnsphere/shared';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function QuizResultsPage() {
  const params = useParams();
  const tenantSlug = params.tenantSlug as string;
  const quizId = params.quizId as string;
  const attemptId = params.attemptId as string;

  const {
    data: attempt,
    isLoading,
    isError,
    error,
  } = useQuizAttempt(tenantSlug, quizId, attemptId);

  if (isLoading) {
    return (
      <div className="container mx-auto max-w-4xl space-y-6 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !attempt) {
    return (
      <div className="container mx-auto max-w-4xl p-6">
        <Card className="border-destructive/40 bg-destructive/5 text-center p-8">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive mb-3" />
          <h2 className="text-xl font-bold text-destructive">Failed to load quiz results</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {error instanceof Error ? error.message : 'Attempt not found or unauthorized.'}
          </p>
          <Link href={`/t/${tenantSlug}/quizzes/${quizId}`} className="mt-4 inline-block">
            <Button variant="outline">Back to Quiz</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const answersMap = new Map<string, QuizAttemptAnswerResponse>();
  for (const ans of attempt.answers) {
    answersMap.set(ans.questionId, ans);
  }
  const isExpired = attempt.status === 'EXPIRED';
  const isScoreHidden = attempt.scorePercentage === null && attempt.passed === null;

  return (
    <div className="container mx-auto max-w-4xl space-y-8 p-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link href={`/t/${tenantSlug}/quizzes/${quizId}`}>
          <Button variant="ghost" size="sm" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Quiz Overview
          </Button>
        </Link>
        <Link href={`/t/${tenantSlug}/quizzes/${quizId}`}>
          <Button size="sm" variant="outline" className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4" />
            Take Quiz Again
          </Button>
        </Link>
      </div>

      {/* Graded Result Hero Card */}
      <Card
        className={`border-2 ${
          isExpired
            ? 'border-amber-500/40 bg-amber-500/5'
            : attempt.passed
              ? 'border-emerald-500/40 bg-emerald-500/5'
              : 'border-destructive/40 bg-destructive/5'
        }`}
      >
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-card shadow-sm">
            {isExpired ? (
              <Clock className="h-9 w-9 text-amber-500" />
            ) : attempt.passed ? (
              <CheckCircle2 className="h-9 w-9 text-emerald-500" />
            ) : (
              <XCircle className="h-9 w-9 text-destructive" />
            )}
          </div>
          <Badge
            className={`mx-auto mb-2 text-sm px-3 py-1 ${
              isExpired
                ? 'bg-amber-600 text-white'
                : attempt.passed
                  ? 'bg-emerald-600 text-white'
                  : 'bg-destructive text-destructive-foreground'
            }`}
          >
            {isExpired
              ? 'Time Expired'
              : attempt.passed
                ? 'Assessment Passed'
                : 'Assessment Failed'}
          </Badge>
          <CardTitle className="text-3xl font-extrabold text-foreground">
            {isScoreHidden ? 'Attempt Recorded' : `${attempt.scorePercentage ?? 0}% Final Score`}
          </CardTitle>
          <CardDescription className="text-sm">
            {attempt.quizTitle} • Attempt #{attempt.attemptNumber}
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-lg bg-card border p-4 text-center mt-4">
            <div>
              <p className="text-xs text-muted-foreground">Points Earned</p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {attempt.score ?? 0} / {attempt.totalPoints}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Passing Threshold</p>
              <p className="text-lg font-bold text-foreground mt-0.5">
                {attempt.passingScorePercentage}%
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Status</p>
              <p className="text-lg font-bold text-foreground mt-0.5">{attempt.status}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Submitted At</p>
              <p className="text-xs font-semibold text-foreground mt-1.5">
                {attempt.submittedAt ? new Date(attempt.submittedAt).toLocaleTimeString() : '—'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Answer Review Section */}
      <div className="space-y-4">
        <div>
          <h3 className="text-xl font-bold tracking-tight">Question Review & Feedback</h3>
          <p className="text-xs text-muted-foreground">
            Inspect your responses and detailed explanations for each question.
          </p>
        </div>

        <div className="space-y-4">
          {attempt.questions.map((q, idx) => {
            const studentAns = answersMap.get(q.id);
            const selectedOptionIds = studentAns?.selectedOptionIds ?? [];
            const hasRevealedCorrectness = studentAns?.isCorrect !== undefined && studentAns?.isCorrect !== null;
            const isAnswerCorrect = studentAns?.isCorrect ?? false;
            const pointsEarned = studentAns?.pointsEarned ?? 0;

            return (
              <Card key={q.id} className="shadow-sm">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-bold text-foreground">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          {hasRevealedCorrectness ? (
                            <Badge
                              variant={isAnswerCorrect ? 'default' : 'destructive'}
                              className={`text-[10px] ${isAnswerCorrect ? 'bg-emerald-600' : ''}`}
                            >
                              {isAnswerCorrect ? 'Correct' : 'Incorrect'}
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-[10px]">
                              Answers Hidden
                            </Badge>
                          )}
                          <Badge variant="outline" className="text-[10px]">
                            {pointsEarned} / {q.points} {q.points === 1 ? 'pt' : 'pts'}
                          </Badge>
                        </div>
                        <h4 className="font-semibold text-base mt-1.5 leading-snug">
                          {q.questionText}
                        </h4>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-2">
                  {q.options.map((opt) => {
                    const isSelected = selectedOptionIds.includes(opt.id);
                    const isOptionCorrect = opt.isCorrect;

                    let optionBorderClass = 'border-border bg-card';
                    if (isOptionCorrect) {
                      optionBorderClass =
                        'border-emerald-500/50 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 font-medium';
                    } else if (isSelected && !isOptionCorrect) {
                      optionBorderClass =
                        'border-destructive/50 bg-destructive/10 text-destructive font-medium';
                    }

                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between rounded-md border px-3.5 py-2.5 text-sm ${optionBorderClass}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              isSelected ? 'bg-primary' : 'bg-muted-foreground/30'
                            }`}
                          />
                          <span>{opt.optionText}</span>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          {isSelected && (
                            <Badge variant="secondary" className="text-[10px]">
                              Your Selection
                            </Badge>
                          )}
                          {isOptionCorrect && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Correct Answer
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Feedback explanation if provided */}
                  {q.explanation && (
                    <div className="mt-3 rounded-md bg-muted/50 p-3 text-xs text-muted-foreground">
                      <strong className="text-foreground">Feedback Note: </strong>
                      {q.explanation}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
