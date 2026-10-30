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
import { Textarea } from '@/components/ui/textarea';
import {
  useTenantProfile,
  useUpdateOrganizationSettings,
  useUserOrganizations,
} from '@/lib/tenancy-query';
import {
  ORGANIZATION_TYPE_CONFIGS,
  ORGANIZATION_TYPES,
  type OrganizationFeatures,
  type OrganizationType,
  type OrganizationVisibility,
} from '@learnsphere/shared';
import {
  AlertCircle,
  BookOpen,
  Building,
  CheckCircle2,
  Compass,
  Copy,
  FileCheck2,
  FileQuestion,
  FolderDown,
  Globe,
  GraduationCap,
  ImageIcon,
  Languages,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Shield,
  Sliders,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English (US/UK)' },
  { value: 'es', label: 'Spanish (Español)' },
  { value: 'fr', label: 'French (Français)' },
  { value: 'de', label: 'German (Deutsch)' },
  { value: 'hi', label: 'Hindi (हिन्दी)' },
  { value: 'pt', label: 'Portuguese (Português)' },
  { value: 'ja', label: 'Japanese (日本語)' },
];

const DATE_FORMAT_OPTIONS = [
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (ISO 8601 — 2026-10-30)' },
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (UK/India — 30/10/2026)' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (US — 10/30/2026)' },
];

