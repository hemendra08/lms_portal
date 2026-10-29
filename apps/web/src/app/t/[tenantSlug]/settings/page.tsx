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
  AlertCircle,
  Building,
  CheckCircle2,
  Compass,
  Copy,
  Globe,
  ImageIcon,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Shield,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';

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
  const [logo, setLogo] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isDiscoverable, setIsDiscoverable] = React.useState(true);
  const [membershipPolicy, setMembershipPolicy] = React.useState<
    'INVITE_ONLY' | 'REQUEST_APPROVAL' | 'OPEN_JOIN'
  >('REQUEST_APPROVAL');

  const [isCopied, setIsCopied] = React.useState(false);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Sync form with tenant data once loaded
  React.useEffect(() => {
    if (tenant) {
      setName(tenant.name);
      setLogo(tenant.logo || '');
      setDescription(tenant.description || '');
      setIsDiscoverable(tenant.isDiscoverable ?? true);
      setMembershipPolicy(tenant.membershipPolicy || 'REQUEST_APPROVAL');
    }
  }, [tenant]);

  const handleCopySlug = () => {
    if (tenant?.slug) {
      navigator.clipboard.writeText(tenant.slug);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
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
        logo: logo.trim() ? logo.trim() : null,
        description: description.trim() ? description.trim() : null,
        isDiscoverable,
        membershipPolicy,
      });
      setSuccessMessage('Organization settings updated successfully.');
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

  return (
    <div className="space-y-8 max-w-4xl mx-auto pb-12">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <Building className="h-7 w-7 text-primary" />
            <span>Organization Settings</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure tenant branding, discoverability, and public joining policies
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
              Only the organization <strong>Owner</strong> can modify branding and workspace settings.
              You can view existing configurations below.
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

      {/* General Settings & Branding Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Globe className="h-5 w-5 text-primary" />
              General Information & Branding
            </CardTitle>
            <CardDescription>
              Public organization name, bio, and visual identity displayed in directories and learner portals.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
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
                placeholder="Brief summary of your educational programs, missions, or academy..."
                disabled={!isOwner || updateSettingsMutation.isPending}
                rows={3}
                maxLength={500}
                className="max-w-xl"
              />
              <p className="text-xs text-muted-foreground">
                Displayed in the Public Organization Directory to prospective learners ({description.length}/500).
              </p>
            </div>

            {/* Logo URL */}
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

                {/* Live Logo Preview */}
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
          </CardContent>
        </Card>

        {/* Discoverability & Membership Policies Card */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg font-bold flex items-center gap-2">
              <Compass className="h-5 w-5 text-primary" />
              Discoverability & Joining Policies
            </CardTitle>
            <CardDescription>
              Control whether your organization appears in the public platform directory and how prospective members can join.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* Discoverability Toggle */}
            <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-muted/20">
              <div className="space-y-0.5 max-w-lg">
                <Label htmlFor="discoverable-toggle" className="font-semibold text-sm cursor-pointer">
                  Public Directory Discoverability
                </Label>
                <p className="text-xs text-muted-foreground">
                  When enabled, registered users can search for this organization by name and view its public bio in the Workspaces Hub.
                </p>
              </div>
              <input
                id="discoverable-toggle"
                type="checkbox"
                checked={isDiscoverable}
                onChange={(e) => setIsDiscoverable(e.target.checked)}
                disabled={!isOwner || updateSettingsMutation.isPending}
                className="h-5 w-5 rounded border-input text-primary focus:ring-primary cursor-pointer"
              />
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
                    Request Approval (Default — Admins review and approve join requests)
                  </SelectItem>
                  <SelectItem value="INVITE_ONLY">
                    Invite Only (Restricted — Only invited users via token can join)
                  </SelectItem>
                  <SelectItem value="OPEN_JOIN">
                    Open Join (Self-Service — Any authenticated user can join immediately)
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {membershipPolicy === 'REQUEST_APPROVAL' &&
                  'Applicants submit join requests with an optional message. Owners and Admins review and assign roles.'}
                {membershipPolicy === 'INVITE_ONLY' &&
                  'Organization is locked. Users cannot request to join from discovery; invitations must be issued directly.'}
                {membershipPolicy === 'OPEN_JOIN' &&
                  'Any authenticated user can join immediately as a student without waiting for administrator review.'}
              </p>
            </div>
          </CardContent>

          {isOwner && (
            <CardFooter className="border-t border-border pt-4 flex justify-end">
              <Button
                type="submit"
                disabled={updateSettingsMutation.isPending}
                className="gap-2 min-w-[140px]"
              >
                {updateSettingsMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Settings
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
            Architectural identifiers used for server-side isolation, URL routing, and database scoping.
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
                Slugs are permanent Day-1 multi-tenancy invariants and cannot be altered.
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

            {/* Created At */}
            <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
                Provisioned At
              </span>
              <span className="text-xs text-foreground font-medium">
                {new Date(tenant.createdAt).toLocaleDateString(undefined, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>

            {/* Status */}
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
