'use client';

import { BulkImportMembersDialog } from '@/components/members/bulk-import-members-dialog';
import { InviteMemberDialog } from '@/components/members/invite-member-dialog';
import { MembershipRequestsTab } from '@/components/members/membership-requests-tab';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import {
  useTenantMembers,
  useTenantMembershipRequests,
  useUpdateMemberRole,
  useUserOrganizations,
} from '@/lib/tenancy-query';
import { AlertCircle, Clock, Download, Filter, Loader2, Lock, RefreshCw, Search, Users } from 'lucide-react';
import { useParams } from 'next/navigation';
import * as React from 'react';

export default function MembersPage() {
  const params = useParams();
  const tenantSlug = (params.tenantSlug as string) || '';

  const { data: members, isLoading, isError, error, refetch } = useTenantMembers(tenantSlug);
  const { data: userOrgs } = useUserOrganizations();

  const currentOrg = userOrgs?.find((org) => org.organizationSlug === tenantSlug);
  const userRole = currentOrg?.role || 'STUDENT';
  const isOwner = userRole === 'OWNER';
  const isOwnerOrAdmin = userRole === 'OWNER' || userRole === 'ADMIN';

  const { data: pendingRequests } = useTenantMembershipRequests(tenantSlug, 'PENDING', {
    enabled: isOwnerOrAdmin,
  });

  const [activeTab, setActiveTab] = React.useState<'roster' | 'requests'>('roster');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<string>('ALL');

  const { data: session } = useSession();
  const updateMemberRole = useUpdateMemberRole(tenantSlug);
  const [updatingMemberId, setUpdatingMemberId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  const handleRoleChange = async (memberId: string, newRole: 'STUDENT' | 'INSTRUCTOR' | 'ADMIN') => {
    try {
      setActionError(null);
      setUpdatingMemberId(memberId);
      await updateMemberRole.mutateAsync({ memberId, role: newRole });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to update member role';
      setActionError(message);
    } finally {
      setUpdatingMemberId(null);
    }
  };

  // Filter members based on search query and role filter
  const filteredMembers = React.useMemo(() => {
    if (!members) return [];
    return members.filter((member) => {
      const matchesSearch =
        member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        member.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesRole = roleFilter === 'ALL' || member.role === roleFilter;
      return matchesSearch && matchesRole;
    });
  }, [members, searchQuery, roleFilter]);

  const getRoleBadgeVariant = (role: string) => {
    switch (role) {
      case 'OWNER':
        return 'default';
      case 'ADMIN':
        return 'secondary';
      case 'INSTRUCTOR':
        return 'warning';
      default:
        return 'outline';
    }
  };

  const pendingCount = pendingRequests?.length || 0;

  return (
    <div className="space-y-6">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Workspace Members</h1>
            {members && (
              <Badge variant="outline" className="font-semibold text-xs">
                {members.length} {members.length === 1 ? 'Member' : 'Members'}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage members, roles, invitations, and join requests in this organization
          </p>
        </div>

        {isOwnerOrAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="gap-2"
              asChild
            >
              <a href={`/api/v1/t/${tenantSlug}/members/export`} download>
                <Download className="h-4 w-4" />
                Export CSV
              </a>
            </Button>
            <BulkImportMembersDialog tenantSlug={tenantSlug} isOwner={isOwner} />
            <InviteMemberDialog tenantSlug={tenantSlug} />
          </div>
        )}
      </div>

      {/* Primary Tab Bar (Active Roster vs Pending Requests) */}
      {isOwnerOrAdmin && (
        <div className="flex items-center gap-2 border-b border-border pb-1">
          <button
            type="button"
            onClick={() => setActiveTab('roster')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors border-b-2 -mb-[6px] ${
              activeTab === 'roster'
                ? 'border-primary text-primary bg-card/50'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Active Roster</span>
            {members && (
              <span className="ml-1 rounded-full bg-secondary px-2 py-0.5 text-xs font-mono">
                {members.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-t-lg transition-colors border-b-2 -mb-[6px] ${
              activeTab === 'requests'
                ? 'border-primary text-primary bg-card/50'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Clock className="h-4 w-4" />
            <span>Membership Requests</span>
            {pendingCount > 0 && (
              <Badge className="ml-1 bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 text-xs px-1.5 py-0">
                {pendingCount}
              </Badge>
            )}
          </button>
        </div>
      )}

      {/* TAB CONTENT */}
      {activeTab === 'requests' && isOwnerOrAdmin ? (
        <MembershipRequestsTab tenantSlug={tenantSlug} isOwner={isOwner} />
      ) : (
        /* ROSTER TAB */
        <>
          {/* 1. Loading State */}
          {isLoading && (
            <Card className="border-border">
              <CardHeader className="space-y-2 pb-4">
                <Skeleton className="h-6 w-48" />
                <Skeleton className="h-4 w-72" />
              </CardHeader>
              <CardContent className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-3 border-b border-border/50"
                  >
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="space-y-1">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-48" />
                      </div>
                    </div>
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* 2. Forbidden / Access Denied */}
          {!isLoading && isError && error instanceof ApiError && error.code === 'FORBIDDEN' && (
            <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
              <CardHeader className="space-y-2 items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <Lock className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl">Access Restricted</CardTitle>
                <CardDescription className="max-w-md mx-auto">
                  You do not have permission to inspect the member directory. Only Instructors,
                  Admins, and Owners have roster inspection access.
                </CardDescription>
              </CardHeader>
            </Card>
          )}

          {/* 3. General Error */}
          {!isLoading && isError && !(error instanceof ApiError && error.code === 'FORBIDDEN') && (
            <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
              <CardHeader className="space-y-2 items-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <CardTitle className="text-xl">Unable to Load Members</CardTitle>
                <CardDescription>
                  {error instanceof Error ? error.message : 'Unknown error'}
                </CardDescription>
              </CardHeader>
              <div className="flex justify-center pt-2">
                <Button variant="outline" onClick={() => refetch()} className="gap-2">
                  <RefreshCw className="h-4 w-4" />
                  <span>Retry</span>
                </Button>
              </div>
            </Card>
          )}

          {/* 4. Populated Members View */}
          {!isLoading && !isError && members && (
            <Card className="border-border">
              {/* Action Error Banner */}
              {actionError && (
                <div className="mx-4 mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md flex items-center justify-between text-destructive text-xs">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{actionError}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-destructive hover:bg-destructive/20"
                    onClick={() => setActionError(null)}
                  >
                    Dismiss
                  </Button>
                </div>
              )}

              {/* Controls: Search and Role Filter */}
              <div className="p-4 border-b border-border flex flex-col sm:flex-row gap-3 items-center justify-between">
                <div className="relative w-full sm:w-72">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search by name or email..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 h-9 text-sm"
                    aria-label="Search members by name or email"
                  />
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Filter className="h-4 w-4 text-muted-foreground" />
                  <Select value={roleFilter} onValueChange={setRoleFilter}>
                    <SelectTrigger className="w-[140px] h-9 text-xs">
                      <SelectValue placeholder="All Roles" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All Roles</SelectItem>
                      <SelectItem value="OWNER">Owner</SelectItem>
                      <SelectItem value="ADMIN">Admin</SelectItem>
                      <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                      <SelectItem value="STUDENT">Student</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Members Table */}
              {filteredMembers.length === 0 ? (
                <div className="p-12 text-center space-y-2">
                  <Users className="h-8 w-8 text-muted-foreground mx-auto" />
                  <p className="text-sm font-semibold text-foreground">
                    No members match your criteria
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Try adjusting your search query or role filter.
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile Stacked Cards */}
                  <div className="md:hidden divide-y divide-border">
                    {filteredMembers.map((member) => {
                      const initials = member.name
                        ? member.name
                            .split(' ')
                            .map((n) => n[0])
                            .join('')
                            .toUpperCase()
                            .substring(0, 2)
                        : 'U';

                      const formattedDate = new Date(member.createdAt).toLocaleDateString(
                        undefined,
                        {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        },
                      );

                      const isSelf = member.userId === session?.user?.id;
                      const isOwnerRole = member.role === 'OWNER';
                      const isAdminRole = member.role === 'ADMIN';

                      const canChangeThisMember =
                        isOwnerOrAdmin &&
                        !isSelf &&
                        !isOwnerRole &&
                        !(userRole === 'ADMIN' && isAdminRole);

                      return (
                        <div key={member.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-10 w-10 border border-border shrink-0">
                                <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                                  {initials}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="font-medium text-sm text-foreground truncate">
                                  {member.name}
                                </div>
                                <div className="text-xs text-muted-foreground truncate">
                                  {member.email}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 pt-1">
                              <span className="h-2 w-2 rounded-full bg-emerald-500" />
                              <span className="text-xs font-medium text-foreground capitalize">
                                {member.status.toLowerCase()}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            {canChangeThisMember ? (
                              <div className="flex items-center gap-2">
                                <Select
                                  disabled={updatingMemberId === member.id}
                                  value={member.role}
                                  onValueChange={(val) =>
                                    handleRoleChange(
                                      member.id,
                                      val as 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
                                    )
                                  }
                                >
                                  <SelectTrigger className="w-[140px] h-10 text-xs font-semibold">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="STUDENT">Student</SelectItem>
                                    <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                                    {isOwner && <SelectItem value="ADMIN">Admin</SelectItem>}
                                  </SelectContent>
                                </Select>
                                {updatingMemberId === member.id && (
                                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant={getRoleBadgeVariant(member.role)}
                                  className="text-[11px] font-semibold uppercase"
                                >
                                  {member.role}
                                </Badge>
                                {isSelf && (
                                  <span className="text-[10px] text-muted-foreground font-medium bg-muted px-1.5 py-0.5 rounded border border-border">
                                    You
                                  </span>
                                )}
                              </div>
                            )}
                            <span className="text-xs text-muted-foreground">
                              Joined {formattedDate}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-muted/50 text-xs uppercase text-muted-foreground border-b border-border">
                        <tr>
                          <th scope="col" className="px-6 py-3 font-semibold">
                            User
                          </th>
                          <th scope="col" className="px-6 py-3 font-semibold">
                            Workspace Role
                          </th>
                          <th scope="col" className="px-6 py-3 font-semibold">
                            Status
                          </th>
                          <th scope="col" className="px-6 py-3 font-semibold">
                            Joined Date
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredMembers.map((member) => {
                          const initials = member.name
                            ? member.name
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .toUpperCase()
                                .substring(0, 2)
                            : 'U';

                          const formattedDate = new Date(member.createdAt).toLocaleDateString(
                            undefined,
                            {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                            },
                          );

                          const isSelf = member.userId === session?.user?.id;
                          const isOwnerRole = member.role === 'OWNER';
                          const isAdminRole = member.role === 'ADMIN';

                          const canChangeThisMember =
                            isOwnerOrAdmin &&
                            !isSelf &&
                            !isOwnerRole &&
                            !(userRole === 'ADMIN' && isAdminRole);

                          return (
                            <tr key={member.id} className="hover:bg-muted/30 transition-colors">
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center gap-3">
                                  <Avatar className="h-9 w-9 border border-border">
                                    <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                                      {initials}
                                    </AvatarFallback>
                                  </Avatar>
                                  <div>
                                    <div className="font-medium text-foreground">{member.name}</div>
                                    <div className="text-xs text-muted-foreground">
                                      {member.email}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                {canChangeThisMember ? (
                                  <div className="flex items-center gap-2">
                                    <Select
                                      disabled={updatingMemberId === member.id}
                                      value={member.role}
                                      onValueChange={(val) =>
                                        handleRoleChange(
                                          member.id,
                                          val as 'STUDENT' | 'INSTRUCTOR' | 'ADMIN',
                                        )
                                      }
                                    >
                                      <SelectTrigger className="w-[130px] h-8 text-xs font-semibold">
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="STUDENT">Student</SelectItem>
                                        <SelectItem value="INSTRUCTOR">Instructor</SelectItem>
                                        {isOwner && <SelectItem value="ADMIN">Admin</SelectItem>}
                                      </SelectContent>
                                    </Select>
                                    {updatingMemberId === member.id && (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                                    )}
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <Badge
                                      variant={getRoleBadgeVariant(member.role)}
                                      className="text-[11px] font-semibold uppercase"
                                    >
                                      {member.role}
                                    </Badge>
                                    {isSelf && (
                                      <span className="text-[10px] text-muted-foreground font-medium bg-muted px-1.5 py-0.5 rounded border border-border">
                                        You
                                      </span>
                                    )}
                                  </div>
                                )}
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                  <span className="text-xs font-medium text-foreground capitalize">
                                    {member.status.toLowerCase()}
                                  </span>
                                </div>
                              </td>
                              <td className="px-6 py-4 whitespace-nowrap text-xs text-muted-foreground">
                                {formattedDate}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}
