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
import { useCourseDetails, useUpdateCourse } from '@/lib/catalog-query';
import {
  useCourseCurriculum,
  useCreateLesson,
  useCreateModule,
  useDeleteLesson,
  useDeleteModule,
  useLessonDetails,
  useReorderLessons,
  useReorderModules,
  useUpdateLesson,
} from '@/lib/curriculum-query';
import { useCreateResource, useDeleteResource, useUploadResource } from '@/lib/resources-query';
import { useUserOrganizations } from '@/lib/tenancy-query';
import { sanitizeHref } from '@learnsphere/shared';
import {
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  File,
  FileText,
  GripVertical,
  Layers,
  Loader2,
  Paperclip,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';

/**
 * Sortable Lesson Item within a Module
 */
function SortableLessonItem({
  lesson,
  isSelected,
  onSelect,
  onDelete,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
}: {
  lesson: {
    id: string;
    title: string;
    contentType: 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT';
    sortOrder: number;
    status: 'DRAFT' | 'PUBLISHED';
  };
  isSelected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: lesson.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group flex items-center justify-between p-2.5 rounded-lg border text-sm transition-all ${
        isSelected
          ? 'bg-primary/5 border-primary shadow-sm font-medium'
          : 'bg-background hover:bg-muted/50 border-border'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-muted-foreground/60 hover:text-foreground touch-none p-0.5 rounded"
          title="Drag to reorder"
          aria-label="Drag to reorder"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onSelect}
          className="flex items-center gap-2 text-left truncate flex-1 focus:outline-none"
        >
          {lesson.contentType === 'VIDEO_EMBED' ? (
            <Video className="h-4 w-4 text-blue-500 shrink-0" />
          ) : lesson.contentType === 'PDF_DOCUMENT' ? (
            <File className="h-4 w-4 text-rose-500 shrink-0" />
          ) : (
            <FileText className="h-4 w-4 text-amber-500 shrink-0" />
          )}
          <span className="truncate">{lesson.title}</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <Badge
          variant={lesson.status === 'PUBLISHED' ? 'success' : 'secondary'}
          className="text-[10px] px-1.5 py-0 h-4"
        >
          {lesson.status}
        </Badge>

        <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-foreground disabled:opacity-20"
            disabled={!canMoveUp}
            onClick={(e) => {
              e.stopPropagation();
              onMoveUp();
            }}
            title="Move Up"
            aria-label="Move Up"
          >
            <ArrowUp className="h-3 w-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground hover:text-foreground disabled:opacity-20"
            disabled={!canMoveDown}
            onClick={(e) => {
              e.stopPropagation();
              onMoveDown();
            }}
            title="Move Down"
            aria-label="Move Down"
          >
            <ArrowDown className="h-3 w-3" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-destructive/70 hover:text-destructive hover:bg-destructive/10"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            title="Delete Lesson"
            aria-label="Delete Lesson"
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Sortable Section/Module Card
 */
function SortableModuleCard({
  module,
  selectedLessonId,
  onSelectLesson,
  onAddLesson,
  onDeleteModule,
  onDeleteLesson,
  onMoveModuleUp,
  onMoveModuleDown,
  canMoveUp,
  canMoveDown,
  onReorderLessons,
}: {
  module: {
    id: string;
    title: string;
    description?: string | null | undefined;
    sortOrder: number;
    lessons: Array<{
      id: string;
      title: string;
      contentType: 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT';
      sortOrder: number;
      status: 'DRAFT' | 'PUBLISHED';
    }>;
  };
  selectedLessonId: string | null;
  onSelectLesson: (id: string) => void;
  onAddLesson: (moduleId: string) => void;
  onDeleteModule: (moduleId: string) => void;
  onDeleteLesson: (lessonId: string) => void;
  onMoveModuleUp: () => void;
  onMoveModuleDown: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onReorderLessons: (moduleId: string, newLessonIds: string[]) => void;
}) {
  const [isExpanded, setIsExpanded] = useState(true);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: module.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleLessonDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = module.lessons.findIndex((l) => l.id === active.id);
    const newIndex = module.lessons.findIndex((l) => l.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const newLessons = [...module.lessons];
    const [moved] = newLessons.splice(oldIndex, 1);
    newLessons.splice(newIndex, 0, moved);

    onReorderLessons(
      module.id,
      newLessons.map((l) => l.id),
    );
  };

  const handleMoveLesson = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= module.lessons.length) return;

    const newLessons = [...module.lessons];
    const [moved] = newLessons.splice(index, 1);
    newLessons.splice(targetIndex, 0, moved);

    onReorderLessons(
      module.id,
      newLessons.map((l) => l.id),
    );
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border rounded-xl bg-card shadow-sm overflow-hidden"
    >
      {/* Module Header */}
      <div className="flex items-center justify-between p-3.5 bg-muted/30 border-b gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            {...attributes}
            {...listeners}
            className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground touch-none p-1 rounded"
            title="Drag section"
            aria-label="Drag section"
          >
            <GripVertical className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-muted-foreground hover:text-foreground p-0.5 rounded"
          >
            {isExpanded ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronRight className="h-4 w-4" />
            )}
          </button>

          <div className="truncate font-medium text-sm text-foreground">
            {module.title}
            <span className="ml-2 text-xs text-muted-foreground font-normal">
              ({module.lessons.length} {module.lessons.length === 1 ? 'lesson' : 'lessons'})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground disabled:opacity-20"
            disabled={!canMoveUp}
            onClick={onMoveModuleUp}
            title="Move Section Up"
            aria-label="Move Section Up"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground disabled:opacity-20"
            disabled={!canMoveDown}
            onClick={onMoveModuleDown}
            title="Move Section Down"
            aria-label="Move Section Down"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-xs gap-1 px-2 text-primary hover:bg-primary/10"
            onClick={() => onAddLesson(module.id)}
          >
            <Plus className="h-3 w-3" />
            <span>Add Lesson</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-destructive/70 hover:text-destructive hover:bg-destructive/10"
            onClick={() => onDeleteModule(module.id)}
            title="Delete Section"
            aria-label="Delete Section"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Module Lessons List */}
      {isExpanded && (
        <div className="p-3 space-y-2 bg-card/60">
          {module.lessons.length === 0 ? (
            <div className="text-center py-4 px-2 border border-dashed rounded-lg text-xs text-muted-foreground">
              No lessons in this section yet.{' '}
              <button
                type="button"
                onClick={() => onAddLesson(module.id)}
                className="text-primary underline font-medium hover:text-primary/80"
              >
                Create one now
              </button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleLessonDragEnd}
            >
              <SortableContext
                items={module.lessons.map((l) => l.id)}
                strategy={verticalListSortingStrategy}
              >
                {module.lessons.map((lesson, idx) => (
                  <SortableLessonItem
                    key={lesson.id}
                    lesson={lesson}
                    isSelected={selectedLessonId === lesson.id}
                    onSelect={() => onSelectLesson(lesson.id)}
                    onDelete={() => onDeleteLesson(lesson.id)}
                    onMoveUp={() => handleMoveLesson(idx, 'up')}
                    onMoveDown={() => handleMoveLesson(idx, 'down')}
                    canMoveUp={idx > 0}
                    canMoveDown={idx < module.lessons.length - 1}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Simple Markdown Renderer for Preview Tab
 */
function MarkdownPreview({ content }: { content: string }) {
  if (!content.trim()) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        Empty lesson content. Switch to the editor tab to author markdown content.
      </div>
    );
  }

  // Parse lines to provide high-quality markdown rendering
  const lines = content.split('\n');

  return (
    <div className="space-y-3 prose prose-slate dark:prose-invert max-w-none text-foreground leading-relaxed text-sm">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        const lineKey = `builder-line-${index}-${line.slice(0, 16)}`;

        if (trimmed.startsWith('# ')) {
          return (
            <h1 key={lineKey} className="text-2xl font-bold border-b pb-2 pt-2">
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
            <li key={lineKey} className="ml-4 list-disc">
              {trimmed.substring(2)}
            </li>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={lineKey}
              className="border-l-4 border-primary/40 pl-3 italic text-muted-foreground my-2"
            >
              {trimmed.substring(2)}
            </blockquote>
          );
        }
        if (trimmed.startsWith('```')) {
          return (
            <div key={lineKey} className="bg-muted font-mono text-xs p-2.5 rounded border">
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
 * Video Embed Component with Provider Detection
 */
function VideoEmbedPreview({ url }: { url: string }) {
  const safeUrl = sanitizeHref(url);
  if (!safeUrl || safeUrl.startsWith('/')) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No valid video URL entered. Enter a valid YouTube, Vimeo, or HTTP(S) MP4 URL.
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
    <div className="space-y-2">
      <div className="relative aspect-video rounded-xl overflow-hidden border bg-black/90 shadow-sm">
        <iframe
          src={embedUrl}
          title="Video lesson player preview"
          className="absolute top-0 left-0 w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
      <p className="text-xs text-muted-foreground">Source URL: {safeUrl}</p>
    </div>
  );
}

/**
 * PDF Document Viewer Component
 */
function PDFDocumentPreview({ url }: { url: string }) {
  const safeUrl = sanitizeHref(url);
  if (!safeUrl) {
    return (
      <div className="text-muted-foreground italic text-sm py-8 text-center border rounded-lg border-dashed">
        No valid document URL entered. Enter an HTTP(S) or app-relative URL to a PDF or slide deck.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden border bg-muted shadow-sm">
        <iframe src={safeUrl} title="PDF Document Reader" className="w-full h-full border-0" />
      </div>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span className="truncate">Source: {safeUrl}</span>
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

export default function CourseBuilderPage() {
  const params = useParams() as { tenantSlug: string; courseId: string };
  const { tenantSlug, courseId } = params;

  // Data queries
  const { data: userOrgs, isLoading: isOrgsLoading } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const {
    data: course,
    isLoading: isCourseLoading,
    refetch: refetchCourse,
  } = useCourseDetails(tenantSlug, courseId);
  const { data: curriculum, isLoading: isCurriculumLoading } = useCourseCurriculum(
    tenantSlug,
    courseId,
  );

  // Active selected lesson
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [pendingLessonSwitchId, setPendingLessonSwitchId] = useState<string | null>(null);
  const { data: activeLesson, isLoading: isLessonLoading } = useLessonDetails(
    tenantSlug,
    courseId,
    selectedLessonId,
  );

  // Lesson editor workspace state
  const [activeTab, setActiveTab] = useState<'edit' | 'preview'>('edit');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContentType, setLessonContentType] = useState<
    'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT'
  >('MARKDOWN');
  const [lessonBody, setLessonBody] = useState('');
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonDocumentUrl, setLessonDocumentUrl] = useState('');
  const [lessonDuration, setLessonDuration] = useState<number | ''>('');
  const [lessonStatus, setLessonStatus] = useState<'DRAFT' | 'PUBLISHED'>('DRAFT');
  const [isDirty, setIsDirty] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);

  // Resource modals state
  const [isAddResourceOpen, setIsAddResourceOpen] = useState(false);
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{
    type: 'module' | 'lesson';
    id: string;
  } | null>(null);
  const { toast } = useToast();
  const [isUploading, setIsUploading] = useState(false);

  // Modals state
  const [isAddModuleOpen, setIsAddModuleOpen] = useState(false);
  const [newModuleTitle, setNewModuleTitle] = useState('');
  const [newModuleDesc, setNewModuleDesc] = useState('');

  const [isAddLessonOpen, setIsAddLessonOpen] = useState(false);
  const [targetModuleId, setTargetModuleId] = useState<string | null>(null);
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonContentType, setNewLessonContentType] = useState<
    'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT'
  >('MARKDOWN');

  // Mutations
  const createModuleMutation = useCreateModule(tenantSlug, courseId);
  const deleteModuleMutation = useDeleteModule(tenantSlug, courseId);
  const reorderModulesMutation = useReorderModules(tenantSlug, courseId);

  const createLessonMutation = useCreateLesson(tenantSlug, courseId);
  const updateLessonMutation = useUpdateLesson(tenantSlug, courseId);
  const deleteLessonMutation = useDeleteLesson(tenantSlug, courseId);
  const reorderLessonsMutation = useReorderLessons(tenantSlug, courseId);
  const updateCourseMutation = useUpdateCourse(tenantSlug, courseId);

  const createResourceMutation = useCreateResource(tenantSlug, courseId, selectedLessonId || '');
  const deleteResourceMutation = useDeleteResource(tenantSlug, courseId, selectedLessonId || '');
  const uploadResourceMutation = useUploadResource(tenantSlug, courseId, selectedLessonId || '');

  // dnd sensors
  const moduleSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Initialize active lesson in editor when loaded
  useEffect(() => {
    if (activeLesson) {
      setLessonTitle(activeLesson.title);
      setLessonContentType(activeLesson.contentType);
      setLessonBody(activeLesson.body || '');
      setLessonVideoUrl(activeLesson.videoUrl || '');
      setLessonDocumentUrl(activeLesson.documentUrl || '');
      setLessonDuration(
        activeLesson.estimatedDurationMinutes !== null &&
          activeLesson.estimatedDurationMinutes !== undefined
          ? activeLesson.estimatedDurationMinutes
          : '',
      );
      setLessonStatus(activeLesson.status);
      setIsDirty(false);
    }
  }, [activeLesson]);

  // If no lesson is currently selected, pick the first available one
  useEffect(() => {
    if (!selectedLessonId && curriculum?.modules) {
      for (const mod of curriculum.modules) {
        if (mod.lessons.length > 0) {
          setSelectedLessonId(mod.lessons[0].id);
          break;
        }
      }
    }
  }, [curriculum, selectedLessonId]);

  const handleRequestSelectLesson = (lessonId: string) => {
    if (lessonId === selectedLessonId) return;
    if (isDirty) {
      setPendingLessonSwitchId(lessonId);
      return;
    }
    setSelectedLessonId(lessonId);
  };

  // Handle section drag end
  const handleModuleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !curriculum?.modules) return;

    const oldIndex = curriculum.modules.findIndex((m) => m.id === active.id);
    const newIndex = curriculum.modules.findIndex((m) => m.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const newModules = [...curriculum.modules];
    const [moved] = newModules.splice(oldIndex, 1);
    newModules.splice(newIndex, 0, moved);

    try {
      await reorderModulesMutation.mutateAsync({
        moduleIds: newModules.map((m) => m.id),
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to reorder sections',
        description: err instanceof Error ? err.message : 'Unable to save new section order.',
      });
    }
  };

  const handleMoveModule = async (index: number, direction: 'up' | 'down') => {
    if (!curriculum?.modules) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= curriculum.modules.length) return;

    const newModules = [...curriculum.modules];
    const [moved] = newModules.splice(index, 1);
    newModules.splice(targetIndex, 0, moved);

    try {
      await reorderModulesMutation.mutateAsync({
        moduleIds: newModules.map((m) => m.id),
      });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to reorder sections',
        description: err instanceof Error ? err.message : 'Unable to save new section order.',
      });
    }
  };

  // Add Section Submit
  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModuleTitle.trim()) return;

    try {
      await createModuleMutation.mutateAsync({
        title: newModuleTitle.trim(),
        description: newModuleDesc.trim() || undefined,
      });

      setNewModuleTitle('');
      setNewModuleDesc('');
      setIsAddModuleOpen(false);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to create section',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  // Add Lesson Submit
  const handleCreateLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModuleId || !newLessonTitle.trim()) return;

    try {
      const created = await createLessonMutation.mutateAsync({
        moduleId: targetModuleId,
        data: {
          title: newLessonTitle.trim(),
          contentType: newLessonContentType,
          body: '',
        },
      });

      setNewLessonTitle('');
      setIsAddLessonOpen(false);
      setSelectedLessonId(created.id);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to create lesson',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  // Save Lesson Changes
  const handleSaveLesson = async () => {
    if (!selectedLessonId) return;

    try {
      await updateLessonMutation.mutateAsync({
        lessonId: selectedLessonId,
        data: {
          title: lessonTitle.trim(),
          contentType: lessonContentType,
          body: lessonBody,
          videoUrl: lessonVideoUrl.trim() || null,
          documentUrl: lessonDocumentUrl.trim() || null,
          estimatedDurationMinutes: lessonDuration !== '' ? Number(lessonDuration) : null,
          status: lessonStatus,
        },
      });

      setIsDirty(false);
      setSaveSuccessMsg(true);
      setTimeout(() => setSaveSuccessMsg(false), 2500);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to save lesson',
        description: err instanceof Error ? err.message : 'Check lesson fields and try again.',
      });
    }
  };

  // Add Resource Link Submit
  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resourceTitle.trim() || !resourceUrl.trim() || !selectedLessonId) return;

    try {
      await createResourceMutation.mutateAsync({
        title: resourceTitle.trim(),
        resourceType: 'URL_LINK',
        url: resourceUrl.trim(),
      });

      setResourceTitle('');
      setResourceUrl('');
      setIsAddResourceOpen(false);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to add resource',
        description: err instanceof Error ? err.message : 'Check the URL and try again.',
      });
    }
  };

  // Upload File Attachment
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedLessonId) return;

    setIsUploading(true);
    try {
      await uploadResourceMutation.mutateAsync({ file, title: file.name });
      toast({ variant: 'success', title: 'File uploaded' });
    } catch (err) {
      toast({
        variant: 'error',
        title: 'File upload failed',
        description: err instanceof Error ? err.message : 'Please check file type and size.',
      });
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  // Delete Module
  const handleDeleteModule = (moduleId: string) => {
    setDeleteTarget({ type: 'module', id: moduleId });
  };

  // Delete Lesson
  const handleDeleteLesson = (lessonId: string) => {
    setDeleteTarget({ type: 'lesson', id: lessonId });
  };

  const handleConfirmDeleteTarget = async () => {
    if (!deleteTarget) return;
    try {
      if (deleteTarget.type === 'module') {
        await deleteModuleMutation.mutateAsync(deleteTarget.id);
        if (activeLesson?.moduleId === deleteTarget.id) {
          setSelectedLessonId(null);
        }
        toast({ title: 'Section deleted' });
      } else {
        await deleteLessonMutation.mutateAsync(deleteTarget.id);
        if (selectedLessonId === deleteTarget.id) {
          setSelectedLessonId(null);
        }
        toast({ title: 'Lesson deleted' });
      }
      setDeleteTarget(null);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete item.',
      });
    }
  };

  // Publish Readiness Calculation
  const totalModules = curriculum?.modules.length ?? 0;
  let totalPublishedLessons = 0;
  if (curriculum?.modules) {
    for (const mod of curriculum.modules) {
      for (const l of mod.lessons) {
        if (l.status === 'PUBLISHED') totalPublishedLessons++;
      }
    }
  }

  const isPublishReady =
    totalModules >= 1 &&
    totalPublishedLessons >= 1 &&
    Boolean(course?.title) &&
    Boolean(course?.description);

  const handleTogglePublishCourse = async () => {
    if (!course) return;
    const nextStatus = course.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      await updateCourseMutation.mutateAsync({ status: nextStatus });
      refetchCourse();
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Failed to update course status',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const isOwnerOrAdmin = currentOrg?.role === 'OWNER' || currentOrg?.role === 'ADMIN';
  const canEditCourseBuilder = Boolean(
    course && (isOwnerOrAdmin || course.instructorMembershipId === currentOrg?.id),
  );

  if (isCourseLoading || isCurriculumLoading || isOrgsLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-5 h-[500px]" />
          <Skeleton className="lg:col-span-7 h-[500px]" />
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

  if (currentOrg && !canEditCourseBuilder) {
    return (
      <Card className="max-w-md mx-auto text-center py-12">
        <CardContent>
          <ShieldAlert className="h-12 w-12 text-destructive mx-auto mb-4" />
          <CardTitle>Access Denied</CardTitle>
          <CardDescription className="mt-2">
            Only the course instructor or organization administrators can open the Course Builder.
          </CardDescription>
          <Button asChild className="mt-6" variant="outline">
            <Link href={`/t/${tenantSlug}/courses/${course.id}`}>Back to Course</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Bar Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" asChild className="gap-1 -ml-2 text-muted-foreground">
              <Link href={`/t/${tenantSlug}/courses/${course.id}`}>
                <ArrowLeft className="h-4 w-4" />
                <span>Course Details</span>
              </Link>
            </Button>
            <span className="text-muted-foreground">/</span>
            <span className="font-semibold text-foreground text-sm">Course Builder</span>
          </div>

          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-foreground truncate max-w-xl">
              {course.title}
            </h1>
            <Badge
              variant={
                course.status === 'PUBLISHED'
                  ? 'success'
                  : course.status === 'DRAFT'
                    ? 'secondary'
                    : 'destructive'
              }
            >
              {course.status}
            </Badge>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2">
          {/* Publish Readiness Indicator / Toggle */}
          <Button
            size="sm"
            variant={course.status === 'PUBLISHED' ? 'outline' : 'default'}
            disabled={
              (!isPublishReady && course.status !== 'PUBLISHED') || updateCourseMutation.isPending
            }
            onClick={handleTogglePublishCourse}
            className="gap-1.5"
            title={
              !isPublishReady && course.status !== 'PUBLISHED'
                ? 'Requires title, description, >= 1 section, and >= 1 published lesson'
                : undefined
            }
          >
            {updateCourseMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : course.status === 'PUBLISHED' ? (
              <Layers className="h-4 w-4 text-muted-foreground" />
            ) : (
              <Send className="h-4 w-4" />
            )}
            <span>{course.status === 'PUBLISHED' ? 'Revert to Draft' : 'Publish Course'}</span>
          </Button>

          <Button size="sm" variant="outline" asChild>
            <Link href={`/t/${tenantSlug}/courses/${course.id}/edit`}>Course Settings</Link>
          </Button>
        </div>
      </div>

      {/* Main Builder Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Curriculum Outline */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-primary" />
              <h2 className="font-semibold text-base text-foreground">Curriculum Outline</h2>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="gap-1 h-8 text-xs"
              onClick={() => setIsAddModuleOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Section</span>
            </Button>
          </div>

          {/* Readiness Warning Card if incomplete */}
          {!isPublishReady && course.status === 'DRAFT' && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-lg text-xs space-y-1">
              <div className="font-medium text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5" />
                <span>Publishing Checklist</span>
              </div>
              <ul className="text-amber-700 dark:text-amber-400 pl-5 list-disc space-y-0.5">
                <li className={totalModules >= 1 ? 'line-through opacity-70' : ''}>
                  At least 1 section ({totalModules}/1)
                </li>
                <li className={totalPublishedLessons >= 1 ? 'line-through opacity-70' : ''}>
                  At least 1 published lesson ({totalPublishedLessons}/1)
                </li>
              </ul>
            </div>
          )}

          {/* Module List with Drag and Drop */}
          {curriculum?.modules.length === 0 ? (
            <Card className="text-center py-10 px-4 border-dashed">
              <CardContent className="space-y-3">
                <Layers className="h-8 w-8 text-muted-foreground mx-auto" />
                <div className="space-y-1">
                  <p className="font-medium text-sm text-foreground">No sections created yet</p>
                  <p className="text-xs text-muted-foreground">
                    Organize your course content into structured sections and chapters.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsAddModuleOpen(true)}
                  className="gap-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create First Section</span>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <DndContext
              sensors={moduleSensors}
              collisionDetection={closestCenter}
              onDragEnd={handleModuleDragEnd}
            >
              <SortableContext
                items={curriculum?.modules.map((m) => m.id) ?? []}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-3">
                  {curriculum?.modules.map((mod, idx) => (
                    <SortableModuleCard
                      key={mod.id}
                      module={mod}
                      selectedLessonId={selectedLessonId}
                      onSelectLesson={handleRequestSelectLesson}
                      onAddLesson={(mId) => {
                        setTargetModuleId(mId);
                        setIsAddLessonOpen(true);
                      }}
                      onDeleteModule={handleDeleteModule}
                      onDeleteLesson={handleDeleteLesson}
                      onMoveModuleUp={() => handleMoveModule(idx, 'up')}
                      onMoveModuleDown={() => handleMoveModule(idx, 'down')}
                      canMoveUp={idx > 0}
                      canMoveDown={idx < (curriculum?.modules.length ?? 0) - 1}
                      onReorderLessons={async (mId, newIds) => {
                        try {
                          await reorderLessonsMutation.mutateAsync({
                            moduleId: mId,
                            data: { lessonIds: newIds },
                          });
                        } catch (err) {
                          toast({
                            variant: 'error',
                            title: 'Failed to reorder lessons',
                            description:
                              err instanceof Error ? err.message : 'Unable to save new lesson order.',
                          });
                        }
                      }}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </div>

        {/* Right Column: Active Lesson Workspace */}
        <div className="lg:col-span-7">
          {!selectedLessonId || !activeLesson ? (
            <Card className="text-center py-20 px-6 border-dashed">
              <CardContent className="space-y-3">
                <FileText className="h-10 w-10 text-muted-foreground/60 mx-auto" />
                <CardTitle className="text-lg">No Lesson Selected</CardTitle>
                <CardDescription className="max-w-md mx-auto">
                  Select a lesson from the curriculum outline on the left, or create a new lesson to
                  begin authoring content.
                </CardDescription>
              </CardContent>
            </Card>
          ) : isLessonLoading ? (
            <Card className="p-6 space-y-4">
              <Skeleton className="h-8 w-1/3" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-64 w-full" />
            </Card>
          ) : (
            <Card className="shadow-sm border">
              <CardHeader className="pb-4 border-b">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <CardTitle className="text-lg flex items-center gap-2">
                      {lessonContentType === 'VIDEO_EMBED' ? (
                        <Video className="h-5 w-5 text-blue-500" />
                      ) : (
                        <FileText className="h-5 w-5 text-amber-500" />
                      )}
                      <span>Lesson Editor</span>
                    </CardTitle>
                    <CardDescription>
                      Edit title, formatted content, status, and view live rendered output.
                    </CardDescription>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Save State Indicator */}
                    {saveSuccessMsg && (
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Saved</span>
                      </span>
                    )}

                    {isDirty && !saveSuccessMsg && (
                      <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                        Unsaved changes
                      </span>
                    )}

                    <Button
                      size="sm"
                      onClick={handleSaveLesson}
                      disabled={updateLessonMutation.isPending || !lessonTitle.trim()}
                      className="gap-1.5"
                    >
                      {updateLessonMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      <span>Save Lesson</span>
                    </Button>
                  </div>
                </div>

                {/* Workspace Tabs */}
                <div className="flex items-center gap-2 pt-2">
                  <Button
                    type="button"
                    variant={activeTab === 'edit' ? 'default' : 'ghost'}
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => setActiveTab('edit')}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Edit Content</span>
                  </Button>
                  <Button
                    type="button"
                    variant={activeTab === 'preview' ? 'default' : 'ghost'}
                    size="sm"
                    className="h-8 text-xs gap-1.5"
                    onClick={() => setActiveTab('preview')}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Live Preview</span>
                  </Button>
                </div>
              </CardHeader>

              <CardContent className="pt-5 space-y-4">
                {activeTab === 'edit' ? (
                  <>
                    {/* Title, Duration & Status Row */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-6 space-y-1.5">
                        <Label htmlFor="lesson-title" className="text-xs">
                          Lesson Title <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="lesson-title"
                          value={lessonTitle}
                          onChange={(e) => {
                            setLessonTitle(e.target.value);
                            setIsDirty(true);
                          }}
                          placeholder="e.g. Introduction to Asynchronous Programming"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1.5">
                        <Label
                          htmlFor="lesson-duration"
                          className="text-xs flex items-center gap-1"
                        >
                          <Clock className="h-3 w-3 text-muted-foreground" />
                          <span>Est. Minutes</span>
                        </Label>
                        <Input
                          id="lesson-duration"
                          type="number"
                          min={0}
                          value={lessonDuration}
                          onChange={(e) => {
                            setLessonDuration(e.target.value ? Number(e.target.value) : '');
                            setIsDirty(true);
                          }}
                          placeholder="e.g. 20"
                        />
                      </div>

                      <div className="sm:col-span-3 space-y-1.5">
                        <Label htmlFor="lesson-status" className="text-xs">
                          Status
                        </Label>
                        <Select
                          value={lessonStatus}
                          onValueChange={(val: 'DRAFT' | 'PUBLISHED') => {
                            setLessonStatus(val);
                            setIsDirty(true);
                          }}
                        >
                          <SelectTrigger id="lesson-status">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="DRAFT">DRAFT (Hidden)</SelectItem>
                            <SelectItem value="PUBLISHED">PUBLISHED (Live)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Content Type Selector */}
                    <div className="space-y-1.5">
                      <Label htmlFor="content-type" className="text-xs">
                        Content Format
                      </Label>
                      <Select
                        value={lessonContentType}
                        onValueChange={(val: 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT') => {
                          setLessonContentType(val);
                          setIsDirty(true);
                        }}
                      >
                        <SelectTrigger id="content-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="MARKDOWN">Markdown Document</SelectItem>
                          <SelectItem value="VIDEO_EMBED">
                            Video Embed (YouTube / Vimeo / MP4)
                          </SelectItem>
                          <SelectItem value="PDF_DOCUMENT">
                            Educational PDF Document / Slide Deck
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* If Video Embed: Video URL input */}
                    {lessonContentType === 'VIDEO_EMBED' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="video-url" className="text-xs">
                          Video Embed URL
                        </Label>
                        <Input
                          id="video-url"
                          type="url"
                          value={lessonVideoUrl}
                          onChange={(e) => {
                            setLessonVideoUrl(e.target.value);
                            setIsDirty(true);
                          }}
                          placeholder="https://www.youtube.com/watch?v=... or https://vimeo.com/..."
                        />
                      </div>
                    )}

                    {/* If PDF Document: Document URL input */}
                    {lessonContentType === 'PDF_DOCUMENT' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="document-url" className="text-xs">
                          Document / PDF URL
                        </Label>
                        <Input
                          id="document-url"
                          type="url"
                          value={lessonDocumentUrl}
                          onChange={(e) => {
                            setLessonDocumentUrl(e.target.value);
                            setIsDirty(true);
                          }}
                          placeholder="https://.../lecture-notes.pdf or slides link"
                        />
                      </div>
                    )}

                    {/* Markdown Body Textarea */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="lesson-body" className="text-xs">
                          {lessonContentType === 'VIDEO_EMBED'
                            ? 'Lesson Notes / Transcript'
                            : lessonContentType === 'PDF_DOCUMENT'
                              ? 'Lecture Notes / Reading Guide'
                              : 'Markdown Content'}
                        </Label>
                        <span className="text-[11px] text-muted-foreground">
                          Supports Markdown formatting
                        </span>
                      </div>
                      <textarea
                        id="lesson-body"
                        rows={12}
                        value={lessonBody}
                        onChange={(e) => {
                          setLessonBody(e.target.value);
                          setIsDirty(true);
                        }}
                        className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm font-mono placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        placeholder="# Lesson Title&#10;&#10;Explain core concepts here...&#10;&#10;## Key Takeaways&#10;- Point 1&#10;- Point 2"
                      />
                    </div>

                    {/* Resources & Attachments Section */}
                    <div className="pt-4 border-t space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                            <Paperclip className="h-4 w-4 text-primary" />
                            <span>Educational Resources & Attachments</span>
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            Attach reference documents, slide decks, or downloadable files.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="gap-1 h-7 text-xs"
                            onClick={() => setIsAddResourceOpen(true)}
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Add Link</span>
                          </Button>
                          <label className="cursor-pointer">
                            <input
                              type="file"
                              className="hidden"
                              onChange={handleFileUpload}
                              disabled={isUploading}
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-1 h-7 text-xs"
                              disabled={isUploading}
                              asChild
                            >
                              <span>
                                {isUploading ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Upload className="h-3 w-3" />
                                )}
                                <span>Upload File</span>
                              </span>
                            </Button>
                          </label>
                        </div>
                      </div>

                      {activeLesson.resources && activeLesson.resources.length > 0 ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeLesson.resources.map((res) => (
                            <div
                              key={res.id}
                              className="flex items-center justify-between p-2.5 rounded-lg border bg-muted/20 text-xs"
                            >
                              <div className="flex items-center gap-2 truncate flex-1 min-w-0">
                                {res.resourceType === 'FILE_ATTACHMENT' ? (
                                  <Paperclip className="h-3.5 w-3.5 text-blue-500 shrink-0" />
                                ) : (
                                  <ExternalLink className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                )}
                                <span className="truncate font-medium">{res.title}</span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0 ml-2">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                                  asChild
                                >
                                  <a
                                    href={sanitizeHref(res.url) || '#'}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download
                                  >
                                    <Download className="h-3 w-3" />
                                  </a>
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-destructive/70 hover:text-destructive"
                                  onClick={async () => {
                                    try {
                                      await deleteResourceMutation.mutateAsync(res.id);
                                    } catch (err) {
                                      toast({
                                        variant: 'error',
                                        title: 'Failed to delete resource',
                                        description:
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to remove resource.',
                                      });
                                    }
                                  }}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground italic">
                          No resources attached to this lesson yet.
                        </p>
                      )}
                    </div>
                  </>
                ) : (
                  /* Preview Tab */
                  <div className="space-y-5">
                    <div className="border-b pb-3">
                      <h2 className="text-xl font-bold text-foreground">{lessonTitle}</h2>
                      <div className="flex items-center gap-2 mt-1">
                        <Badge variant={lessonStatus === 'PUBLISHED' ? 'success' : 'secondary'}>
                          {lessonStatus}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          Format: {lessonContentType}
                        </span>
                        {lessonDuration !== '' && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{lessonDuration} min</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {lessonContentType === 'VIDEO_EMBED' && (
                      <VideoEmbedPreview url={lessonVideoUrl} />
                    )}

                    {lessonContentType === 'PDF_DOCUMENT' && (
                      <PDFDocumentPreview url={lessonDocumentUrl} />
                    )}

                    <MarkdownPreview content={lessonBody} />

                    {activeLesson.resources && activeLesson.resources.length > 0 && (
                      <div className="pt-4 border-t space-y-2">
                        <h4 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                          <Paperclip className="h-4 w-4 text-primary" />
                          <span>Attached Resources</span>
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeLesson.resources.map((res) => (
                            <a
                              key={res.id}
                              href={res.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center justify-between p-2 rounded-lg border hover:bg-muted/30 text-xs transition-colors"
                            >
                              <div className="flex items-center gap-2 truncate">
                                {res.resourceType === 'FILE_ATTACHMENT' ? (
                                  <Paperclip className="h-3.5 w-3.5 text-blue-500" />
                                ) : (
                                  <ExternalLink className="h-3.5 w-3.5 text-emerald-500" />
                                )}
                                <span className="truncate">{res.title}</span>
                              </div>
                              <Download className="h-3.5 w-3.5 text-muted-foreground ml-2 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Modal: Add Section */}
      <Dialog open={isAddModuleOpen} onOpenChange={setIsAddModuleOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleCreateModule}>
            <DialogHeader>
              <DialogTitle>Add Course Section</DialogTitle>
              <DialogDescription>
                Create a new section or chapter to organize your lessons.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="module-title">
                  Section Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="module-title"
                  value={newModuleTitle}
                  onChange={(e) => setNewModuleTitle(e.target.value)}
                  placeholder="e.g. Module 1: Architecture Fundamentals"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="module-desc">Description (Optional)</Label>
                <Input
                  id="module-desc"
                  value={newModuleDesc}
                  onChange={(e) => setNewModuleDesc(e.target.value)}
                  placeholder="Brief summary of section objectives"
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddModuleOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createModuleMutation.isPending || !newModuleTitle.trim()}
              >
                {createModuleMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                <span>Add Section</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Add Lesson */}
      <Dialog open={isAddLessonOpen} onOpenChange={setIsAddLessonOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleCreateLesson}>
            <DialogHeader>
              <DialogTitle>Add Lesson</DialogTitle>
              <DialogDescription>Create a new lesson inside this course section.</DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-lesson-title">
                  Lesson Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="new-lesson-title"
                  value={newLessonTitle}
                  onChange={(e) => setNewLessonTitle(e.target.value)}
                  placeholder="e.g. Distributed Consensus in Action"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-lesson-type">Format</Label>
                <Select
                  value={newLessonContentType}
                  onValueChange={(val: 'MARKDOWN' | 'VIDEO_EMBED' | 'PDF_DOCUMENT') =>
                    setNewLessonContentType(val)
                  }
                >
                  <SelectTrigger id="new-lesson-type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MARKDOWN">Markdown Document</SelectItem>
                    <SelectItem value="VIDEO_EMBED">Video Embed</SelectItem>
                    <SelectItem value="PDF_DOCUMENT">PDF Document</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddLessonOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createLessonMutation.isPending || !newLessonTitle.trim()}
              >
                {createLessonMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                <span>Create Lesson</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Add Educational Resource Link */}
      <Dialog open={isAddResourceOpen} onOpenChange={setIsAddResourceOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleAddResource}>
            <DialogHeader>
              <DialogTitle>Add Educational Resource</DialogTitle>
              <DialogDescription>
                Attach an external reference link or documentation URL to this lesson.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="resource-title">
                  Resource Title <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="resource-title"
                  value={resourceTitle}
                  onChange={(e) => setResourceTitle(e.target.value)}
                  placeholder="e.g. Official Documentation & Specifications"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="resource-url">
                  Resource URL <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="resource-url"
                  type="url"
                  value={resourceUrl}
                  onChange={(e) => setResourceUrl(e.target.value)}
                  placeholder="https://..."
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsAddResourceOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createResourceMutation.isPending || !resourceTitle.trim() || !resourceUrl.trim()
                }
              >
                {createResourceMutation.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                <span>Add Resource</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={deleteTarget?.type === 'module' ? 'Delete this section?' : 'Delete this lesson?'}
        description={
          deleteTarget?.type === 'module'
            ? 'All lessons inside this section will also be permanently deleted.'
            : 'This lesson and its content will be permanently deleted.'
        }
        confirmLabel={deleteTarget?.type === 'module' ? 'Delete Section' : 'Delete Lesson'}
        isPending={deleteModuleMutation.isPending || deleteLessonMutation.isPending}
        onConfirm={handleConfirmDeleteTarget}
      />

      <ConfirmDialog
        open={Boolean(pendingLessonSwitchId)}
        onOpenChange={(open) => {
          if (!open) setPendingLessonSwitchId(null);
        }}
        title="Discard unsaved lesson changes?"
        description="You have unsaved edits in the current lesson. Switching lessons now will discard those changes."
        confirmLabel="Discard & Switch"
        onConfirm={() => {
          if (pendingLessonSwitchId) {
            setIsDirty(false);
            setSelectedLessonId(pendingLessonSwitchId);
            setPendingLessonSwitchId(null);
          }
        }}
      />
    </div>
  );
}
