'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useCourseDetails } from '@/lib/catalog-query';
import { useCourseCurriculum, useLessonDetails } from '@/lib/curriculum-query';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  File,
  FileText,
  Layers,
  Paperclip,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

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

        if (trimmed.startsWith('# ')) {
          return (
            <h1 key={index} className="text-2xl font-bold border-b pb-2 pt-3">
              {trimmed.substring(2)}
            </h1>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2 key={index} className="text-xl font-semibold border-b pb-1 pt-2">
              {trimmed.substring(3)}
            </h2>
          );
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h3 key={index} className="text-lg font-medium pt-1">
              {trimmed.substring(4)}
            </h3>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <li key={index} className="ml-5 list-disc leading-6">
              {trimmed.substring(2)}
            </li>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={index}
              className="border-l-4 border-primary/50 pl-3 italic text-muted-foreground my-3"
            >
              {trimmed.substring(2)}
            </blockquote>
          );
        }
        if (trimmed.startsWith('```')) {
          return (
            <div key={index} className="bg-muted/80 font-mono text-xs p-3 rounded-lg border my-2">
              <code>{trimmed}</code>
            </div>
          );
        }
        if (!trimmed) {
          return <div key={index} className="h-2" />;
        }

        return (
          <p key={index} className="leading-6">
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
  if (!url) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No video stream available for this lesson.
      </div>
    );
  }

  let embedUrl = url;
  if (url.includes('youtube.com/watch?v=')) {
    const videoId = url.split('v=')[1]?.split('&')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  } else if (url.includes('youtu.be/')) {
    const videoId = url.split('youtu.be/')[1]?.split('?')[0];
    embedUrl = `https://www.youtube.com/embed/${videoId}`;
  } else if (url.includes('vimeo.com/')) {
    const videoId = url.split('vimeo.com/')[1]?.split('?')[0];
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
  if (!url) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No document attachment found for this lesson.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden border bg-muted shadow-sm">
        <iframe
          src={url}
          title="Document Reader"
          className="w-full h-full border-0"
        />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="truncate">Source Reference: {url}</span>
        <Button variant="outline" size="sm" asChild className="gap-1 h-7 text-xs">
          <a href={url} target="_blank" rel="noopener noreferrer">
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

  // Data queries
  const { data: course, isLoading: isCourseLoading } = useCourseDetails(tenantSlug, courseId);
  const { data: curriculum, isLoading: isCurriculumLoading } = useCourseCurriculum(
    tenantSlug,
    courseId,
  );

  // Active selected lesson
  const initialLessonId = searchParams.get('lesson');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(initialLessonId);

  const { data: activeLesson, isLoading: isLessonLoading } = useLessonDetails(
    tenantSlug,
    courseId,
    activeLessonId,
  );

  // Flatten all available lessons for previous/next navigation
  const allLessons: Array<{ id: string; title: string; moduleId: string; moduleTitle: string }> = [];
  if (curriculum?.modules) {
    for (const mod of curriculum.modules) {
      for (const les of mod.lessons) {
        allLessons.push({
          id: les.id,
          title: les.title,
          moduleId: mod.id,
          moduleTitle: mod.title,
        });
      }
    }
  }

  // Automatically select first lesson if none selected
  useEffect(() => {
    if (!activeLessonId && allLessons.length > 0) {
      setActiveLessonId(allLessons[0].id);
    }
  }, [activeLessonId, allLessons]);

  const currentIndex = allLessons.findIndex((l) => l.id === activeLessonId);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex >= 0 && currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;
  const currentLessonMeta = allLessons[currentIndex];

  if (isCourseLoading || isCurriculumLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-4 h-[600px]" />
          <Skeleton className="lg:col-span-8 h-[600px]" />
        </div>
      </div>
    );
  }

  if (!course) {
    return (
      <Card className="max-w-md mx-auto text-center py-12">
        <CardContent>
          <AlertCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
          <CardTitle>Course Not Found</CardTitle>
          <CardDescription className="mt-2">
            The course could not be located in this organization.
          </CardDescription>
          <Button asChild className="mt-6">
            <Link href={`/t/${tenantSlug}/courses`}>Back to Catalog</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link
              href={`/t/${tenantSlug}/courses/${course.id}`}
              className="hover:text-foreground flex items-center gap-1"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Course Overview</span>
            </Link>
            <span>/</span>
            <span className="text-foreground font-medium truncate">{course.title}</span>
          </div>

          <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
            {activeLesson?.title || course.title}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {prevLesson && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setActiveLessonId(prevLesson.id)}
              className="gap-1 text-xs"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </Button>
          )}

          {nextLesson && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setActiveLessonId(nextLesson.id)}
              className="gap-1 text-xs"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Main Learning Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Syllabus Navigation Sidebar */}
        <div className="lg:col-span-4 space-y-3">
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

            <CardContent className="p-3 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto">
              {curriculum?.modules.map((mod, modIdx) => (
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
                          <div className="flex items-center gap-2 truncate flex-1 min-w-0">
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
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Active Content Viewer */}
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

                          <Button size="sm" variant="outline" asChild className="gap-1 h-8 text-xs shrink-0 ml-2">
                            <a
                              href={res.url}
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
              </CardContent>
            </Card>
          )}

          {/* Bottom Pagination Navigation */}
          <div className="flex items-center justify-between pt-2">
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
                <Link href={`/t/${tenantSlug}/courses/${course.id}`}>
                  <span>Complete Course Overview</span>
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
