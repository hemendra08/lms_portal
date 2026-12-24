'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useQuizAttempt, useSaveQuizAnswer, useSubmitQuizAttempt } from '@/lib/quiz-query';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export default function QuizRunnerPage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;
  const quizId = params.quizId as string;
  const attemptId = params.attemptId as string;

  const {
    data: attempt,
    isLoading,
    isError,
    error,
  } = useQuizAttempt(tenantSlug, quizId, attemptId);

  const saveAnswerMutation = useSaveQuizAnswer(tenantSlug, quizId, attemptId);
  const submitAttemptMutation = useSubmitQuizAttempt(tenantSlug, quizId, attemptId);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, string[]>>({});
  const [flaggedIds, setFlaggedIds] = useState<Record<string, boolean>>({});
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);
  const loadedAttemptIdRef = useRef<string | null>(null);
  const hasAutoSubmittedRef = useRef(false);
  const { toast } = useToast();

  // Initialize selected answers once per loaded attempt so refetches never wipe in-flight local edits
  useEffect(() => {
    if (!attempt || loadedAttemptIdRef.current === attempt.id) return;
    loadedAttemptIdRef.current = attempt.id;
    hasAutoSubmittedRef.current = false;
    const initial: Record<string, string[]> = {};
    for (const ans of attempt.answers) {
      initial[ans.questionId] = ans.selectedOptionIds;
    }
    setSelectedAnswers(initial);
  }, [attempt]);

  const handleSubmitAttempt = useCallback(async () => {
    try {
      await submitAttemptMutation.mutateAsync();
      setIsSubmitModalOpen(false);
      router.push(`/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}`);
    } catch (err) {
      toast({
        title: 'Failed to submit quiz',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  }, [submitAttemptMutation, router, tenantSlug, quizId, attemptId, toast]);

  // Server countdown timer
  useEffect(() => {
    if (!attempt?.expiresAt || attempt.status !== 'IN_PROGRESS') {
      setTimeLeftSeconds(null);
      return;
    }

    const expiresTime = new Date(attempt.expiresAt).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const remaining = Math.max(0, Math.floor((expiresTime - now) / 1000));
      setTimeLeftSeconds(remaining);

      if (remaining <= 0 && !hasAutoSubmittedRef.current) {
        hasAutoSubmittedRef.current = true;
        clearInterval(interval);
        submitAttemptMutation
          .mutateAsync()
          .catch(() => {
            // Backend may return ATTEMPT_EXPIRED after finalizing expiry
          })
          .finally(() => {
            setIsSubmitModalOpen(false);
            router.replace(`/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}`);
          });
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [attempt?.expiresAt, attempt?.status, submitAttemptMutation, router, tenantSlug, quizId, attemptId]);

  // If already submitted or expired, navigate to results
  useEffect(() => {
    if (attempt && (attempt.status === 'SUBMITTED' || attempt.status === 'EXPIRED')) {
      router.replace(`/t/${tenantSlug}/quizzes/${quizId}/attempts/${attemptId}`);
    }
  }, [attempt, tenantSlug, quizId, attemptId, router]);

  const questions = attempt?.questions ?? [];
  const currentQuestion = questions[currentIndex];

  const answeredQuestionIds = useMemo(() => {
    return Object.entries(selectedAnswers)
      .filter(([_, opts]) => opts.length > 0)
      .map(([qId]) => qId);
  }, [selectedAnswers]);

  const answeredCount = answeredQuestionIds.length;
  const totalQuestions = questions.length;
  const progressPercentage =
    totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  // Keyboard arrow navigation between questions
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isSubmitModalOpen) return;
      if (e.key === 'ArrowRight' && currentIndex < totalQuestions - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((prev) => prev - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, totalQuestions, isSubmitModalOpen]);

  const toggleFlagCurrent = () => {
    if (!currentQuestion) return;
    setFlaggedIds((prev) => ({
      ...prev,
      [currentQuestion.id]: !prev[currentQuestion.id],
    }));
  };

  // Handle option selection
  const handleSelectOption = (optionId: string) => {
    if (!currentQuestion) return;

    let updatedOptions: string[];
    const existing = selectedAnswers[currentQuestion.id] || [];

    if (currentQuestion.questionType === 'SINGLE_CHOICE') {
      updatedOptions = [optionId];
    } else {
      // Multiple choice toggle
      if (existing.includes(optionId)) {
        updatedOptions = existing.filter((id) => id !== optionId);
      } else {
        updatedOptions = [...existing, optionId];
      }
    }

    // Local state update
    setSelectedAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: updatedOptions,
    }));

    // Progressive server persist
    saveAnswerMutation.mutate({
      questionId: currentQuestion.id,
      selectedOptionIds: updatedOptions,
    });
  };

  const formatTimer = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remaining = secs % 60;
    return `${mins}:${remaining < 10 ? '0' : ''}${remaining}`;
  };

  if (isLoading) {
    return (
      <div className="container mx-auto max-w-4xl space-y-6 p-6">
        <div className="flex justify-between items-center">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-8 w-24" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !attempt || !currentQuestion) {
    return (
      <div className="container mx-auto max-w-4xl p-6">
        <Card className="border-destructive/40 bg-destructive/5 text-center p-8">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive mb-3" />
          <h2 className="text-xl font-bold text-destructive">Failed to load quiz attempt</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {error instanceof Error ? error.message : 'Attempt not found or unauthorized.'}
          </p>
          <Link href={`/t/${tenantSlug}/quizzes/${quizId}`} className="mt-4 inline-block">
            <Button variant="outline">Back to Quiz Overview</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const currentSelected = selectedAnswers[currentQuestion.id] || [];

  return (
    <div className="container mx-auto max-w-4xl space-y-5 p-4 sm:p-6 pb-24 sm:pb-6">
      {/* Top Header Bar */}
      <div className="sticky top-16 z-30 -mx-4 px-4 py-3 bg-background/95 backdrop-blur border-b flex flex-col sm:static sm:mx-0 sm:px-0 sm:py-0 sm:pb-4 sm:bg-transparent sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <span className="text-xs uppercase font-semibold text-muted-foreground">
            Attempt #{attempt.attemptNumber}
          </span>
          <h1 className="text-lg sm:text-xl font-bold text-foreground truncate">
            {attempt.quizTitle}
          </h1>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3">
          {timeLeftSeconds !== null && (
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full font-mono tabular-nums text-sm font-semibold border ${
                timeLeftSeconds < 120
                  ? 'border-destructive bg-destructive/10 text-destructive animate-pulse'
                  : 'border-border bg-card text-foreground'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatTimer(timeLeftSeconds)}</span>
            </div>
          )}

          <Button
            size="sm"
            onClick={() => setIsSubmitModalOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 font-medium min-h-[40px]"
          >
            <Send className="h-4 w-4" />
            Submit Quiz
          </Button>
        </div>
      </div>

      {/* Progress & Navigator */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Question <strong className="text-foreground">{currentIndex + 1}</strong> of{' '}
            <strong className="text-foreground">{totalQuestions}</strong>
          </span>
          <span>
            Answered:{' '}
            <strong className="text-foreground">
              {answeredCount} / {totalQuestions}
            </strong>{' '}
            ({progressPercentage}%)
          </span>
        </div>
        <Progress value={progressPercentage} className="h-2" />

        {/* Question Jump Palette */}
        <div className="flex flex-wrap gap-2 pt-1">
          {questions.map((q, idx) => {
            const isAnswered = (selectedAnswers[q.id]?.length ?? 0) > 0;
            const isFlagged = Boolean(flaggedIds[q.id]);
            const isCurrent = idx === currentIndex;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurrentIndex(idx)}
                className={`relative h-10 w-10 sm:h-9 sm:w-9 rounded-lg text-xs font-semibold transition-all ${
                  isCurrent
                    ? 'ring-2 ring-primary ring-offset-2 bg-primary text-primary-foreground'
                    : isAnswered
                      ? 'bg-accent font-bold text-accent-foreground border border-primary/40'
                      : 'bg-card text-muted-foreground border border-border hover:border-foreground/30'
                }`}
              >
                {idx + 1}
                {isFlagged && (
                  <span
                    aria-label="Flagged for review"
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-2 ring-background"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Question Card */}
      <Card className="shadow-sm">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {currentQuestion.questionType === 'SINGLE_CHOICE'
                  ? 'Single Choice'
                  : 'Multiple Choice'}
              </Badge>
              <Badge variant="secondary" className="text-xs">
                {currentQuestion.points} {currentQuestion.points === 1 ? 'Point' : 'Points'}
              </Badge>
            </div>
            <div className="flex items-center gap-3">
              <Button
                type="button"
                size="sm"
                variant={flaggedIds[currentQuestion.id] ? 'secondary' : 'ghost'}
                onClick={toggleFlagCurrent}
                className={`h-7 px-2.5 text-xs gap-1.5 ${
                  flaggedIds[currentQuestion.id]
                    ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15'
                    : 'text-muted-foreground'
                }`}
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{flaggedIds[currentQuestion.id] ? 'Flagged' : 'Flag'}</span>
              </Button>
              {saveAnswerMutation.isPending ? (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving...
                </span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Check className="h-3 w-3 text-emerald-600" />
                  Saved
                </span>
              )}
            </div>
          </div>
          <CardTitle className="text-lg font-semibold leading-relaxed">
            {currentQuestion.questionText}
          </CardTitle>
        </CardHeader>

        <CardContent className="space-y-3">
          {currentQuestion.options.map((opt, optIdx) => {
            const isSelected = currentSelected.includes(opt.id);
            const letter = String.fromCharCode(65 + optIdx);
            return (
              <button
                type="button"
                key={opt.id}
                onClick={() => handleSelectOption(opt.id)}
                className={`w-full min-h-[52px] text-left flex items-center gap-3.5 rounded-xl border p-4 cursor-pointer transition-all ${
                  isSelected
                    ? 'border-primary bg-accent/60 text-foreground shadow-xs'
                    : 'border-border bg-card hover:bg-secondary/50 text-foreground'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold border transition-colors ${
                    isSelected
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-secondary/70 text-muted-foreground'
                  }`}
                >
                  {letter}
                </span>
                <span className="flex-1 text-sm font-medium leading-relaxed">
                  {opt.optionText}
                </span>
                {isSelected && <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />}
              </button>
            );
          })}
        </CardContent>

        <CardFooter className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] flex justify-between items-center gap-3 sm:static sm:bg-transparent sm:px-6 sm:py-4 sm:pt-4">
          <Button
            variant="outline"
            size="sm"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((prev) => prev - 1)}
            className="flex items-center gap-1.5 min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial"
          >
            <ArrowLeft className="h-4 w-4" />
            Previous
          </Button>

          {currentIndex < totalQuestions - 1 ? (
            <Button
              size="sm"
              onClick={() => setCurrentIndex((prev) => prev + 1)}
              className="flex items-center gap-1.5 min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial"
            >
              Next
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              size="sm"
              onClick={() => setIsSubmitModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 min-h-[44px] sm:min-h-0 flex-1 sm:flex-initial"
            >
              Finish & Review
              <Send className="h-4 w-4" />
            </Button>
          )}
        </CardFooter>
      </Card>

      {/* Submit Confirmation Dialog */}
      <Dialog open={isSubmitModalOpen} onOpenChange={setIsSubmitModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Submit Quiz Attempt</DialogTitle>
            <DialogDescription>
              Are you sure you are ready to submit your assessment? Once submitted, your answers
              will be graded immediately and cannot be modified.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg bg-muted/50 p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Answered Questions:</span>
              <strong>
                {answeredCount} of {totalQuestions}
              </strong>
            </div>
            {totalQuestions - answeredCount > 0 && (
              <div className="flex justify-between text-destructive">
                <span>Unanswered Questions:</span>
                <strong>{totalQuestions - answeredCount}</strong>
              </div>
            )}
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => setIsSubmitModalOpen(false)}>
              Keep Answering
            </Button>
            <Button
              type="button"
              onClick={handleSubmitAttempt}
              disabled={submitAttemptMutation.isPending}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {submitAttemptMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirm Submission
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
