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
import { Textarea } from '@/components/ui/textarea';
import { ApiError } from '@/lib/api-client';
import { useCreateOrganization } from '@/lib/tenancy-query';
import {
  ORGANIZATION_TYPE_CONFIGS,
  ORGANIZATION_TYPES,
  type OrganizationType,
  RESERVED_SLUGS,
} from '@learnsphere/shared';
import { AlertCircle, ArrowLeft, Building2, Check, Globe, Loader2, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function NewOrganizationPage() {
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [organizationType, setOrganizationType] = React.useState<OrganizationType>('ONLINE_ACADEMY');
  const [description, setDescription] = React.useState('');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = React.useState(false);
  const [logo, setLogo] = React.useState('');
  const [clientError, setClientError] = React.useState<string | null>(null);

  const createOrgMutation = useCreateOrganization();

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setName(val);
    if (!isSlugManuallyEdited) {
      setSlug(slugify(val));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSlugManuallyEdited(true);
    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  };

  const isReserved = RESERVED_SLUGS.includes(slug as (typeof RESERVED_SLUGS)[number]);
  const isSlugValid = slug.length >= 3 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !isReserved;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setClientError(null);

    if (name.trim().length < 3) {
      setClientError('Organization name must be at least 3 characters.');
      return;
    }

    if (!isSlugValid) {
      if (isReserved) {
        setClientError(`The slug "${slug}" is reserved for system use. Please choose another.`);
      } else {
        setClientError(
          'Slug must be at least 3 characters long and contain only lowercase letters, numbers, and hyphens.',
        );
      }
      return;
    }

    try {
      const newOrg = await createOrgMutation.mutateAsync({
        name: name.trim(),
        slug: slug.trim(),
        organizationType,
        description: description.trim() ? description.trim() : undefined,
        logo: logo.trim() ? logo.trim() : undefined,
      });

      router.push(`/t/${newOrg.slug}/dashboard`);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setClientError(err.message);
      } else {
        setClientError(err instanceof Error ? err.message : 'Failed to create organization');
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/30 p-4 md:p-8">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild className="gap-2">
            <Link href="/organizations">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Organizations</span>
            </Link>
          </Button>
        </div>

        <Card className="shadow-lg border-border">
          <CardHeader className="space-y-1">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground mb-2">
              <Building2 className="h-6 w-6" />
            </div>
            <CardTitle className="text-2xl font-bold">Create New Organization</CardTitle>
            <CardDescription>
              Set up an isolated multi-tenant workspace for your institution, company, or academy
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {clientError && (
                <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{clientError}</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="org-type">Organization Type</Label>
                <Select
                  value={organizationType}
                  onValueChange={(val) => setOrganizationType(val as OrganizationType)}
                  disabled={createOrgMutation.isPending}
                >
                  <SelectTrigger id="org-type" className="w-full">
                    <SelectValue placeholder="Select type" />
                  </SelectTrigger>
                  <SelectContent>
                    {ORGANIZATION_TYPES.map((typeKey) => {
                      const cfg = ORGANIZATION_TYPE_CONFIGS[typeKey];
                      return (
                        <SelectItem key={typeKey} value={typeKey}>
                          <span className="font-medium">{cfg.label}</span>
                          <span className="text-muted-foreground text-xs ml-2">
                            ({cfg.studentLabel}s / {cfg.instructorLabel}s)
                          </span>
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {ORGANIZATION_TYPE_CONFIGS[organizationType]?.description}
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="org-name">Organization Name</Label>
                <Input
                  id="org-name"
                  type="text"
                  placeholder="e.g. Acme Tech Institute"
                  value={name}
                  onChange={handleNameChange}
                  required
                  minLength={3}
                  maxLength={100}
                  disabled={createOrgMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="org-slug">Workspace URL Identifier (Slug)</Label>
                  <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-primary" /> Auto-generated
                  </span>
                </div>
                <div className="flex rounded-md shadow-sm border border-input bg-card overflow-hidden focus-within:ring-2 focus-within:ring-ring">
                  <span className="flex select-none items-center px-3 text-xs text-muted-foreground bg-muted border-r border-border font-mono">
                    /t/
                  </span>
                  <input
                    id="org-slug"
                    type="text"
                    value={slug}
                    onChange={handleSlugChange}
                    required
                    placeholder="acme-tech"
                    className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                    disabled={createOrgMutation.isPending}
                  />
                  <div className="flex items-center px-3">
                    {isSlugValid ? (
                      <Check className="h-4 w-4 text-emerald-600" />
                    ) : slug ? (
                      <AlertCircle className="h-4 w-4 text-destructive" />
                    ) : null}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Your team will access the workspace at:{' '}
                  <span className="font-mono font-medium text-foreground">
                    https://learnsphere.app/t/{slug || 'your-slug'}
                  </span>
                </p>
                {isReserved && (
                  <p className="text-xs text-destructive font-medium">
                    This slug is a reserved system keyword. Please pick a different one.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="org-desc">
                  Description / Bio{' '}
                  <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
                </Label>
                <Textarea
                  id="org-desc"
                  placeholder="Tell learners about your organization, mission, and programs..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={500}
                  rows={2}
                  disabled={createOrgMutation.isPending}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="org-logo">
                  Organization Logo URL{' '}
                  <span className="text-muted-foreground text-xs font-normal">(Optional)</span>
                </Label>
                <div className="relative">
                  <Input
                    id="org-logo"
                    type="url"
                    placeholder="https://example.com/logo.png"
                    value={logo}
                    onChange={(e) => setLogo(e.target.value)}
                    disabled={createOrgMutation.isPending}
                  />
                  <Globe className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => router.back()}
                disabled={createOrgMutation.isPending}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createOrgMutation.isPending || !name || !isSlugValid}
                className="w-full sm:w-auto min-w-[140px]"
              >
                {createOrgMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  'Launch Workspace'
                )}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