export default function TenantSettingsPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: tenant, isLoading, isError, error, refetch } = useTenantProfile(tenantSlug);
  const { data: userOrgs } = useUserOrganizations();
  const updateSettingsMutation = useUpdateOrganizationSettings(tenantSlug);

  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOwner = userRole === 'OWNER';

  // Form states
  const [name, setName] = React.useState('');
  const [organizationType, setOrganizationType] = React.useState<OrganizationType>('ONLINE_ACADEMY');
  const [logo, setLogo] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [primaryColor, setPrimaryColor] = React.useState('#2563eb');
  const [visibility, setVisibility] = React.useState<OrganizationVisibility>('PUBLIC');
  const [membershipPolicy, setMembershipPolicy] = React.useState<
    'INVITE_ONLY' | 'REQUEST_APPROVAL' | 'OPEN_JOIN'
  >('REQUEST_APPROVAL');
  const [defaultLanguage, setDefaultLanguage] = React.useState('en');
  const [timezone, setTimezone] = React.useState('UTC');
  const [dateFormat, setDateFormat] = React.useState('YYYY-MM-DD');

  // Feature states
  const [features, setFeatures] = React.useState<OrganizationFeatures>({
    quizzes: true,
    assignments: true,
    resources: true,
    selfEnrollment: true,
    progressTracking: true,
  });

  const [isCopied, setIsCopied] = React.useState(false);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Sync form with tenant data once loaded
  React.useEffect(() => {
    if (tenant) {
      setName(tenant.name);
      setOrganizationType(tenant.organizationType || 'ONLINE_ACADEMY');
      setLogo(tenant.logo || '');
      setDescription(tenant.description || '');
      setPrimaryColor(tenant.primaryColor || '#2563eb');
      setVisibility(tenant.visibility || (tenant.isDiscoverable ? 'PUBLIC' : 'PRIVATE'));
      setMembershipPolicy(tenant.membershipPolicy || 'REQUEST_APPROVAL');
      setDefaultLanguage(tenant.defaultLanguage || 'en');
      setTimezone(tenant.timezone || 'UTC');
      setDateFormat(tenant.dateFormat || 'YYYY-MM-DD');
      if (tenant.features) {
        setFeatures(tenant.features);
      }
    }
  }, [tenant]);

  const handleCopySlug = () => {
    if (tenant?.slug) {
      navigator.clipboard.writeText(tenant.slug);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleTypeChange = (newType: OrganizationType) => {
    setOrganizationType(newType);
    // If user changes type, offer option to apply default feature recommendation
    const cfg = ORGANIZATION_TYPE_CONFIGS[newType];
    if (cfg?.defaultFeatures) {
      setFeatures(cfg.defaultFeatures);
    }
  };

  const toggleFeature = (key: keyof OrganizationFeatures) => {
    if (!isOwner) return;
    setFeatures((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMessage(null);
    setErrorMessage(null);

    if (name.trim().length < 3) {
      setErrorMessage('Organization name must be at least 3 characters.');
      return;
    }

    try {
      await updateSettingsMutation.mutateAsync({
        name: name.trim(),
        organizationType,
        logo: logo.trim() ? logo.trim() : null,
        description: description.trim() ? description.trim() : null,
        primaryColor: primaryColor.trim() ? primaryColor.trim() : null,
        visibility,
        membershipPolicy,
        defaultLanguage,
        timezone,
        dateFormat,
        features,
      });
      setSuccessMessage('Organization configuration updated successfully.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update organization settings.',
      );
    }
  };

  // 1. Loading State
  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
        <Card className="border-border">
          <CardHeader className="space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72" />
          </CardHeader>
          <CardContent className="space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  // 2. Error State
  if (isError || !tenant) {
    return (
      <div className="max-w-4xl mx-auto py-12">
        <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
          <CardHeader className="space-y-2 items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
              <AlertCircle className="h-6 w-6" />
            </div>
            <CardTitle className="text-xl">Unable to Load Settings</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : 'Organization could not be loaded.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center">
            <Button variant="outline" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const currentTypeConfig = ORGANIZATION_TYPE_CONFIGS[organizationType];

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <Building className="h-7 w-7 text-primary" />
            <span>Organization Settings & Management</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure organization type, branding, localization, discoverability, and feature modules
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs bg-primary/10 text-primary border-primary/20">
            {tenant.status}
          </Badge>
          <Badge variant="secondary" className="text-xs uppercase font-medium">
            Your Role: {userRole}
          </Badge>
        </div>
      </div>

      {/* Role Notice (if not owner) */}
      {!isOwner && (
        <Card className="border-amber-500/30 bg-amber-500/5 p-4 flex items-start gap-3">
          <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold text-amber-800 dark:text-amber-300">View-Only Access</p>
            <p className="text-amber-700/90 dark:text-amber-400/90 mt-0.5">
              Only the organization <strong>Owner</strong> can modify workspace configuration and
              feature modules. You can view existing settings below.
            </p>
          </div>
        </Card>
      )}

      {/* Feedback Alerts */}
      {successMessage && (
        <Card className="border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <p className="text-sm font-medium text-emerald-800 dark:text-emerald-200">
            {successMessage}
          </p>
        </Card>
      )}

      {errorMessage && (
        <Card className="border-destructive/30 bg-destructive/10 p-4 flex items-center gap-3">
          <AlertCircle className="h-5 w-5 text-destructive shrink-0" />
          <p className="text-sm font-medium text-destructive">{errorMessage}</p>
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Profile & Organization Type */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              General Profile & Organization Type
            </CardTitle>
            <CardDescription>
              Set the organization type and branding. Types guide default labeling (courses, instructors, and learners).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Organization Type Selector */}
            <div className="space-y-2">
              <Label htmlFor="org-type" className="text-sm font-semibold">
                Organization Type
              </Label>
              <Select
                value={organizationType}
                onValueChange={(val) => handleTypeChange(val as OrganizationType)}
                disabled={!isOwner || updateSettingsMutation.isPending}
              >
                <SelectTrigger id="org-type" className="max-w-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ORGANIZATION_TYPES.map((typeKey) => {
                    const cfg = ORGANIZATION_TYPE_CONFIGS[typeKey];
                    return (
                      <SelectItem key={typeKey} value={typeKey}>
                        <span className="font-semibold">{cfg.label}</span>
                        <span className="text-xs text-muted-foreground ml-2">
                          ({cfg.studentLabel}s / {cfg.instructorLabel}s)
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              {currentTypeConfig && (
                <div className="p-3 rounded-lg bg-muted/40 border border-border text-xs space-y-1 max-w-xl">
                  <p className="font-medium text-foreground">{currentTypeConfig.description}</p>
                  <p className="text-muted-foreground">
                    Domain Terminology: <strong>{currentTypeConfig.instructorLabel}</strong> (Instructor), <strong>{currentTypeConfig.studentLabel}</strong> (Learner), <strong>{currentTypeConfig.courseLabel}</strong> (Course).
                  </p>
                </div>
              )}
            </div>

            {/* Organization Name */}
            <div className="space-y-2">
              <Label htmlFor="org-name" className="text-sm font-semibold">
                Organization Display Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="org-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Apex Learning Academy"
                disabled={!isOwner || updateSettingsMutation.isPending}
                required
                className="max-w-md"
              />
            </div>

            {/* Description / Summary */}
            <div className="space-y-2">
              <Label htmlFor="org-description" className="text-sm font-semibold">
                Organization Bio & Description
              </Label>
              <Textarea
                id="org-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary of educational programs, academy missions, or company training..."
                disabled={!isOwner || updateSettingsMutation.isPending}
                rows={3}
                maxLength={500}
                className="max-w-xl"
              />
              <p className="text-xs text-muted-foreground">
                Displayed in the public directory and organization profile ({description.length}/500).
              </p>
            </div>

            {/* Logo URL & Live Preview */}
            <div className="space-y-2">
              <Label htmlFor="org-logo" className="text-sm font-semibold">
                Organization Logo URL
              </Label>
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <Input
                  id="org-logo"
                  type="url"
                  value={logo}
                  onChange={(e) => setLogo(e.target.value)}
                  placeholder="https://example.com/logo.png"
                  disabled={!isOwner || updateSettingsMutation.isPending}
                  className="max-w-md"
                />

                {logo ? (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border bg-muted/40">
                    <img
                      src={logo}
                      alt="Logo preview"
                      className="h-7 w-7 object-contain rounded"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                    <span className="text-xs text-muted-foreground">Preview</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-dashed border-border text-muted-foreground text-xs">
                    <ImageIcon className="h-4 w-4" />
                    <span>No logo configured</span>
                  </div>
                )}
              </div>
            </div>

            {/* Primary Brand Color */}
            <div className="space-y-2">
              <Label htmlFor="org-primary-color" className="text-sm font-semibold">
                Brand Primary Accent Color
              </Label>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  disabled={!isOwner || updateSettingsMutation.isPending}
                  className="h-9 w-9 rounded-md border border-input cursor-pointer bg-transparent p-0.5"
                />
                <Input
                  id="org-primary-color"
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  placeholder="#2563eb"
                  maxLength={7}
                  disabled={!isOwner || updateSettingsMutation.isPending}
                  className="w-32 font-mono text-xs uppercase"
                />
                <span className="text-xs text-muted-foreground">
                  Applied to branding highlights and student certificates
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Localization & Regional Preferences */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Languages className="h-5 w-5 text-primary" />
              Localization & Regional Preferences
            </CardTitle>
            <CardDescription>
              Timezones, default language, and date display formats for reports, schedules, and lesson logs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Default Language */}
              <div className="space-y-2">
                <Label htmlFor="org-lang" className="text-sm font-semibold">
                  Default Language
                </Label>
                <Select
                  value={defaultLanguage}
                  onValueChange={setDefaultLanguage}
                  disabled={!isOwner || updateSettingsMutation.isPending}
                >
                  <SelectTrigger id="org-lang" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Timezone */}
              <div className="space-y-2">
                <Label htmlFor="org-timezone" className="text-sm font-semibold">
                  Default Timezone
                </Label>
                <Select
                  value={timezone}
                  onValueChange={setTimezone}
                  disabled={!isOwner || updateSettingsMutation.isPending}
                >
                  <SelectTrigger id="org-timezone" className="h-9 text-xs font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONE_OPTIONS.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Date Format */}
              <div className="space-y-2">
                <Label htmlFor="org-date-format" className="text-sm font-semibold">
                  Date Format
                </Label>
                <Select
                  value={dateFormat}
                  onValueChange={setDateFormat}
                  disabled={!isOwner || updateSettingsMutation.isPending}
                >
                  <SelectTrigger id="org-date-format" className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DATE_FORMAT_OPTIONS.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Access, Visibility & Joining Policies */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Compass className="h-5 w-5 text-primary" />
              Visibility & Joining Policies
            </CardTitle>
            <CardDescription>
              Govern how learners discover this workspace and how new members join.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Visibility Mode */}
            <div className="space-y-2">
              <Label htmlFor="org-visibility" className="text-sm font-semibold">
                Directory Visibility Mode
              </Label>
              <Select
                value={visibility}
                onValueChange={(val) => setVisibility(val as OrganizationVisibility)}
                disabled={!isOwner || updateSettingsMutation.isPending}
              >
                <SelectTrigger id="org-visibility" className="max-w-md h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PUBLIC">
                    Public (Listed in Public Directory & Searchable)
                  </SelectItem>
                  <SelectItem value="UNLISTED">
                    Unlisted (Hidden from directory search, accessible via direct link)
                  </SelectItem>
                  <SelectItem value="PRIVATE">
                    Private (Completely hidden, invite or membership required)
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {visibility === 'PUBLIC' &&
                  'Any authenticated user can find this organization in the platform directory.'}
                {visibility === 'UNLISTED' &&
                  'Hidden from directory search, but prospective members with the link can view the public profile.'}
                {visibility === 'PRIVATE' &&
                  'Completely hidden. Unenrolled users attempting to view the profile receive 404 Not Found.'}
              </p>
            </div>

            {/* Joining Policy */}
            <div className="space-y-2">
              <Label htmlFor="membership-policy" className="text-sm font-semibold">
                Membership Joining Policy
              </Label>
              <Select
                value={membershipPolicy}
                onValueChange={(val) =>
                  setMembershipPolicy(val as 'INVITE_ONLY' | 'REQUEST_APPROVAL' | 'OPEN_JOIN')
                }
                disabled={!isOwner || updateSettingsMutation.isPending}
              >
                <SelectTrigger id="membership-policy" className="max-w-md h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="REQUEST_APPROVAL">
                    Request Approval (Admins review and approve applicant requests)
                  </SelectItem>
                  <SelectItem value="OPEN_JOIN">
                    Open Join (Self-service join immediately as learner)
                  </SelectItem>
                  <SelectItem value="INVITE_ONLY">
                    Invite Only (Restricted to tokenized invitations)
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {membershipPolicy === 'REQUEST_APPROVAL' &&
                  'Applicants submit requests with optional messages. Owners and Admins review and assign roles in the approval queue.'}
                {membershipPolicy === 'OPEN_JOIN' &&
                  'Any user can join immediately without waiting for administrator review.'}
                {membershipPolicy === 'INVITE_ONLY' &&
                  'Self-service join requests are blocked. Invitations must be generated directly by an administrator.'}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Configurable Feature Modules */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Sliders className="h-5 w-5 text-primary" />
              Configurable Educational Modules
            </CardTitle>
            <CardDescription>
              Toggle optional learning modules for this organization. Disabled features are enforced across both backend API routes and client menus.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Core Non-disableable Notice */}
            <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 flex items-start gap-3">
              <Shield className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold text-primary">Core Modules (Non-Disableable)</p>
                <p className="text-muted-foreground mt-0.5">
                  Tenant Isolation, Multi-Tenant Auth, User Accounts, Course Management, and Member Rosters are architectural invariants and always active.
                </p>
              </div>
            </div>

            {/* Feature Toggle 1: Quizzes */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <FileQuestion className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Quiz Engine & Online Evaluations</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enables MCQ questions, timed attempts, and instant server-side grading.
                </p>
              </div>
              <input
                type="checkbox"
                checked={features.quizzes}
                onChange={() => toggleFeature('quizzes')}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>

            {/* Feature Toggle 2: Assignments */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Assignments & Rubrics</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Enables student file submissions, grading queues, and rubric-based evaluations.
                </p>
              </div>
              <input
                type="checkbox"
                checked={features.assignments}
                onChange={() => toggleFeature('assignments')}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>

            {/* Feature Toggle 3: Downloadable Resources */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <FolderDown className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Lesson Resources & Attachments</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Allows instructors to attach downloadable PDFs, documents, and reference files to lessons.
                </p>
              </div>
              <input
                type="checkbox"
                checked={features.resources}
                onChange={() => toggleFeature('resources')}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>

            {/* Feature Toggle 4: Open Self-Enrollment */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Learner Self-Enrollment</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  When enabled, active learners can self-enroll into published courses. When disabled, courses can only be assigned by teachers/admins.
                </p>
              </div>
              <input
                type="checkbox"
                checked={features.selfEnrollment}
                onChange={() => toggleFeature('selfEnrollment')}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>

            {/* Feature Toggle 5: Progress Tracking */}
            <div className="flex items-center justify-between p-3.5 rounded-lg border border-border bg-card">
              <div className="space-y-0.5 max-w-lg">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">Granular Progress Tracking</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Tracks lesson completion percentages and learning histories across courses.
                </p>
              </div>
              <input
                type="checkbox"
                checked={features.progressTracking}
                onChange={() => toggleFeature('progressTracking')}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
            </div>
          </CardContent>

          {isOwner && (
            <CardFooter className="border-t border-border pt-4 flex justify-end">
              <Button
                type="submit"
                disabled={updateSettingsMutation.isPending}
                className="gap-2 min-w-[150px]"
              >
                {updateSettingsMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving Changes...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save All Settings
                  </>
                )}
              </Button>
            </CardFooter>
          )}
        </Card>
      </form>

      {/* Tenancy Technical Parameters (Immutable) */}
      <Card className="border-border shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-bold flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Tenancy Boundary Parameters
          </CardTitle>
          <CardDescription>
            Permanent architectural parameters used for database isolation and route scoping.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {/* Slug */}
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Workspace URL Slug
              </span>
              <div className="flex items-center justify-between gap-2">
                <code className="text-xs font-mono font-bold text-foreground">
                  /t/{tenant.slug}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCopySlug}
                  className="h-7 px-2 text-xs gap-1"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {isCopied ? 'Copied!' : 'Copy'}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Permanent Day-1 multi-tenancy identifier.
              </p>
            </div>

            {/* Tenant ID */}
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1.5">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Internal Tenant ID
              </span>
              <code className="text-xs font-mono font-medium text-foreground block truncate">
                {tenant.id}
              </code>
              <p className="text-[11px] text-muted-foreground">
                Composite foreign key scope for all courses, enrollments, and quiz attempts.
              </p>
            </div>

            {/* Provisioned Date */}
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Provisioned At
              </span>
              <span className="text-xs text-foreground font-medium">
                {new Date(tenant.createdAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </span>
            </div>

            {/* Lifecycle Status */}
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Tenant Lifecycle Status
              </span>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-bold text-foreground">{tenant.status}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
