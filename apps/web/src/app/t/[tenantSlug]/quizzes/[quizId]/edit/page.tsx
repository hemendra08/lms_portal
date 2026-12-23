'use client';

import { BulkImportQuestionsDialog } from '@/components/quizzes/bulk-import-questions-dialog';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  useArchiveQuiz,
  useCreateQuizQuestion,
  useDeleteQuizQuestion,
  usePublishQuiz,
  useQuizDetail,
  useReorderQuizQuestions,
  useUpdateQuiz,
  useUpdateQuizQuestion,
} from '@/lib/quiz-query';
import type { QuestionType, QuizQuestionResponse } from '@learnsphere/shared';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  CheckCircle2,
  Clock,
  Edit2,
  FileQuestion,
  Loader2,
  Plus,
  Send,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

interface OptionDraft {
  id?: string;
  optionText: string;
  isCorrect: boolean;
  explanation?: string;
}

export default function QuizEditorPage() {
  const params = useParams();
  const tenantSlug = params.tenantSlug as string;
  const quizId = params.quizId as string;

  const { data: quiz, isLoading, isError, error, refetch } = useQuizDetail(tenantSlug, quizId);

  const publishMutation = usePublishQuiz(tenantSlug, quizId);
  const archiveMutation = useArchiveQuiz(tenantSlug, quizId);
  const updateQuizMutation = useUpdateQuiz(tenantSlug, quizId);
  const createQuestionMutation = useCreateQuizQuestion(tenantSlug, quizId);
  const updateQuestionMutation = useUpdateQuizQuestion(tenantSlug, quizId);
  const deleteQuestionMutation = useDeleteQuizQuestion(tenantSlug, quizId);
  const reorderQuestionsMutation = useReorderQuizQuestions(tenantSlug, quizId);

  // Question Modal state
  const [isQuestionModalOpen, setIsQuestionModalOpen] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [questionText, setQuestionText] = useState('');
  const [questionType, setQuestionType] = useState<QuestionType>('SINGLE_CHOICE');
  const [points, setPoints] = useState(1);
  const [questionExplanation, setQuestionExplanation] = useState('');
  const [options, setOptions] = useState<OptionDraft[]>([
    { optionText: '', isCorrect: true, explanation: '' },
    { optionText: '', isCorrect: false, explanation: '' },
  ]);
  const [questionFormError, setQuestionFormError] = useState<string | null>(null);

  // Settings Modal state
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsTitle, setSettingsTitle] = useState('');
  const [settingsDescription, setSettingsDescription] = useState('');
  const [settingsInstructions, setSettingsInstructions] = useState('');
  const [settingsTimeLimit, setSettingsTimeLimit] = useState<number | undefined>();
  const [settingsPassingScore, setSettingsPassingScore] = useState(70);
  const [settingsMaxAttempts, setSettingsMaxAttempts] = useState<number | undefined>();
  const [publishBannerError, setPublishBannerError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    { type: 'archive' } | { type: 'question'; id: string } | null
  >(null);
  const { toast } = useToast();

  // Open modal to add a new question
  const handleOpenAddQuestion = () => {
    setEditingQuestionId(null);
    setQuestionText('');
    setQuestionType('SINGLE_CHOICE');
    setPoints(1);
    setQuestionExplanation('');
    setOptions([
      { optionText: '', isCorrect: true, explanation: '' },
      { optionText: '', isCorrect: false, explanation: '' },
    ]);
    setQuestionFormError(null);
    setIsQuestionModalOpen(true);
  };

  // Open modal to edit existing question
  const handleOpenEditQuestion = (q: QuizQuestionResponse) => {
    setEditingQuestionId(q.id);
    setQuestionText(q.questionText);
    setQuestionType(q.questionType);
    setPoints(q.points);
    setQuestionExplanation(q.explanation || '');
    setOptions(
      q.options.map((o) => ({
        id: o.id,
        optionText: o.optionText,
        isCorrect: o.isCorrect ?? false,
        explanation: o.explanation || '',
      })),
    );
    setQuestionFormError(null);
    setIsQuestionModalOpen(true);
  };

  // Save question handler
  const handleSaveQuestion = async () => {
    setQuestionFormError(null);

    if (!questionText.trim()) {
      setQuestionFormError('Question text is required.');
      return;
    }

    if (options.length < 2) {
      setQuestionFormError('Each question must have at least 2 options.');
      return;
    }

    for (let i = 0; i < options.length; i++) {
      if (!options[i]?.optionText.trim()) {
        setQuestionFormError(`Option ${i + 1} text cannot be empty.`);
        return;
      }
    }

    const correctCount = options.filter((o) => o.isCorrect).length;
    if (correctCount === 0) {
      setQuestionFormError('At least one option must be marked as correct.');
      return;
    }

    if (questionType === 'SINGLE_CHOICE' && correctCount > 1) {
      setQuestionFormError('Single-choice questions cannot have multiple correct answers.');
      return;
    }

    try {
      const payload = {
        questionText: questionText.trim(),
        questionType,
        points: Number(points) || 1,
        sortOrder: quiz?.questions.length ?? 0,
        explanation: questionExplanation.trim() || undefined,
        options: options.map((opt, idx) => ({
          id: opt.id,
          optionText: opt.optionText.trim(),
          isCorrect: opt.isCorrect,
          explanation: opt.explanation?.trim() || undefined,
          sortOrder: idx,
        })),
      };

      if (editingQuestionId) {
        await updateQuestionMutation.mutateAsync({
          questionId: editingQuestionId,
          input: payload,
        });
      } else {
        await createQuestionMutation.mutateAsync(payload);
      }

      setIsQuestionModalOpen(false);
    } catch (err) {
      setQuestionFormError(err instanceof Error ? err.message : 'Failed to save question.');
    }
  };

  // Handle option correctness toggle
  const handleToggleOptionCorrect = (index: number) => {
    if (questionType === 'SINGLE_CHOICE') {
      setOptions(
        options.map((opt, i) => ({
          ...opt,
          isCorrect: i === index,
        })),
      );
    } else {
      setOptions(
        options.map((opt, i) => (i === index ? { ...opt, isCorrect: !opt.isCorrect } : opt)),
      );
    }
  };

  const handleAddOption = () => {
    setOptions([...options, { optionText: '', isCorrect: false, explanation: '' }]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  };

  // Handle Question reorder up/down
  const handleMoveQuestion = async (currentIndex: number, direction: 'UP' | 'DOWN') => {
    if (!quiz?.questions) return;
    const targetIndex = direction === 'UP' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= quiz.questions.length) return;

    const reordered = [...quiz.questions];
    const [moved] = reordered.splice(currentIndex, 1);
    if (!moved) return;
    reordered.splice(targetIndex, 0, moved);

    try {
      await reorderQuestionsMutation.mutateAsync({
        questionIds: reordered.map((q) => q.id),
      });
    } catch (err) {
      toast({
        title: 'Failed to reorder questions',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  // Publish Quiz action
  const handlePublish = async () => {
    setPublishBannerError(null);
    try {
      await publishMutation.mutateAsync();
    } catch (err) {
      setPublishBannerError(err instanceof Error ? err.message : 'Failed to publish quiz.');
    }
  };

  // Archive Quiz action
  const handleArchive = () => {
    setConfirmAction({ type: 'archive' });
  };

  const handleConfirmAction = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'archive') {
        await archiveMutation.mutateAsync();
        toast({ title: 'Quiz archived' });
      } else {
        await deleteQuestionMutation.mutateAsync(confirmAction.id);
        toast({ title: 'Question deleted' });
      }
      setConfirmAction(null);
    } catch (err) {
      toast({
        title: 'Action failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  // Open Settings modal
  const handleOpenSettings = () => {
    if (!quiz) return;
    setSettingsTitle(quiz.title);
    setSettingsDescription(quiz.description || '');
    setSettingsInstructions(quiz.instructions || '');
    setSettingsTimeLimit(quiz.timeLimitMinutes ?? undefined);
    setSettingsPassingScore(quiz.passingScorePercentage);
    setSettingsMaxAttempts(quiz.maxAttempts ?? undefined);
    setIsSettingsModalOpen(true);
  };

  const handleSaveSettings = async () => {
    try {
      await updateQuizMutation.mutateAsync({
        title: settingsTitle,
        description: settingsDescription.trim() || null,
        instructions: settingsInstructions.trim() || null,
        timeLimitMinutes: settingsTimeLimit ? Number(settingsTimeLimit) : null,
        passingScorePercentage: Number(settingsPassingScore),
        maxAttempts: settingsMaxAttempts ? Number(settingsMaxAttempts) : null,
      });
      setIsSettingsModalOpen(false);
      toast({ title: 'Quiz settings saved' });
    } catch (err) {
      toast({
        title: 'Failed to update settings',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  if (isLoading) {
    return (
      <div className="container mx-auto space-y-6 p-6 max-w-5xl">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-28 w-full" />
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (isError || !quiz) {
    return (
      <div className="container mx-auto p-6 max-w-5xl">
        <Card className="border-destructive/40 bg-destructive/5 text-center p-8">
          <AlertCircle className="mx-auto h-8 w-8 text-destructive mb-3" />
          <h2 className="text-xl font-bold text-destructive">Failed to load quiz</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {error instanceof Error ? error.message : 'Quiz not found or unauthorized.'}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href={`/t/${tenantSlug}/quizzes`}>
              <Button variant="outline">Back to Quizzes</Button>
            </Link>
            <Button onClick={() => refetch()}>Retry</Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 p-6 max-w-5xl">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link href={`/t/${tenantSlug}/quizzes`}>
          <Button variant="ghost" size="sm" className="flex items-center gap-2">
            <ArrowLeft className="h-4 w-4" />
            Back to Quizzes
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenSettings}
            className="flex items-center gap-2"
          >
            <Settings className="h-4 w-4" />
            Settings
          </Button>
          {quiz.status === 'PUBLISHED' && (
            <Button
              variant="outline"
              size="sm"
              onClick={handleArchive}
              disabled={archiveMutation.isPending}
              className="flex items-center gap-2"
            >
              <Archive className="h-4 w-4" />
              Archive
            </Button>
          )}
          {quiz.status !== 'PUBLISHED' && (
            <Button
              size="sm"
              onClick={handlePublish}
              disabled={publishMutation.isPending}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {publishMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Publish Quiz
            </Button>
          )}
        </div>
      </div>

      {/* Publish Error Notification */}
      {publishBannerError && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertCircle className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Cannot publish quiz</p>
              <p>{publishBannerError}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setPublishBannerError(null)}
            className="text-destructive"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}

      {/* Quiz Overview Header Card */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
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
              {quiz.courseTitle && (
                <Badge variant="outline" className="text-muted-foreground">
                  Course: {quiz.courseTitle}
                </Badge>
              )}
            </div>
            <span className="text-xs text-muted-foreground">
              Last updated: {new Date(quiz.updatedAt).toLocaleDateString()}
            </span>
          </div>
          <CardTitle className="text-2xl font-bold">{quiz.title}</CardTitle>
          {quiz.description && (
            <CardDescription className="text-base">{quiz.description}</CardDescription>
          )}
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-lg bg-muted/40 p-4 text-center">
            <div>
              <p className="text-xs text-muted-foreground">Questions</p>
              <p className="text-lg font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
                <FileQuestion className="h-4 w-4 text-primary" />
                {quiz.totalQuestions}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total Points</p>
              <p className="text-lg font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
                <Award className="h-4 w-4 text-amber-500" />
                {quiz.totalPoints}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Time Limit</p>
              <p className="text-lg font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
                <Clock className="h-4 w-4 text-blue-500" />
                {quiz.timeLimitMinutes ? `${quiz.timeLimitMinutes}m` : 'Untimed'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Passing Score</p>
              <p className="text-lg font-bold text-foreground flex items-center justify-center gap-1 mt-0.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                {quiz.passingScorePercentage}%
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Question Bank Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Question Bank</h2>
          <p className="text-xs text-muted-foreground">
            Arrange and configure multiple-choice and single-choice evaluation questions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <BulkImportQuestionsDialog tenantSlug={tenantSlug} quizId={quizId} />
          <Button onClick={handleOpenAddQuestion} className="flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Add Question
          </Button>
        </div>
      </div>

      {/* Question List */}
      {quiz.questions.length === 0 ? (
        <Card className="border-dashed p-10 text-center">
          <FileQuestion className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
          <h3 className="text-base font-semibold">No questions added yet</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            Quizzes require at least one question before they can be published and assigned to
            learners.
          </p>
          <Button onClick={handleOpenAddQuestion} className="mt-4 flex items-center gap-2 mx-auto">
            <Plus className="h-4 w-4" />
            Add First Question
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {quiz.questions.map((q, idx) => (
            <Card key={q.id} className="relative group hover:border-primary/50 transition-colors">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">
                          {q.questionType === 'SINGLE_CHOICE' ? 'Single Choice' : 'Multiple Choice'}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px]">
                          {q.points} {q.points === 1 ? 'pt' : 'pts'}
                        </Badge>
                      </div>
                      <h4 className="font-semibold text-base mt-1.5">{q.questionText}</h4>
                    </div>
                  </div>

                  {/* Actions & Reordering */}
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={idx === 0 || reorderQuestionsMutation.isPending}
                      onClick={() => handleMoveQuestion(idx, 'UP')}
                      title="Move Question Up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      disabled={
                        idx === quiz.questions.length - 1 || reorderQuestionsMutation.isPending
                      }
                      onClick={() => handleMoveQuestion(idx, 'DOWN')}
                      title="Move Question Down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={() => handleOpenEditQuestion(q)}
                      title="Edit Question"
                    >
                      <Edit2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:bg-destructive/10"
                      onClick={() => setConfirmAction({ type: 'question', id: q.id })}
                      title="Delete Question"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-0">
                <div className="space-y-2 mt-2">
                  {q.options.map((opt) => (
                    <div
                      key={opt.id}
                      className={`flex items-center justify-between rounded-md border px-3 py-2 text-sm ${
                        opt.isCorrect
                          ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-950 dark:text-emerald-200 font-medium'
                          : 'border-border bg-card'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            opt.isCorrect ? 'bg-emerald-500' : 'bg-muted-foreground/40'
                          }`}
                        />
                        <span>{opt.optionText}</span>
                      </div>
                      {opt.isCorrect && (
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Correct Answer
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                {q.explanation && (
                  <div className="mt-3 rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">Feedback Note: </span>
                    {q.explanation}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Question Add/Edit Dialog */}
      <Dialog open={isQuestionModalOpen} onOpenChange={setIsQuestionModalOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingQuestionId ? 'Edit Question' : 'Add Question'}</DialogTitle>
            <DialogDescription>
              Configure question text, choice options, and designate correct answers.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {questionFormError && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {questionFormError}
              </div>
            )}

            {/* Question Text */}
            <div className="space-y-2">
              <Label htmlFor="questionText">Question Prompt *</Label>
              <textarea
                id="questionText"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="e.g. What is the primary purpose of an AWS Security Group?"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
              />
            </div>

            {/* Type & Points Grid */}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Question Type</Label>
                <Select
                  value={questionType}
                  onValueChange={(val) => {
                    const nextType = val as QuestionType;
                    setQuestionType(nextType);
                    // If switching to single choice and multiple options are correct, keep only first
                    if (nextType === 'SINGLE_CHOICE') {
                      let foundFirst = false;
                      setOptions(
                        options.map((opt) => {
                          if (opt.isCorrect && !foundFirst) {
                            foundFirst = true;
                            return opt;
                          }
                          return { ...opt, isCorrect: false };
                        }),
                      );
                    }
                  }}
                >
                  <SelectTrigger className="bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SINGLE_CHOICE">Single Choice (Radio)</SelectItem>
                    <SelectItem value="MULTIPLE_CHOICE">Multiple Choice (Checkboxes)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="points">Points Awarded</Label>
                <Input
                  id="points"
                  type="number"
                  min={1}
                  value={points}
                  onChange={(e) => setPoints(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Answer Options */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Answer Choices *</Label>
                <span className="text-xs text-muted-foreground">
                  {questionType === 'SINGLE_CHOICE'
                    ? 'Select the 1 correct answer'
                    : 'Check all valid correct options'}
                </span>
              </div>

              <div className="space-y-2.5">
                {options.map((opt, i) => (
                  <div
                    key={opt.id || `opt-slot-${i}`}
                    className={`flex items-center gap-3 rounded-md border p-2.5 transition-colors ${
                      opt.isCorrect ? 'border-emerald-500 bg-emerald-500/5' : 'border-input bg-card'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleOptionCorrect(i)}
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded transition-colors ${
                        opt.isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'border border-input hover:border-emerald-500 text-transparent'
                      }`}
                      title={opt.isCorrect ? 'Marked Correct' : 'Click to mark correct'}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                    </button>

                    <Input
                      placeholder={`Option ${i + 1} text...`}
                      value={opt.optionText}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOptions(
                          options.map((o, idx) => (idx === i ? { ...o, optionText: val } : o)),
                        );
                      }}
                      className="flex-1 bg-transparent border-0 focus-visible:ring-1"
                    />

                    {options.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleRemoveOption(i)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleAddOption}
                className="w-full flex items-center gap-2 border-dashed"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Choice Option
              </Button>
            </div>

            {/* Explanation Note */}
            <div className="space-y-2 pt-2">
              <Label htmlFor="explanation">Explanation / Student Feedback (Optional)</Label>
              <Input
                id="explanation"
                placeholder="Displays why the answer is correct when submitted..."
                value={questionExplanation}
                onChange={(e) => setQuestionExplanation(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-4">
            <Button type="button" variant="outline" onClick={() => setIsQuestionModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveQuestion}
              disabled={createQuestionMutation.isPending || updateQuestionMutation.isPending}
            >
              {(createQuestionMutation.isPending || updateQuestionMutation.isPending) && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {editingQuestionId ? 'Update Question' : 'Save Question'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quiz Settings Dialog */}
      <Dialog open={isSettingsModalOpen} onOpenChange={setIsSettingsModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Quiz Settings</DialogTitle>
            <DialogDescription>
              Update timing, instructions, and passing thresholds for this assessment.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="sTitle">Title</Label>
              <Input
                id="sTitle"
                value={settingsTitle}
                onChange={(e) => setSettingsTitle(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sDescription">Description</Label>
              <Input
                id="sDescription"
                value={settingsDescription}
                onChange={(e) => setSettingsDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sInstructions">Instructions</Label>
              <textarea
                id="sInstructions"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={settingsInstructions}
                onChange={(e) => setSettingsInstructions(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sTime">Time Limit (mins)</Label>
                <Input
                  id="sTime"
                  type="number"
                  placeholder="Untimed"
                  value={settingsTimeLimit ?? ''}
                  onChange={(e) =>
                    setSettingsTimeLimit(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="sPassing">Passing Score (%)</Label>
                <Input
                  id="sPassing"
                  type="number"
                  min={1}
                  max={100}
                  value={settingsPassingScore}
                  onChange={(e) => setSettingsPassingScore(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sAttempts">Max Attempts</Label>
              <Input
                id="sAttempts"
                type="number"
                placeholder="Unlimited"
                value={settingsMaxAttempts ?? ''}
                onChange={(e) =>
                  setSettingsMaxAttempts(e.target.value ? Number(e.target.value) : undefined)
                }
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button variant="outline" onClick={() => setIsSettingsModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveSettings} disabled={updateQuizMutation.isPending}>
              {updateQuizMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Settings
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => {
          if (!open) setConfirmAction(null);
        }}
        title={confirmAction?.type === 'archive' ? 'Archive this quiz?' : 'Delete this question?'}
        description={
          confirmAction?.type === 'archive'
            ? 'Archived quizzes are hidden from new student attempts.'
            : 'This question and its options will be permanently deleted.'
        }
        confirmLabel={confirmAction?.type === 'archive' ? 'Archive Quiz' : 'Delete Question'}
        isPending={archiveMutation.isPending || deleteQuestionMutation.isPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
