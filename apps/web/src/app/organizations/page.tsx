'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { signOut, useSession } from '@/lib/auth-client';
import { useUserOrganizations } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  GraduationCap,
  LogOut,
  PlusCircle,
  RefreshCw,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

export default function OrganizationsPage() {
  const router = useRouter();
  const { data: session, isPending: isSessionPending } = useSession();
  const { data: organizations, isLoading, isError, error, refetch } = useUserOrganizations();

  // If session is checked and user is not authenticated, redirect to login
  React.useEffect(() => {
    if (!isSessionPending && !session?.user) {
      router.push('/login');
    }
  }, [isSessionPending, session, router]);

  const handleSignOut = async () => {
    await signOut();
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border bg-card/80 px-6 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-foreground">LearnSphere</h1>
            <p className="text-[10px] text-muted-foreground uppercase font-medium">
              Workspaces Hub
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" asChild className="hidden sm:inline-flex gap-2">
            <Link href="/profile">
              <User className="h-4 w-4 text-muted-foreground" />
              <span>Profile</span>
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleSignOut}
            className="gap-2 text-destructive hover:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        </div>
      </header>

      {/* Main Hub Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 md:p-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              Select Your Organization
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Choose an active workspace or set up a new educational tenant
            </p>
          </div>

          <Button asChild className="gap-2 shrink-0">
            <Link href="/organizations/new">
              <PlusCircle className="h-4 w-4" />
              <span>Create Organization</span>
            </Link>
          </Button>
        </div>

        {/* 1. Loading State */}
        {isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="border-border">
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-10 w-10 rounded-lg" />
                    <Skeleton className="h-5 w-16 rounded-full" />
                  </div>
                  <Skeleton className="h-6 w-3/4 mt-2" />
                  <Skeleton className="h-4 w-1/2" />
                </CardHeader>
                <CardFooter className="pt-2">
                  <Skeleton className="h-9 w-full rounded-md" />
                </CardFooter>
              </Card>
            ))}
          </div>
        )}

        {/* 2. Error State */}
        {!isLoading && isError && (
          <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
            <CardHeader className="space-y-2 items-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="h-6 w-6" />
              </div>
              <CardTitle className="text-xl">Failed to Load Organizations</CardTitle>
              <CardDescription>
                {error instanceof Error
                  ? error.message
                  : 'Unable to connect to the organization directory'}
              </CardDescription>
            </CardHeader>
            <CardFooter className="justify-center pt-2">
              <Button onClick={() => refetch()} variant="outline" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                <span>Try Again</span>
              </Button>
            </CardFooter>
          </Card>
        )}

        {/* 3. Empty State */}
        {!isLoading && !isError && organizations && organizations.length === 0 && (
          <Card className="border-dashed border-2 border-border text-center p-10">
            <CardHeader className="space-y-3 items-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Building2 className="h-7 w-7" />
              </div>
              <CardTitle className="text-xl font-bold">No Organizations Found</CardTitle>
              <CardDescription className="max-w-md mx-auto">
                You are not currently enrolled in or managing any organizations. Create your first
                institution or workspace to get started.
              </CardDescription>
            </CardHeader>
            <CardFooter className="justify-center pt-2">
              <Button asChild size="lg" className="gap-2">
                <Link href="/organizations/new">
                  <PlusCircle className="h-4 w-4" />
                  <span>Create Your First Organization</span>
                </Link>
              </Button>
            </CardFooter>
          </Card>
        )}

        {/* 4. Success State: Populated Grid */}
        {!isLoading && !isError && organizations && organizations.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {organizations.map((org) => (
              <Card
                key={org.organizationId}
                className="group border-border hover:border-primary/50 transition-all hover:shadow-md flex flex-col justify-between"
              >
                <CardHeader className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary font-bold text-lg border border-primary/20">
                      {org.organizationName.substring(0, 1).toUpperCase()}
                    </div>
                    <Badge
                      variant={org.role === 'OWNER' ? 'default' : 'secondary'}
                      className="text-[11px] font-semibold uppercase"
                    >
                      {org.role}
                    </Badge>
                  </div>
                  <div>
                    <CardTitle className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                      {org.organizationName}
                    </CardTitle>
                    <CardDescription className="font-mono text-xs text-muted-foreground mt-0.5">
                      /t/{org.organizationSlug}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardFooter className="border-t border-border/50 pt-4">
                  <Button asChild className="w-full justify-between" size="sm">
                    <Link href={`/t/${org.organizationSlug}/dashboard`}>
                      <span>Enter Workspace</span>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
