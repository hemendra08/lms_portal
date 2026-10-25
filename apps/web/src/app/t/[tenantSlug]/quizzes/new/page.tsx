'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTenantCourses } from '@/lib/catalog-query';
import { useCreateQuiz } from '@/lib/quiz-query';
import { CreateQuizInputSchema } from '@learnsphere/shared';
import { ArrowLeft, FileQuestion, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export default function NewQuizPage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = params.tenantSlug as string;

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [isSlugEdited, setIsSlugEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState(
    'Please answer all questions before submitting. Review each question carefully.',
  );
  const [courseId, setCourseId] = useState<string | undefined>(undefined);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number | undefined>(30);
  const [passingScorePercentage, setPassingScorePercentage] = useState<number>(70);
  const [maxAttempts, setMaxAttempts] = useState<number | undefined>(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [showCorrectAnswersOnSubmission, setShowCorrectAnswersOnSubmission] = useState(true);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const { data: courses } = useTenantCourses(tenantSlug);
  const createQuizMutation = useCreateQuiz(tenantSlug);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    if (!isSlugEdited) {
      setSlug(slugify(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setFieldErrors({});

    const rawPayload = {
      title: title.trim(),
      slug: slug.trim(),
      description: description.trim() || undefined,
      instructions: instructions.trim() || undefined,
      courseId: courseId || undefined,
      timeLimitMinutes: timeLimitMinutes ? Number(timeLimitMinutes) : undefined,
      passingScorePercentage: Number(passingScorePercentage) || 70,
      maxAttempts: maxAttempts ? Number(maxAttempts) : undefined,
      shuffleQuestions,
      showCorrectAnswersOnSubmission,
    };

    const parseResult = CreateQuizInputSchema.safeParse(rawPayload);
    if (!parseResult.success) {
      const errors: Record<string, string> = {};
      parseResult.error.errors.forEach((err) => {
        const field = err.path[0]?.toString() || 'form';
        errors[field] = err.message;
      });
      setFieldErrors(errors);
      return;
    }

    try {
      const created = await createQuizMutation.mutateAsync(parseResult.data);
      router.push(`/t/${tenantSlug}/quizzes/${created.id}/edit`);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to create quiz.');
    }
  };

  return (
    <div className="container mx-auto max-w-3xl space-y-6 p-6">
      <div className="flex items-center gap-4">
        <Link href={`/t/${tenantSlug}/quizzes`}>
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileQuestion className="h-6 w-6 text-primary" />
            Create New Quiz
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure metadata, time limits, and scoring parameters for your quiz.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Quiz Details</CardTitle>
            <CardDescription>
              Basic information visible to students and instructors in your organization.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            {apiError && (
              <div className="rounded-md bg-destructive/15 p-3 text-sm text-destructive">
                {apiError}
              </div>
            )}

            {/* Title */}
            <div className="space-y-2">
              <Label htmlFor="title">Quiz Title *</Label>
              <Input
                id="title"
                placeholder="e.g. Midterm Assessment: Cloud Fundamentals"
                value={title}
                onChange={handleTitleChange}
              />
              {fieldErrors.title && (
                <p className="text-xs text-destructive">{fieldErrors.title}</p>
              )}
            </div>

            {/* Slug */}
            <div className="space-y-2">
              <Label htmlFor="slug">URL Slug *</Label>
              <Input
                id="slug"
                placeholder="midterm-assessment-cloud-fundamentals"
                value={slug}
                onChange={(e) => {
                  setIsSlugEdited(true);
                  setSlug(slugify(e.target.value));
                }}
              />
              {fieldErrors.slug && (
                <p className="text-xs text-destructive">{fieldErrors.slug}</p>
              )}
            </div>

            {/* Associated Course */}
            <div className="space-y-2">
              <Label htmlFor="courseId">Assign to Course (Optional)</Label>
              <Select
                value={courseId ?? 'none'}
                onValueChange={(val) => setCourseId(val === 'none' ? undefined : val)}
              >
                <SelectTrigger id="courseId" className="bg-card">
                  <SelectValue placeholder="Select course (or Standalone)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Standalone Quiz (No Course)</SelectItem>
                  {courses?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description">Short Description</Label>
              <Input
                id="description"
                placeholder="Brief summary of quiz coverage and goals..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {/* Instructions */}
            <div className="space-y-2">
              <Label htmlFor="instructions">Learner Instructions</Label>
              <textarea
                id="instructions"
                rows={3}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Specify rules, allowed materials, and timing instructions..."
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>

            {/* Grid: Time Limit & Passing Score */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="timeLimitMinutes">Time Limit (Minutes)</Label>
                <Input
                  id="timeLimitMinutes"
                  type="number"
                  min={1}
                  placeholder="Leave empty for untimed"
                  value={timeLimitMinutes ?? ''}
                  onChange={(e) =>
                    setTimeLimitMinutes(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
                {fieldErrors.timeLimitMinutes && (
                  <p className="text-xs text-destructive">{fieldErrors.timeLimitMinutes}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="passingScorePercentage">Passing Score (%) *</Label>
                <Input
                  id="passingScorePercentage"
                  type="number"
                  min={1}
                  max={100}
                  value={passingScorePercentage}
                  onChange={(e) => setPassingScorePercentage(Number(e.target.value))}
                />
                {fieldErrors.passingScorePercentage && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.passingScorePercentage}
                  </p>
                )}
              </div>
            </div>

            {/* Grid: Max Attempts & Shuffle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="maxAttempts">Max Attempts Allowed</Label>
                <Input
                  id="maxAttempts"
                  type="number"
                  min={1}
                  placeholder="Leave empty for unlimited"
                  value={maxAttempts ?? ''}
                  onChange={(e) =>
                    setMaxAttempts(e.target.value ? Number(e.target.value) : undefined)
                  }
                />
              </div>

              <div className="flex flex-col justify-end gap-2 pb-2">
                <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                  <input
                    type="checkbox"
                    className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                  />
                  <span>Shuffle question order for students</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-sm font-medium">
                  <input
                    type="checkbox"
                    className="rounded border-input text-primary focus:ring-primary h-4 w-4"
                    checked={showCorrectAnswersOnSubmission}
                    onChange={(e) => setShowCorrectAnswersOnSubmission(e.target.checked)}
                  />
                  <span>Show answers upon completion</span>
                </label>
              </div>
            </div>

            <div className="pt-4 flex justify-end gap-3">
              <Link href={`/t/${tenantSlug}/quizzes`}>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button type="submit" disabled={createQuizMutation.isPending}>
                {createQuizMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Create & Continue to Questions
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
