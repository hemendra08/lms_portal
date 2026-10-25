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
import { Skeleton } from '@/components/ui/skeleton';
import { useTenantProfile, useUpdateOrganizationSettings, useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  Building,
  CheckCircle2,
  Copy,
  Globe,
  ImageIcon,
  Info,
  Loader2,
  Lock,
  RefreshCw,
  Save,
  Shield,
  ShieldAlert,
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
  const [isCopied, setIsCopied] = React.useState(false);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Sync form with tenant data once loaded
  React.useEffect(() => {
    if (tenant) {
      setName(tenant.name);
      setLogo(tenant.logo || '');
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
          <CardHeader>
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
        <Card className="border-destructive/20 bg-destructive/5 text-center p-8">
          <CardHeader className="items-center pb-2">
            <AlertCircle className="h-10 w-10 text-destructive mb-2" />
            <CardTitle className="text-lg">Failed to Load Organization Settings</CardTitle>
            <CardDescription>
              {error instanceof Error ? error.message : 'Unable to retrieve workspace metadata.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={() => refetch()} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2.5">
            <Building className="h-7 w-7 text-primary" />
            Organization Settings
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your workspace identity, branding, and immutable tenancy parameters.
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
              Only the organization <strong>Owner</strong> can modify branding and workspace settings. You can view existing configurations below.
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
          <p className="text-sm font-medium text-destructive">
            {errorMessage}
          </p>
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
              Public organization name and visual identity displayed across dashboards, course certificates, and learner portals.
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
              <p className="text-xs text-muted-foreground">
                Appears on the app header, notifications, and student enrollments.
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
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ImageIcon className="h-4 w-4" />
                    <span>No logo configured</span>
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Provide a secure HTTPS image URL (PNG, SVG, or WebP). Recommended size: 256x256.
              </p>
            </div>
          </CardContent>

          {isOwner && (
            <CardFooter className="border-t border-border/60 bg-muted/10 py-4 flex justify-between items-center">
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Info className="h-3.5 w-3.5 text-primary" />
                Changes take effect across the entire tenant workspace immediately.
              </p>
              <Button type="submit" disabled={updateSettingsMutation.isPending} className="gap-2 shadow-sm">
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
                Lifecycle State
              </span>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold text-foreground">{tenant.status}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Danger Zone */}
      {isOwner && (
        <Card className="border-destructive/30 bg-destructive/5 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold text-destructive flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" />
              Danger Zone
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Destructive actions for this organization workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg border border-destructive/20 bg-background">
              <div>
                <p className="text-sm font-semibold text-foreground">Archive Workspace</p>
                <p className="text-xs text-muted-foreground">
                  Prevent new student enrollments and lock editing across all courses.
                </p>
              </div>
              <Button variant="outline" size="sm" className="text-destructive border-destructive/40 hover:bg-destructive/10 shrink-0">
                Archive Workspace
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
