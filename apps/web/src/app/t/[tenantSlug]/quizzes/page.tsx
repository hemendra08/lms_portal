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
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { RadioDrawerSelect } from '@/components/ui/radio-drawer-select';
import { useToast } from '@/components/ui/toast';
import { useDeleteQuiz, useQuizzes } from '@/lib/quiz-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import type { QuizStatus } from '@learnsphere/shared';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  FileQuestion,
  HelpCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

export default function QuizzesListPage() {
  const params = useParams();
  const tenantSlug = params.tenantSlug as string;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<QuizStatus | 'ALL'>('ALL');

  const {
    data: quizzes,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuizzes(tenantSlug, {
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    search: search.trim() || undefined,
  });

  const deleteQuizMutation = useDeleteQuiz(tenantSlug);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const { toast } = useToast();
  const { data: userOrgs } = useUserOrganizations();
  const userRole =
    userOrgs?.find((org) => org.organizationSlug === tenantSlug)?.role || 'STUDENT';
  const canManageQuizzes =
    userRole === 'OWNER' || userRole === 'ADMIN' || userRole === 'INSTRUCTOR';

  const handleConfirmDeleteQuiz = async () => {
    if (!deleteTarget) return;
    try {
      await deleteQuizMutation.mutateAsync(deleteTarget.id);
      toast({ title: 'Quiz deleted', description: deleteTarget.title });
      setDeleteTarget(null);
    } catch (err) {
      toast({
        title: 'Failed to delete quiz',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="container mx-auto space-y-8 p-6 max-w-7xl">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileQuestion className="h-8 w-8 text-primary" />
            Quizzes & Assessments
          </h1>
          <p className="text-muted-foreground mt-1">
            Build, configure, and manage graded assessments and learning evaluations.
          </p>
        </div>
        {canManageQuizzes && (
          <Link href={`/t/${tenantSlug}/quizzes/new`}>
            <Button className="w-full sm:w-auto flex items-center gap-2">
              <Plus className="h-4 w-4" />
              Create Quiz
            </Button>
          </Link>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search quizzes by title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 bg-card"
          />
        </div>
        <div className="w-full sm:w-auto">
          <RadioDrawerSelect
            name="quiz-status-filter"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as QuizStatus | 'ALL')}
            options={[
              { value: 'ALL', label: 'All Statuses' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'PUBLISHED', label: 'Published' },
              { value: 'ARCHIVED', label: 'Archived' },
            ]}
          />
        </div>
      </div>

      {/* State 1: Loading */}
      {isLoading && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-6 w-3/4" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
              <CardFooter className="pt-2">
                <Skeleton className="h-9 w-full" />
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* State 2: Error */}
      {isError && (
        <Card className="border-destructive/40 bg-destructive/5 text-center p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive mb-4">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-semibold text-destructive">Failed to load quizzes</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
            {error instanceof Error
              ? error.message
              : 'An error occurred while querying assessments.'}
          </p>
          <Button variant="outline" className="mt-4" onClick={() => refetch()}>
            Try Again
          </Button>
        </Card>
      )}

      {/* State 3: Empty */}
      {!isLoading && !isError && quizzes && quizzes.length === 0 && (
        <Card className="border-dashed p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground mb-4">
            <HelpCircle className="h-6 w-6" />
          </div>
          <h3 className="text-lg font-medium">No quizzes found</h3>
          <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
            {search || statusFilter !== 'ALL'
              ? 'No quizzes match your current search and filter criteria.'
              : 'Get started by creating your first quiz to evaluate learner understanding.'}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            {search || statusFilter !== 'ALL' ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('ALL');
                }}
              >
                Clear Filters
              </Button>
            ) : canManageQuizzes ? (
              <Link href={`/t/${tenantSlug}/quizzes/new`}>
                <Button className="flex items-center gap-2">
                  <Plus className="h-4 w-4" />
                  Create First Quiz
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>
      )}

      {/* State 4: Populated List */}
      {!isLoading && !isError && quizzes && quizzes.length > 0 && (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {quizzes.map((quiz) => (
            <Card
              key={quiz.id}
              className="flex flex-col justify-between hover:shadow-md transition-shadow"
            >
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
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
                  {quiz.timeLimitMinutes ? (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {quiz.timeLimitMinutes}m
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Untimed</span>
                  )}
                </div>
                <CardTitle className="text-xl font-semibold line-clamp-1">{quiz.title}</CardTitle>
                <CardDescription className="line-clamp-2 min-h-[40px]">
                  {quiz.description || 'No description provided.'}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-2 border-t pt-4">
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <FileQuestion className="h-4 w-4 text-primary" />
                    Questions:
                  </span>
                  <span className="font-semibold text-foreground">{quiz.totalQuestions}</span>
                </div>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Award className="h-4 w-4 text-amber-500" />
                    Total Points:
                  </span>
                  <span className="font-semibold text-foreground">{quiz.totalPoints} pts</span>
                </div>
                <div className="flex items-center justify-between text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    Passing Score:
                  </span>
                  <span className="font-semibold text-foreground">
                    {quiz.passingScorePercentage}%
                  </span>
                </div>
              </CardContent>

              <CardFooter className="flex items-center justify-between border-t pt-4 gap-2">
                <Link href={`/t/${tenantSlug}/quizzes/${quiz.id}`} className="flex-1">
                  <Button variant="default" className="w-full">
                    Take Quiz
                  </Button>
                </Link>
                {canManageQuizzes && (
                  <>
                    <Link href={`/t/${tenantSlug}/quizzes/${quiz.id}/edit`}>
                      <Button variant="outline">Edit</Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => setDeleteTarget({ id: quiz.id, title: quiz.title })}
                      disabled={deleteQuizMutation.isPending}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete quiz?"
        description={`Are you sure you want to delete "${deleteTarget?.title || 'this quiz'}"? This action cannot be undone.`}
        confirmLabel="Delete Quiz"
        isPending={deleteQuizMutation.isPending}
        onConfirm={handleConfirmDeleteQuiz}
      />
    </div>
  );
}
