'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import type { ApiError } from '@/lib/api-client';
import { useLessonDetails } from '@/lib/curriculum-query';
import {
  useCoursePlayer,
  useRecordLessonAccess,
  useToggleLessonProgress,
} from '@/lib/progress-query';
import { sanitizeHref } from '@learnsphere/shared';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Download,
  ExternalLink,
  File,
  FileText,
  Layers,
  Lock,
  Paperclip,
  PartyPopper,
  RotateCcw,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

/**
 * Render Markdown content for students
 */
function StudentMarkdownViewer({ content }: { content: string }) {
  if (!content.trim()) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No written text provided for this lesson.
      </div>
    );
  }

  const lines = content.split('\n');

  return (
    <div className="space-y-4 prose prose-slate dark:prose-invert max-w-none text-foreground leading-relaxed text-sm">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        const lineKey = `line-${index}-${line.slice(0, 16)}`;

        if (trimmed.startsWith('# ')) {
          return (
            <h1 key={lineKey} className="text-2xl font-bold border-b pb-2 pt-3">
              {trimmed.substring(2)}
            </h1>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2 key={lineKey} className="text-xl font-semibold border-b pb-1 pt-2">
              {trimmed.substring(3)}
            </h2>
          );
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={lineKey} className="text-lg font-medium pt-1">
              {trimmed.substring(4)}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <li key={lineKey} className="ml-5 list-disc leading-6">
              {trimmed.substring(2)}
            </li>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={lineKey}
              className="border-l-4 border-primary/50 pl-3 italic text-muted-foreground my-3"
            >
              {trimmed.substring(2)}
            </blockquote>
          );
        }
        if (trimmed.startsWith('```')) {
          return (
            <div key={lineKey} className="bg-muted/80 font-mono text-xs p-3 rounded-lg border my-2">
              <code>{trimmed}</code>
            </div>
          );
        }
        if (!trimmed) {
          return <div key={lineKey} className="h-2" />;
        }

        return (
          <p key={lineKey} className="leading-6">
            {line}
          </p>
        );
      })}
    </div>
  );
}

/**
 * Responsive Video Player Embed
 */
function StudentVideoViewer({ url }: { url: string }) {
  const safeUrl = sanitizeHref(url);
  if (!safeUrl || safeUrl.startsWith('/')) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No valid video stream available for this lesson.
      </div>
    );
  }

  let embedUrl = safeUrl;
  if (safeUrl.includes('youtube.com/watch?v=')) {
    const videoId = safeUrl.split('v=')[1]?.split('&')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  } else if (safeUrl.includes('youtu.be/')) {
    const videoId = safeUrl.split('youtu.be/')[1]?.split('?')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  } else if (safeUrl.includes('vimeo.com/')) {
    const videoId = safeUrl.split('vimeo.com/')[1]?.split('?')[0];
    embedUrl = `https://player.vimeo.com/video/${videoId}`;
  }

  return (
    <div className="relative aspect-video rounded-xl overflow-hidden border bg-black shadow-md">
      <iframe
        src={embedUrl}
        title="Video Lesson Stream"
        className="absolute top-0 left-0 w-full h-full border-0"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
    </div>
  );
}

/**
 * Embedded PDF Document Viewer
 */
function StudentDocumentViewer({ url }: { url: string }) {
  const safeUrl = sanitizeHref(url);
  if (!safeUrl) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No valid document attachment found for this lesson.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden border bg-muted shadow-sm">
        <iframe src={safeUrl} title="Document Reader" className="w-full h-full border-0" />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="truncate">Source Reference: {safeUrl}</span>
        <Button variant="outline" size="sm" asChild className="gap-1 h-7 text-xs">
          <a href={safeUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-3 w-3" />
            <span>Open in New Tab</span>
          </a>
        </Button>
      </div>
    </div>
  );
}

