'use client';

import { Header } from '@/components/navigation/header';
import { MobileBottomNav } from '@/components/navigation/mobile-bottom-nav';
import { Sidebar } from '@/components/navigation/sidebar';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { useTenantProfile, useUserOrganizations } from '@/lib/tenancy-query';
import { hexToTenantThemeVars } from '@/lib/utils';
import { Home, RefreshCw, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import type * as React from 'react';

export default function TenantLayout({ children }: { children: React.ReactNode }) {
  const params = useParams();
  const pathname = usePathname();
  const tenantSlug = (params.tenantSlug as string) || '';

  const {
    data: tenant,
    isLoading: isTenantLoading,
    isError: isTenantError,
    error: tenantError,
    refetch: refetchTenant,
  } = useTenantProfile(tenantSlug);

  const { data: userOrgs, isLoading: isOrgsLoading } = useUserOrganizations();

  // Determine user's role in this tenant
  const currentMembership = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentMembership?.role || 'STUDENT';

  // 1. Loading State: Display skeleton shell
  if (isTenantLoading || isOrgsLoading) {
    return (
      <div className="flex h-dvh w-full bg-background">
        <div className="hidden md:flex w-64 flex-col border-r border-border p-4 space-y-4">
          <div className="flex items-center gap-2 pb-4 border-b border-border">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-5 w-32" />
          </div>
          <div className="space-y-2 pt-2">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-9 w-full rounded-md" />
            ))}
          </div>
        </div>
        <div className="flex-1 flex flex-col">
          <header className="h-16 border-b border-border flex items-center justify-between px-6">
            <Skeleton className="h-9 w-48" />
            <Skeleton className="h-9 w-9 rounded-full" />
          </header>
          <main className="flex-1 p-6 space-y-6">
            <Skeleton className="h-10 w-64" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-32 w-full rounded-xl" />
              ))}
            </div>
          </main>
        </div>
      </div>
    );
  }

  // 2. Error / Not Found / Access Denied State (Tenant Isolation Invariant)
  if (isTenantError || !tenant) {
    const isNotFoundOrForbidden =
      (tenantError instanceof ApiError &&
        (tenantError.code === 'ORGANIZATION_NOT_FOUND' ||
          tenantError.code === 'UNAUTHORIZED' ||
          tenantError.status === 404)) ||
      (typeof tenantError === 'object' &&
        tenantError !== null &&
        'status' in tenantError &&
        (tenantError as { status?: unknown }).status === 404);

    return (
      <div className="min-h-dvh flex items-center justify-center bg-gradient-to-b from-background to-secondary/30 p-4">
        <Card className="max-w-md w-full border-destructive/20 shadow-xl text-center p-6">
          <CardHeader className="space-y-3 items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <CardTitle className="text-2xl font-bold">Organization Unavailable</CardTitle>
            <CardDescription className="text-sm leading-relaxed">
              {isNotFoundOrForbidden
                ? 'This organization was not found, or your account does not have access to it.'
                : tenantError instanceof Error
                  ? tenantError.message
                  : 'An error occurred while loading this organization.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              variant="outline"
              onClick={() => refetchTenant()}
              className="w-full sm:w-auto gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
            <Button asChild className="w-full sm:w-auto gap-2">
              <Link href="/organizations">
                <Home className="h-4 w-4" />
                <span>Return to Organizations</span>
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  // 3. Success State: Interactive Modular Shell
  const isFocusMode =
    /\/courses\/[^/]+\/learn$/.test(pathname) || /\/quizzes\/[^/]+\/take\//.test(pathname);
  const tenantThemeStyle = hexToTenantThemeVars(tenant.primaryColor);

  return (
    <div
      style={tenantThemeStyle}
      className="flex h-dvh w-full bg-background overflow-hidden"
    >
      {/* Role-Aware Sidebar (hidden in theater/focus mode) */}
      {!isFocusMode && <Sidebar tenantSlug={tenantSlug} userRole={userRole} />}

      {/* Main Workspace Body */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Workspace Header with Tenant Switcher & User Profile */}
        <Header
          currentTenantSlug={tenantSlug}
          currentTenantName={tenant.name}
          userRole={userRole}
          isFocusMode={isFocusMode}
        />

        {/* Dynamic Page Content */}
        <main
          className={
            isFocusMode
              ? 'flex-1 overflow-y-auto p-4 md:p-6 bg-background'
              : 'flex-1 overflow-y-auto p-4 pb-24 md:p-8 md:pb-8 lg:p-10 lg:pb-10 bg-background'
          }
        >
          <div className={isFocusMode ? 'max-w-7xl mx-auto space-y-6' : 'max-w-6xl mx-auto space-y-8'}>
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Thumb-Zone Navigation */}
      <MobileBottomNav tenantSlug={tenantSlug} />
    </div>
  );
}
