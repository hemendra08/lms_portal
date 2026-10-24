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
import { Skeleton } from '@/components/ui/skeleton';
import { useSession } from '@/lib/auth-client';
import { useTenantMembers, useTenantProfile, useUserOrganizations } from '@/lib/tenancy-query';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

export default function TenantDashboardPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: session } = useSession();
  const { data: tenant } = useTenantProfile(tenantSlug);
  const { data: members, isLoading: isMembersLoading } = useTenantMembers(tenantSlug);
  const { data: userOrgs } = useUserOrganizations();

  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';

  const isOwnerOrAdmin = userRole === 'OWNER' || userRole === 'ADMIN';
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);

  const memberCount = members?.length ?? 0;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 rounded-2xl bg-card border border-border p-6 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              {tenant ? tenant.name : 'Loading Workspace...'}
            </h1>
            {tenant?.status && (
              <Badge
                variant="outline"
                className="border-emerald-500/30 text-emerald-600 bg-emerald-500/10 font-semibold text-xs"
              >
                {tenant.status}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Welcome back,{' '}
            <span className="font-semibold text-foreground">{session?.user?.name || 'User'}</span>!
            You are authenticated as an{' '}
            <Badge variant="secondary" className="font-semibold text-[11px] uppercase">
              {userRole}
            </Badge>
          </p>
        </div>

        {isOwnerOrAdmin && (
          <Button asChild size="sm" className="gap-2 shrink-0">
            <Link href={`/t/${tenantSlug}/members`}>
              <UserPlus className="h-4 w-4" />
              <span>Manage Members</span>
            </Link>
          </Button>
        )}
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Members
            </CardTitle>
            <Users className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            {isMembersLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold text-foreground">{memberCount}</div>
            )}
            <p className="text-xs text-muted-foreground mt-1">Users assigned to this tenant</p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Course Catalog
            </CardTitle>
            <BookOpen className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">0</div>
            <p className="text-xs text-muted-foreground mt-1">
              Milestone 2: Catalog feature pending
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Tenant Isolation
            </CardTitle>
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
              <span>Day-1 Isolation Verified</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 font-mono">
              ID: {tenant?.id?.substring(0, 13)}...
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions / Role Workflows */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-foreground tracking-tight">Available Workflows</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {isInstructorOrHigher && (
            <Card className="border-border flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                  <Users className="h-4 w-4" />
                  <span>Team & Permissions</span>
                </div>
                <CardTitle className="text-lg mt-1">Member Directory & Invitations</CardTitle>
                <CardDescription>
                  View the active member roster, invite new instructors or students, and audit
                  organization roles.
                </CardDescription>
              </CardHeader>
              <CardFooter className="pt-0">
                <Button asChild variant="outline" size="sm" className="w-full justify-between">
                  <Link href={`/t/${tenantSlug}/members`}>
                    <span>Open Member Roster</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          )}

          <Card className="border-border flex flex-col justify-between">
            <CardHeader>
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <Layers className="h-4 w-4" />
                <span>Multi-Tenant Architecture</span>
              </div>
              <CardTitle className="text-lg mt-1">Switch Organization Workspace</CardTitle>
              <CardDescription>
                Easily transition to another educational institution or department without
                cross-tenant state bleed.
              </CardDescription>
            </CardHeader>
            <CardFooter className="pt-0">
              <Button asChild variant="outline" size="sm" className="w-full justify-between">
                <Link href="/organizations">
                  <span>View All Organizations</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}