export default function StudentLearnPage() {
  const params = useParams() as { tenantSlug: string; courseId: string };
  const searchParams = useSearchParams();
  const { tenantSlug, courseId } = params;

  // Single-roundtrip authorized student player query
  const {
    data: playerData,
    isLoading: isPlayerLoading,
    error: playerError,
    refetch: refetchPlayer,
  } = useCoursePlayer(tenantSlug, courseId);

  // Active selected lesson
  const initialLessonId = searchParams.get('lesson');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(initialLessonId);
  const { toast } = useToast();
  const [isMobileSyllabusOpen, setIsMobileSyllabusOpen] = useState(false);

  // Toggle progress mutation
  const toggleProgressMutation = useToggleLessonProgress(tenantSlug, courseId);

  // Record lesson access mutation
  const recordAccessMutation = useRecordLessonAccess(tenantSlug, courseId);

  // Flatten all available lessons for previous/next navigation and sidebar lookup
  const allLessons = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      moduleId: string;
      moduleTitle: string;
      contentType: string;
      isCompleted: boolean;
    }> = [];

    if (playerData?.modules) {
      for (const mod of playerData.modules) {
        for (const les of mod.lessons) {
          list.push({
            id: les.id,
            title: les.title,
            moduleId: mod.id,
            moduleTitle: mod.title,
            contentType: les.contentType,
            isCompleted: les.isCompleted,
          });
        }
      }
    }
    return list;
  }, [playerData?.modules]);

  // Select initial lesson or recover if ?lesson= points to an unavailable/draft lesson
  useEffect(() => {
    if (allLessons.length === 0) return;
    const isValidSelection = activeLessonId && allLessons.some((l) => l.id === activeLessonId);
    if (!isValidSelection) {
      const firstIncomplete = allLessons.find((l) => !l.isCompleted);
      const targetId = firstIncomplete?.id || allLessons[0]?.id;
      if (targetId) {
        setActiveLessonId(targetId);
      }
    }
  }, [activeLessonId, allLessons]);

  // Record lesson access only for valid published lessons in loaded syllabus
  const recordAccess = recordAccessMutation.mutate;
  useEffect(() => {
    if (!playerError && activeLessonId && allLessons.some((l) => l.id === activeLessonId)) {
      recordAccess(activeLessonId);
    }
  }, [activeLessonId, allLessons, playerError, recordAccess]);

  // Fetch full details of current active lesson
  const { data: activeLesson, isLoading: isLessonLoading } = useLessonDetails(
    tenantSlug,
    courseId,
    activeLessonId,
  );

  const currentIndex = allLessons.findIndex((l) => l.id === activeLessonId);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;
  const currentLessonMeta = allLessons[currentIndex];
  const isCurrentLessonCompleted = currentLessonMeta?.isCompleted ?? false;

  // Handle Mark Complete & Next
  const handleToggleCurrentLesson = async (markComplete: boolean) => {
    if (!activeLessonId) return;

    try {
      await toggleProgressMutation.mutateAsync({
        lessonId: activeLessonId,
        data: { completed: markComplete },
      });

      // If marked as complete and there is a next lesson, advance to next lesson
      if (markComplete && nextLesson) {
        setActiveLessonId(nextLesson.id);
      }
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Progress update failed',
        description: err instanceof Error ? err.message : 'Unable to update lesson status.',
      });
    }
  };

  // 1. Loading State
  if (isPlayerLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-3/4 max-w-lg" />
        <Skeleton className="h-4 w-full" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-4 h-[550px]" />
          <Skeleton className="lg:col-span-8 h-[550px]" />
        </div>
      </div>
    );
  }

  // 2. Access Restriction / Enrollment Required State (403 Forbidden)
  if (playerError) {
    const apiErr = playerError as ApiError;
    const isForbidden =
      apiErr.status === 403 || apiErr.code === 'ENROLLMENT_REQUIRED' || apiErr.code === 'FORBIDDEN';
    const isNotFound = apiErr.status === 404 || apiErr.code === 'NOT_FOUND';

    if (isForbidden) {
      return (
        <Card className="max-w-md mx-auto text-center py-12 shadow-sm border">
          <CardContent className="space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-xl">Enrollment Required</CardTitle>
              <CardDescription className="mt-2 text-sm leading-relaxed">
                You must be enrolled in this course to access lessons, materials, and track your
                learning progress.
              </CardDescription>
            </div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button asChild className="w-full sm:w-auto">
                <Link href={`/t/${tenantSlug}/courses/${courseId}`}>View Course & Enroll</Link>
              </Button>
              <Button variant="outline" asChild className="w-full sm:w-auto">
                <Link href={`/t/${tenantSlug}/courses`}>Back to Catalog</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      );
    }

    if (isNotFound) {
      return (
        <Card className="max-w-md mx-auto text-center py-12 shadow-sm border">
          <CardContent className="space-y-4">
            <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
            <div>
              <CardTitle className="text-xl">Course Not Found</CardTitle>
              <CardDescription className="mt-2">
                The requested course could not be located in this organization.
              </CardDescription>
            </div>
            <Button asChild className="mt-4">
              <Link href={`/t/${tenantSlug}/courses`}>Back to Catalog</Link>
            </Button>
          </CardContent>
        </Card>
      );
    }

    return (
      <Card className="max-w-md mx-auto text-center py-12 shadow-sm border">
        <CardContent className="space-y-4">
          <AlertCircle className="h-12 w-12 text-destructive mx-auto" />
          <div>
            <CardTitle className="text-xl">Failed to Load Learning Session</CardTitle>
            <CardDescription className="mt-2">
              {apiErr.message || 'An unexpected error occurred while loading this course.'}
            </CardDescription>
          </div>
          <Button onClick={() => refetchPlayer()} className="mt-4">
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!playerData) {
    return null;
  }

  const { course, progress, modules } = playerData;
  const isCourseCompleted = progress.isCompleted || progress.progressPercentage === 100;

  return (
    <div className="space-y-5">
      {/* Top Header & Deterministic Progress Bar */}
      <div className="space-y-3 pb-3 border-b">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Link
                href={`/t/${tenantSlug}/my-learning`}
                className="hover:text-foreground flex items-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>My Learning</span>
              </Link>
              <span>/</span>
              <Link
                href={`/t/${tenantSlug}/courses/${course.id}`}
                className="hover:text-foreground truncate max-w-[240px]"
              >
                {course.title}
              </Link>
            </div>

            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
                {course.title}
              </h1>
              {isCourseCompleted && (
                <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1 text-xs">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Completed</span>
                </Badge>
              )}
            </div>
          </div>

          {/* Quick Lesson Switcher & Mobile Syllabus Trigger */}
          <div className="flex items-center gap-2">
            <Dialog open={isMobileSyllabusOpen} onOpenChange={setIsMobileSyllabusOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="lg:hidden gap-1.5 min-h-[44px] px-3 text-xs font-medium"
                >
                  <Layers className="h-4 w-4 text-primary" />
                  <span>Syllabus ({allLessons.length})</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="w-[calc(100%-1.5rem)] max-w-md max-h-[80dvh] flex flex-col p-0 overflow-hidden">
                <DialogHeader className="px-4 py-3 border-b bg-muted/20 text-left">
                  <DialogTitle className="text-sm font-semibold flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" />
                    <span>Course Syllabus</span>
                  </DialogTitle>
                </DialogHeader>
                <div className="p-3 space-y-3 overflow-y-auto flex-1">
                  {modules.length === 0 ? (
                    <div className="py-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                      No syllabus modules published for this course yet.
                    </div>
                  ) : (
                    modules.map((mod, modIdx) => (
                      <div key={mod.id} className="space-y-1.5">
                        <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2 pt-1">
                          {modIdx + 1}. {mod.title}
                        </div>
                        <div className="space-y-1">
                          {mod.lessons.map((les) => {
                            const isActive = activeLessonId === les.id;
                            return (
                              <button
                                key={les.id}
                                type="button"
                                onClick={() => {
                                  setActiveLessonId(les.id);
                                  setIsMobileSyllabusOpen(false);
                                }}
                                className={`w-full flex items-center justify-between p-2.5 min-h-[44px] rounded-md text-xs text-left transition-colors ${
                                  isActive
                                    ? 'bg-primary text-primary-foreground font-medium shadow-sm'
                                    : 'hover:bg-muted text-foreground'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 truncate flex-1 min-w-0">
                                  {les.isCompleted ? (
                                    <CheckCircle2
                                      className={`h-4 w-4 shrink-0 ${
                                        isActive ? 'text-primary-foreground' : 'text-emerald-500'
                                      }`}
                                    />
                                  ) : (
                                    <Circle
                                      className={`h-4 w-4 shrink-0 ${
                                        isActive
                                          ? 'text-primary-foreground/60'
                                          : 'text-muted-foreground/40'
                                      }`}
                                    />
                                  )}
                                  <span className="truncate">{les.title}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </DialogContent>
            </Dialog>

            {prevLesson && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveLessonId(prevLesson.id)}
                className="hidden sm:inline-flex gap-1 text-xs"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </Button>
            )}

            {nextLesson && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveLessonId(nextLesson.id)}
                className="hidden sm:inline-flex gap-1 text-xs"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Progress Metric Tracker */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <div className="flex items-center gap-1.5">
              <span>Course Progress</span>
              <span className="text-foreground font-semibold">
                ({progress.progressPercentage}%)
              </span>
            </div>
            <span>
              {progress.completedLessons} completed, {progress.remainingLessons} remaining (of{' '}
              {progress.totalLessons} {progress.totalLessons === 1 ? 'lesson' : 'lessons'})
            </span>
          </div>
          <Progress value={progress.progressPercentage} className="h-2" />
        </div>
      </div>

      {/* Celebratory Completion Banner */}
      {isCourseCompleted && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-emerald-900 dark:text-emerald-100">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <PartyPopper className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">
                Congratulations! You completed all lessons in this course!
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                Your progress has been certified and recorded in your student dashboard.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="outline"
            asChild
            className="border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs shrink-0"
          >
            <Link href={`/t/${tenantSlug}/my-learning`}>View in Dashboard</Link>
          </Button>
        </div>
      )}

      {/* Main Learning Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-20 lg:pb-0">
        {/* Left Column: Desktop Syllabus Navigation Sidebar */}
        <div className="hidden lg:block lg:col-span-4 space-y-3">
          <Card className="border shadow-sm">
            <CardHeader className="py-3 px-4 border-b bg-muted/20">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" />
                  <span>Course Syllabus</span>
                </CardTitle>
                <span className="text-xs text-muted-foreground font-normal">
                  {allLessons.length} {allLessons.length === 1 ? 'lesson' : 'lessons'}
                </span>
              </div>
            </CardHeader>

            <CardContent className="p-3 space-y-3 max-h-[calc(100vh-250px)] overflow-y-auto">
              {modules.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground border rounded-lg border-dashed">
                  No syllabus modules published for this course yet.
                </div>
              ) : (
                modules.map((mod, modIdx) => (
                  <div key={mod.id} className="space-y-1.5">
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2 pt-1">
                      {modIdx + 1}. {mod.title}
                    </div>

                    <div className="space-y-1">
                      {mod.lessons.map((les) => {
                        const isActive = activeLessonId === les.id;
                        return (
                          <button
                            key={les.id}
                            type="button"
                            onClick={() => setActiveLessonId(les.id)}
                            className={`w-full flex items-center justify-between p-2 rounded-md text-xs text-left transition-colors ${
                              isActive
                                ? 'bg-primary text-primary-foreground font-medium shadow-sm'
                                : 'hover:bg-muted text-foreground'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate flex-1 min-w-0">
                              {/* Completion Checkmark Status */}
                              {les.isCompleted ? (
                                <CheckCircle2
                                  className={`h-4 w-4 shrink-0 ${
                                    isActive ? 'text-primary-foreground' : 'text-emerald-500'
                                  }`}
                                />
                              ) : (
                                <Circle
                                  className={`h-4 w-4 shrink-0 ${
                                    isActive
                                      ? 'text-primary-foreground/60'
                                      : 'text-muted-foreground/40'
                                  }`}
                                />
                              )}

                              {/* Content Type Icon */}
                              {les.contentType === 'VIDEO_EMBED' ? (
                                <Video className="h-3.5 w-3.5 shrink-0" />
                              ) : les.contentType === 'PDF_DOCUMENT' ? (
                                <File className="h-3.5 w-3.5 shrink-0" />
                              ) : (
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                              )}

                              <span className="truncate">{les.title}</span>
                            </div>

                            {les.status === 'DRAFT' && (
                              <Badge
                                variant="secondary"
                                className="text-[9px] h-3.5 px-1 ml-1.5 shrink-0"
                              >
                                Draft
                              </Badge>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Active Content Viewer & Completion Controls */}
        <div className="lg:col-span-8 space-y-4">
          {isLessonLoading ? (
            <Card className="p-6 space-y-4">
              <Skeleton className="h-8 w-1/2" />
              <Skeleton className="h-64 w-full" />
              <Skeleton className="h-32 w-full" />
            </Card>
          ) : !activeLesson ? (
            <Card className="text-center py-20 px-6 border-dashed">
              <CardContent className="space-y-3">
                <BookOpen className="h-10 w-10 text-muted-foreground/60 mx-auto" />
                <CardTitle className="text-lg">No Lesson Selected</CardTitle>
                <CardDescription className="max-w-md mx-auto">
                  Select a lesson from the syllabus on the left to begin your learning session.
                </CardDescription>
              </CardContent>
            </Card>
          ) : (
            <Card className="border shadow-sm">
              <CardHeader className="pb-4 border-b">
                <div className="space-y-1">
                  {currentLessonMeta && (
                    <p className="text-xs text-muted-foreground font-medium">
                      {currentLessonMeta.moduleTitle}
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <CardTitle className="text-xl font-bold text-foreground">
                      {activeLesson.title}
                    </CardTitle>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="outline" className="text-xs">
                        {activeLesson.contentType}
                      </Badge>
                      {activeLesson.estimatedDurationMinutes && (
                        <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>{activeLesson.estimatedDurationMinutes} mins</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-6 space-y-6">
                {/* 1. Video Player */}
                {activeLesson.contentType === 'VIDEO_EMBED' && (
                  <StudentVideoViewer url={activeLesson.videoUrl || ''} />
                )}

                {/* 2. PDF Document Reader */}
                {activeLesson.contentType === 'PDF_DOCUMENT' && (
                  <StudentDocumentViewer url={activeLesson.documentUrl || ''} />
                )}

                {/* 3. Written Markdown Content */}
                {activeLesson.body && (
                  <div className="pt-2">
                    <StudentMarkdownViewer content={activeLesson.body} />
                  </div>
                )}

                {/* 4. Downloadable Educational Resources & Attachments */}
                {activeLesson.resources && activeLesson.resources.length > 0 && (
                  <div className="pt-6 border-t space-y-3">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Paperclip className="h-4 w-4 text-primary" />
                      <span>Lesson Materials & Downloadable Attachments</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {activeLesson.resources.map((res) => (
                        <div
                          key={res.id}
                          className="flex items-center justify-between p-3 rounded-xl border bg-muted/20 hover:bg-muted/40 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {res.resourceType === 'FILE_ATTACHMENT' ? (
                              <Paperclip className="h-4 w-4 text-blue-500 shrink-0" />
                            ) : (
                              <ExternalLink className="h-4 w-4 text-emerald-500 shrink-0" />
                            )}
                            <div className="truncate">
                              <p className="text-xs font-medium text-foreground truncate">
                                {res.title}
                              </p>
                              {res.fileSizeBytes && (
                                <p className="text-[11px] text-muted-foreground">
                                  {Math.round(res.fileSizeBytes / 1024)} KB
                                </p>
                              )}
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant="outline"
                            asChild
                            className="gap-1 h-8 text-xs shrink-0 ml-2"
                          >
                            <a
                              href={sanitizeHref(res.url) || '#'}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={res.resourceType === 'FILE_ATTACHMENT'}
                            >
                              {res.resourceType === 'FILE_ATTACHMENT' ? (
                                <>
                                  <Download className="h-3 w-3" />
                                  <span>Download</span>
                                </>
                              ) : (
                                <>
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Open</span>
                                </>
                              )}
                            </a>
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 5. Lesson Completion Action Bar */}
                <div className="pt-6 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    {isCurrentLessonCompleted ? (
                      <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>You completed this lesson!</span>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        Mark this lesson as complete to update your course progress.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isCurrentLessonCompleted ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleCurrentLesson(false)}
                        disabled={toggleProgressMutation.isPending}
                        className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Mark as Incomplete</span>
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => handleToggleCurrentLesson(true)}
                        disabled={toggleProgressMutation.isPending}
                        className="gap-1.5 text-xs"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{nextLesson ? 'Mark as Complete & Next' : 'Complete Lesson'}</span>
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Bottom Previous / Next Lesson Navigation (Desktop) */}
          <div className="hidden lg:flex items-center justify-between pt-2">
            {prevLesson ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveLessonId(prevLesson.id)}
                className="gap-2"
              >
                <ChevronLeft className="h-4 w-4" />
                <div className="text-left">
                  <p className="text-[10px] text-muted-foreground">Previous Lesson</p>
                  <p className="text-xs font-medium truncate max-w-[160px]">{prevLesson.title}</p>
                </div>
              </Button>
            ) : (
              <div />
            )}

            {nextLesson ? (
              <Button
                variant="default"
                size="sm"
                onClick={() => setActiveLessonId(nextLesson.id)}
                className="gap-2"
              >
                <div className="text-right">
                  <p className="text-[10px] text-primary-foreground/70">Next Lesson</p>
                  <p className="text-xs font-medium truncate max-w-[160px]">{nextLesson.title}</p>
                </div>
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button variant="outline" size="sm" asChild>
                <Link href={`/t/${tenantSlug}/my-learning`}>
                  <span>Return to My Learning</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Sticky Mobile Bottom Action Bar */}
      {activeLesson && (
        <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))]">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!prevLesson}
              onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
              className="min-h-[44px] px-3 gap-1 shrink-0"
              aria-label="Previous lesson"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="text-xs">Prev</span>
            </Button>

            {isCurrentLessonCompleted ? (
              nextLesson ? (
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => setActiveLessonId(nextLesson.id)}
                  className="flex-1 min-h-[44px] gap-1.5 text-xs font-semibold"
                >
                  <span>Next Lesson</span>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button variant="outline" size="sm" asChild className="flex-1 min-h-[44px] text-xs">
                  <Link href={`/t/${tenantSlug}/my-learning`}>Return to My Learning</Link>
                </Button>
              )
            ) : (
              <Button
                variant="default"
                size="sm"
                onClick={() => handleToggleCurrentLesson(true)}
                disabled={toggleProgressMutation.isPending}
                className="flex-1 min-h-[44px] gap-1.5 text-xs font-semibold"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{nextLesson ? 'Complete & Next' : 'Complete Lesson'}</span>
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
