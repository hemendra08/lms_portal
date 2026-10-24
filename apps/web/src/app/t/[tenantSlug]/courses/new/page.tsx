'use client';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/lib/api-client';
import { useCreateCourse } from '@/lib/catalog-query';
import { useTenantMembers, useUserOrganizations } from '@/lib/tenancy-query';
import type { CourseCategory } from '@learnsphere/shared';
import { AlertCircle, ArrowLeft, BookOpen, Check, Globe, Loader2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function NewCoursePage() {
  const params = useParams();
  const router = useRouter();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: userOrgs } = useUserOrganizations();
  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOwnerOrAdmin = ['OWNER', 'ADMIN'].includes(userRole);

  const { data: members } = useTenantMembers(tenantSlug);
  const eligibleInstructors = React.useMemo(() => {
    if (!members) return [];
    return members.filter((m) => ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(m.role));
  }, [members]);

  const [title, setTitle] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [isSlugEdited, setIsSlugEdited] = React.useState(false);
  const [category, setCategory] = React.useState<CourseCategory>('ENGINEERING');
  const [description, setDescription] = React.useState('');
  const [thumbnailUrl, setThumbnailUrl] = React.useState('');
  const [instructorMembershipId, setInstructorMembershipId] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const createCourseMutation = useCreateCourse(tenantSlug);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setTitle(val);
    if (!isSlugEdited) {
      setSlug(slugify(val));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSlugEdited(true);
    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  const isSlugValid = slug.length >= 3 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError('Course title must be at least 3 characters.');
      return;
    }

    if (!isSlugValid) {
      setError(
        'Slug must be at least 3 characters and contain only lowercase letters, numbers, and hyphens.',
      );
      return;
    }

    try {
      const newCourse = await createCourseMutation.mutateAsync({
        title: title.trim(),
        slug: slug.trim(),
        category,
        description: description.trim() || undefined,
        thumbnailUrl: thumbnailUrl.trim() || undefined,
        instructorMembershipId: instructorMembershipId || undefined,
      });

      router.push(`/t/${tenantSlug}/courses/${newCourse.slug}`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to create course');
      }
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" asChild className="gap-2">
          <Link href={`/t/${tenantSlug}/courses`}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Courses</span>
          </Link>
        </Button>
      </div>

      <Card className="border-border shadow-sm">
        <CardHeader className="space-y-1">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary mb-2">
            <BookOpen className="h-5 w-5" />
          </div>
          <CardTitle className="text-xl font-bold">Create New Course</CardTitle>
          <CardDescription>
            Author a new curriculum unit. Courses start in DRAFT status and can be published when
            ready.
          </CardDescription>
        </CardHeader>

        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="course-title">Course Title</Label>
              <Input
                id="course-title"
                placeholder="e.g. Distributed Systems Architecture"
                value={title}
                onChange={handleTitleChange}
                required
                minLength={3}
                maxLength={120}
                disabled={createCourseMutation.isPending}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="course-slug">Course URL Identifier (Slug)</Label>
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-primary" /> Auto-slugified
                </span>
              </div>
              <div className="flex rounded-md shadow-sm border border-input bg-card overflow-hidden focus-within:ring-2 focus-within:ring-ring">
                <span className="flex select-none items-center px-3 text-xs text-muted-foreground bg-muted border-r border-border font-mono">
                  /courses/
                </span>
                <input
                  id="course-slug"
                  type="text"
                  value={slug}
                  onChange={handleSlugChange}
                  required
                  placeholder="distributed-systems"
                  className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                  disabled={createCourseMutation.isPending}
                />
                <div className="flex items-center px-3">
                  {isSlugValid ? (
                    <Check className="h-4 w-4 text-emerald-600" />
                  ) : slug ? (
                    <AlertCircle className="h-4 w-4 text-destructive" />
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="course-category">Curriculum Category</Label>
              <Select
                value={category}
                onValueChange={(val) => setCategory(val as CourseCategory)}
                disabled={createCourseMutation.isPending}
              >
                <SelectTrigger id="course-category">
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ENGINEERING">Engineering</SelectItem>
                  <SelectItem value="DESIGN">Design</SelectItem>
                  <SelectItem value="BUSINESS">Business</SelectItem>
                  <SelectItem value="SCIENCE">Science</SelectItem>
                  <SelectItem value="HUMANITIES">Humanities</SelectItem>
                  <SelectItem value="OTHER">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isOwnerOrAdmin && eligibleInstructors.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="course-instructor">Lead Instructor</Label>
                <Select
                  value={instructorMembershipId}
                  onValueChange={setInstructorMembershipId}
                  disabled={createCourseMutation.isPending}
                >
                  <SelectTrigger id="course-instructor">
                    <SelectValue placeholder="Assign Instructor (Defaults to self)" />
                  </SelectTrigger>
                  <SelectContent>
                    {eligibleInstructors.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="course-desc">Course Overview / Description</Label>
              <textarea
                id="course-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of learning objectives, prerequisites, and curriculum scope..."
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                disabled={createCourseMutation.isPending}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="course-thumbnail">
                Cover Image / Thumbnail URL{' '}
                <span className="text-muted-foreground text-xs">(Optional)</span>
              </Label>
              <div className="relative">
                <Input
                  id="course-thumbnail"
                  type="url"
                  placeholder="https://images.unsplash.com/photo-..."
                  value={thumbnailUrl}
                  onChange={(e) => setThumbnailUrl(e.target.value)}
                  disabled={createCourseMutation.isPending}
                />
                <Globe className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>
          </CardContent>

          <CardFooter className="flex items-center justify-between border-t border-border/50 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
              disabled={createCourseMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createCourseMutation.isPending || !title || !isSlugValid}
            >
              {createCourseMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Course...
                </>
              ) : (
                'Create Draft Course'
              )}
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
