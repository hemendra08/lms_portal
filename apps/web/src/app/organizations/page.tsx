'use client';

import { NotificationBell } from '@/components/notifications/notification-bell';
import { JoinRequestModal } from '@/components/organizations/join-request-modal';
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
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { OrgAvatar } from '@/components/ui/org-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { useToast } from '@/components/ui/toast';
import { useQueryClient } from '@tanstack/react-query';
import { authClient, signOut, useSession } from '@/lib/auth-client';
import {
  useCancelMembershipRequest,
  useDiscoverOrganizations,
  useUserMembershipRequests,
  useUserOrganizations,
} from '@/lib/tenancy-query';
import {
  type DiscoverableOrgItem,
  ORGANIZATION_TYPES,
  ORGANIZATION_TYPE_CONFIGS,
  type OrganizationType,
} from '@learnsphere/shared';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Compass,
  FileQuestion,
  GraduationCap,
  Inbox,
  LogOut,
  PlusCircle,
  RefreshCw,
  Search,
  User,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

type HubTab = 'workspaces' | 'discover' | 'requests';

export default function OrganizationsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const hasAutoSelectedTabRef = React.useRef(false);
  const {
    data: session,
    isPending: isSessionPending,
    isRefetching: isSessionRefetching,
    refetch: refetchSession,
  } = useSession();

  // Active Tab state
  const [activeTab, setActiveTab] = React.useState<HubTab>('workspaces');

  // Search & Type filter state for Discovery
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = React.useState<OrganizationType | undefined>(
    undefined,
  );

  // Selected org for Join Request Modal
  const [selectedOrgForJoin, setSelectedOrgForJoin] = React.useState<DiscoverableOrgItem | null>(
    null,
  );
  const [isJoinModalOpen, setIsJoinModalOpen] = React.useState(false);

  // Queries
  const {
    data: organizations,
    isLoading: isOrgsLoading,
    isError: isOrgsError,
    error: orgsError,
    refetch: refetchOrgs,
  } = useUserOrganizations();

  const {
    data: discoverData,
    isLoading: isDiscoverLoading,
    isError: isDiscoverError,
    error: discoverError,
    refetch: refetchDiscover,
  } = useDiscoverOrganizations({ q: debouncedQuery, type: selectedTypeFilter });

  const {
    data: userRequests,
    isLoading: isRequestsLoading,
    isError: isRequestsError,
    error: requestsError,
    refetch: refetchRequests,
  } = useUserMembershipRequests();

  const cancelMutation = useCancelMembershipRequest();
  const [cancelRequestId, setCancelRequestId] = React.useState<string | null>(null);
  const { toast } = useToast();

  // Debounce search input
  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Auth guard: confirm with server before redirecting so stale client session cache never bounces post-login
  React.useEffect(() => {
    if (isSessionPending || isSessionRefetching || session?.user) return;
    let cancelled = false;
    authClient
      .getSession({ fetchOptions: { cache: 'no-store' } })
      .then(async (res) => {
        if (cancelled) return;
        if (res.data?.user) {
          await refetchSession();
        } else {
          router.replace('/login');
        }
      })
      .catch(() => {
        if (!cancelled) {
          router.replace('/login');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSessionPending, isSessionRefetching, session?.user, refetchSession, router]);

  // Default newly registered users with 0 workspaces to discover tab once on first load
  React.useEffect(() => {
    if (hasAutoSelectedTabRef.current || isOrgsLoading || !organizations) return;
    hasAutoSelectedTabRef.current = true;
    if (organizations.length === 0 && activeTab === 'workspaces') {
      setActiveTab('discover');
    }
  }, [isOrgsLoading, organizations, activeTab]);

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    router.push('/login');
  };

  const handleOpenJoinModal = (org: DiscoverableOrgItem) => {
    setSelectedOrgForJoin(org);
    setIsJoinModalOpen(true);
  };

  const handleConfirmCancelRequest = async () => {
    if (!cancelRequestId) return;
    try {
      await cancelMutation.mutateAsync(cancelRequestId);
      setCancelRequestId(null);
      toast({ title: 'Membership request cancelled' });
    } catch (err) {
      toast({
        title: 'Failed to cancel request',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const pendingRequestsCount = userRequests?.filter((r) => r.status === 'PENDING').length || 0;

  return (
    <div className="min-h-dvh bg-background flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-border/70 bg-background/85 px-6 backdrop-blur-md">
        <Link href="/" className="flex items-center gap-2.5 hover:opacity-85 transition-opacity">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold shadow-xs">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-foreground">
            LearnSphere
          </span>
        </Link>

        <div className="flex items-center gap-2.5">
          <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
            <Link href="/">Home</Link>
          </Button>
          <ThemeToggle />
          <NotificationBell />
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
      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 md:py-12 space-y-8">
        {/* Header Hero */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-xs">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
              {session?.user?.name ? `Welcome, ${session.user.name}` : 'Your Organizations'}
            </h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Open your organizations, discover public ones, or create your own.
            </p>
          </div>

          <Button asChild size="lg" className="gap-2 shrink-0">
            <Link href="/organizations/new">
              <PlusCircle className="h-4 w-4" />
              <span>Create Organization</span>
            </Link>
          </Button>
        </div>

        {/* Segmented Tab Navigation Controls */}
        <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl bg-secondary/70 p-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('workspaces')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
              activeTab === 'workspaces'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Building2 className="h-4 w-4 text-primary" />
            <span>My Organizations</span>
            {organizations && organizations.length > 0 && (
              <span className="ml-1 rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">
                {organizations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
              activeTab === 'discover'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Compass className="h-4 w-4 text-primary" />
            <span>Explore Directory</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-all ${
              activeTab === 'requests'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Inbox className="h-4 w-4 text-primary" />
            <span>Join Requests</span>
            {pendingRequestsCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-xs font-medium">
                {pendingRequestsCount}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: MY WORKSPACES */}
        {activeTab === 'workspaces' && (
          <div className="space-y-6">
            {/* Loading */}
            {isOrgsLoading && (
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

            {/* Error */}
            {!isOrgsLoading && isOrgsError && (
              <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
                <CardHeader className="space-y-2 items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-xl">Failed to Load Organizations</CardTitle>
                  <CardDescription>
                    {orgsError instanceof Error
                      ? orgsError.message
                      : 'Unable to connect to the directory'}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-center pt-2">
                  <Button onClick={() => refetchOrgs()} variant="outline" className="gap-2">
                    <RefreshCw className="h-4 w-4" />
                    <span>Try Again</span>
                  </Button>
                </CardFooter>
              </Card>
            )}

            {/* Empty State */}
            {!isOrgsLoading && !isOrgsError && organizations && organizations.length === 0 && (
              <Card className="border-dashed border-2 border-border text-center p-10">
                <CardHeader className="space-y-3 items-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Building2 className="h-7 w-7" />
                  </div>
                  <CardTitle className="text-xl font-bold">No Active Workspaces Yet</CardTitle>
                  <CardDescription className="max-w-md mx-auto">
                    You are not currently enrolled in any organization. Discover publicly listed
                    institutions or create your own workspace to get started.
                  </CardDescription>
                </CardHeader>
                <CardFooter className="flex justify-center gap-3 pt-2">
                  <Button
                    onClick={() => setActiveTab('discover')}
                    variant="default"
                    className="gap-2"
                  >
                    <Compass className="h-4 w-4" />
                    <span>Discover Organizations</span>
                  </Button>
                  <Button asChild variant="outline" className="gap-2">
                    <Link href="/organizations/new">
                      <PlusCircle className="h-4 w-4" />
                      <span>Create Workspace</span>
                    </Link>
                  </Button>
                </CardFooter>
              </Card>
            )}

            {/* Populated Grid */}
            {!isOrgsLoading && !isOrgsError && organizations && organizations.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {organizations.map((org) => (
                  <Card
                    key={org.organizationId}
                    className="group border-border hover:border-primary/50 transition-all hover:shadow-md flex flex-col justify-between"
                  >
                    <CardHeader className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <OrgAvatar
                          name={org.organizationName}
                          logo={org.logo}
                          className="h-12 w-12 text-lg"
                        />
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
                        {org.description && (
                          <p className="text-xs text-muted-foreground line-clamp-2 mt-2">
                            {org.description}
                          </p>
                        )}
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
          </div>
        )}

        {/* TAB 2: DISCOVER ORGANIZATIONS */}
        {activeTab === 'discover' && (
          <div className="space-y-6">
            {/* Search Bar & Filter Pills */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search organizations by name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 h-10 bg-card border-border shadow-sm"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-3 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Organization Type Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <Button
                  variant={selectedTypeFilter === undefined ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setSelectedTypeFilter(undefined)}
                  className="h-7 text-xs shrink-0 rounded-full px-3"
                >
                  All Types
                </Button>
                {ORGANIZATION_TYPES.map((typeKey) => {
                  const isSelected = selectedTypeFilter === typeKey;
                  const cfg = ORGANIZATION_TYPE_CONFIGS[typeKey];
                  return (
                    <Button
                      key={typeKey}
                      variant={isSelected ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setSelectedTypeFilter(isSelected ? undefined : typeKey)}
                      className="h-7 text-xs shrink-0 rounded-full px-3"
                    >
                      {cfg.label}
                    </Button>
                  );
                })}
              </div>
            </div>

            {/* Loading */}
            {isDiscoverLoading && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="border-border">
                    <CardHeader className="space-y-2">
                      <Skeleton className="h-10 w-10 rounded-lg" />
                      <Skeleton className="h-6 w-3/4 mt-2" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-2/3" />
                    </CardHeader>
                    <CardFooter className="pt-2">
                      <Skeleton className="h-9 w-full rounded-md" />
                    </CardFooter>
                  </Card>
                ))}
              </div>
            )}

            {/* Error */}
            {!isDiscoverLoading && isDiscoverError && (
              <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
                <CardHeader className="space-y-2 items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-xl">Failed to Load Discovery Directory</CardTitle>
                  <CardDescription>
                    {discoverError instanceof Error
                      ? discoverError.message
                      : 'Please check your connection'}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-center pt-2">
                  <Button onClick={() => refetchDiscover()} variant="outline" className="gap-2">
                    <RefreshCw className="h-4 w-4" />
                    <span>Try Again</span>
                  </Button>
                </CardFooter>
              </Card>
            )}

            {/* Empty State */}
            {!isDiscoverLoading &&
              !isDiscoverError &&
              discoverData &&
              discoverData.items.length === 0 && (
                <Card className="border-dashed border-2 border-border text-center p-10">
                  <CardHeader className="space-y-3 items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                      <FileQuestion className="h-7 w-7" />
                    </div>
                    <CardTitle className="text-xl font-bold">No Organizations Found</CardTitle>
                    <CardDescription className="max-w-md mx-auto">
                      {searchQuery
                        ? `No publicly listed organizations match "${searchQuery}". Try a different keyword.`
                        : 'There are currently no publicly discoverable organizations.'}
                    </CardDescription>
                  </CardHeader>
                </Card>
              )}

            {/* Populated Discovery Grid */}
            {!isDiscoverLoading &&
              !isDiscoverError &&
              discoverData &&
              discoverData.items.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {discoverData.items.map((org) => {
                    const isMember = org.membershipStatus === 'ACTIVE_MEMBER';
                    const isPending = org.membershipStatus === 'REQUEST_PENDING';
                    const isInviteOnly = org.membershipPolicy === 'INVITE_ONLY';
                    const isOpenJoin = org.membershipPolicy === 'OPEN_JOIN';

                    return (
                      <Card
                        key={org.id}
                        className="border-border hover:border-primary/40 transition-all flex flex-col justify-between"
                      >
                        <CardHeader className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <OrgAvatar
                              name={org.name}
                              logo={org.logo}
                              className="h-12 w-12 text-lg"
                            />
                            <div className="flex flex-col items-end gap-1">
                              {isMember && (
                                <Badge
                                  variant="secondary"
                                  className="text-[10px] uppercase font-bold"
                                >
                                  Member ({org.memberRole || 'STUDENT'})
                                </Badge>
                              )}
                              {isPending && (
                                <Badge
                                  variant="outline"
                                  className="border-amber-500/30 text-amber-600 dark:text-amber-400 bg-amber-500/10 text-[10px] gap-1"
                                >
                                  <Clock className="h-3 w-3" />
                                  <span>Pending</span>
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-[10px]">
                                {isOpenJoin
                                  ? 'Open Join'
                                  : isInviteOnly
                                    ? 'Invite Only'
                                    : 'Approval Required'}
                              </Badge>
                            </div>
                          </div>

                          <div>
                            <CardTitle className="text-lg font-bold text-foreground">
                              {org.name}
                            </CardTitle>
                            <div className="flex items-center gap-2 mt-1">
                              <Badge variant="secondary" className="text-[10px] font-medium">
                                {ORGANIZATION_TYPE_CONFIGS[org.organizationType]?.label ||
                                  org.organizationType}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground line-clamp-3 mt-2 min-h-[3rem]">
                              {org.description || 'No description provided by organization.'}
                            </p>
                          </div>
                        </CardHeader>

                        <CardFooter className="border-t border-border/50 pt-4">
                          <div className="w-full space-y-2">
                            {isMember ? (
                              <Button asChild className="w-full gap-2" size="sm" variant="outline">
                                <Link href={`/t/${org.slug}/dashboard`}>
                                  <span>Enter Workspace</span>
                                  <ArrowRight className="h-4 w-4" />
                                </Link>
                              </Button>
                            ) : isPending ? (
                              <Button
                                onClick={() => setActiveTab('requests')}
                                variant="secondary"
                                className="w-full gap-2 text-xs"
                                size="sm"
                              >
                                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                                <span>View Pending Request</span>
                              </Button>
                            ) : isInviteOnly ? (
                              <Button
                                variant="ghost"
                                disabled
                                className="w-full text-xs text-muted-foreground"
                                size="sm"
                              >
                                Invitation Only
                              </Button>
                            ) : (
                              <Button
                                onClick={() => handleOpenJoinModal(org)}
                                className="w-full gap-2"
                                size="sm"
                                variant={isOpenJoin ? 'default' : 'secondary'}
                              >
                                <span>{isOpenJoin ? 'Join Organization' : 'Request to Join'}</span>
                                <ArrowRight className="h-4 w-4" />
                              </Button>
                            )}

                            <div className="flex justify-center">
                              <Link
                                href={`/organizations/${org.slug}`}
                                className="text-[11px] text-muted-foreground hover:text-primary transition-colors underline"
                              >
                                View Organization Profile
                              </Link>
                            </div>
                          </div>
                        </CardFooter>
                      </Card>
                    );
                  })}
                </div>
              )}
          </div>
        )}

        {/* TAB 3: MY REQUESTS */}
        {activeTab === 'requests' && (
          <div className="space-y-6">
            {/* Loading */}
            {isRequestsLoading && (
              <div className="space-y-4">
                {[1, 2].map((i) => (
                  <Card key={i} className="border-border">
                    <CardHeader className="space-y-2">
                      <Skeleton className="h-5 w-1/3" />
                      <Skeleton className="h-4 w-1/4" />
                    </CardHeader>
                  </Card>
                ))}
              </div>
            )}

            {/* Error */}
            {!isRequestsLoading && isRequestsError && (
              <Card className="border-destructive/30 bg-destructive/5 text-center p-8">
                <CardHeader className="space-y-2 items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <AlertCircle className="h-6 w-6" />
                  </div>
                  <CardTitle className="text-xl">Failed to Load Requests</CardTitle>
                  <CardDescription>
                    {requestsError instanceof Error ? requestsError.message : 'Please try again'}
                  </CardDescription>
                </CardHeader>
                <CardFooter className="justify-center pt-2">
                  <Button onClick={() => refetchRequests()} variant="outline" className="gap-2">
                    <RefreshCw className="h-4 w-4" />
                    <span>Try Again</span>
                  </Button>
                </CardFooter>
              </Card>
            )}

            {/* Empty State */}
            {!isRequestsLoading &&
              !isRequestsError &&
              userRequests &&
              userRequests.length === 0 && (
                <Card className="border-dashed border-2 border-border text-center p-10">
                  <CardHeader className="space-y-3 items-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                      <Inbox className="h-7 w-7" />
                    </div>
                    <CardTitle className="text-xl font-bold">No Membership Requests</CardTitle>
                    <CardDescription className="max-w-md mx-auto">
                      You haven&apos;t submitted any join requests yet. Browse the Discover tab to
                      find institutions and academies.
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="justify-center pt-2">
                    <Button onClick={() => setActiveTab('discover')} className="gap-2">
                      <Compass className="h-4 w-4" />
                      <span>Discover Organizations</span>
                    </Button>
                  </CardFooter>
                </Card>
              )}

            {/* Populated Requests List */}
            {!isRequestsLoading && !isRequestsError && userRequests && userRequests.length > 0 && (
              <div className="space-y-4">
                {userRequests.map((req) => {
                  const isPending = req.status === 'PENDING';
                  const isApproved = req.status === 'APPROVED';
                  const isRejected = req.status === 'REJECTED';
                  const isCancelled = req.status === 'CANCELLED';

                  return (
                    <Card key={req.id} className="border-border">
                      <CardHeader className="pb-3">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-base font-bold text-foreground">
                                {req.organizationName}
                              </CardTitle>
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              Submitted on {new Date(req.createdAt).toLocaleDateString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            {isPending && (
                              <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 gap-1 text-xs">
                                <Clock className="h-3 w-3" />
                                <span>Pending Review</span>
                              </Badge>
                            )}
                            {isApproved && (
                              <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 gap-1 text-xs">
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Approved ({req.appliedRole})</span>
                              </Badge>
                            )}
                            {isRejected && (
                              <Badge className="bg-destructive/15 text-destructive border-destructive/30 gap-1 text-xs">
                                <XCircle className="h-3 w-3" />
                                <span>Rejected</span>
                              </Badge>
                            )}
                            {isCancelled && (
                              <Badge
                                variant="secondary"
                                className="gap-1 text-xs text-muted-foreground"
                              >
                                <span>Cancelled</span>
                              </Badge>
                            )}

                            {isPending && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setCancelRequestId(req.id)}
                                disabled={cancelMutation.isPending}
                                className="text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                              >
                                Cancel
                              </Button>
                            )}

                            {isApproved && (
                              <Button asChild size="sm" className="gap-1.5 text-xs">
                                <Link href={`/t/${req.organizationSlug}/dashboard`}>
                                  <span>Enter</span>
                                  <ArrowRight className="h-3 w-3" />
                                </Link>
                              </Button>
                            )}
                          </div>
                        </div>
                      </CardHeader>

                      {(req.message || req.reviewNotes) && (
                        <CardContent className="pt-0 pb-4 text-xs space-y-2 border-t border-border/40 mt-3 pt-3">
                          {req.message && (
                            <div>
                              <span className="font-semibold text-muted-foreground">
                                Your message:{' '}
                              </span>
                              <span className="text-foreground italic">
                                &ldquo;{req.message}&rdquo;
                              </span>
                            </div>
                          )}
                          {req.reviewNotes && (
                            <div className="rounded-md bg-secondary/50 p-2.5 border border-border/60">
                              <span className="font-semibold text-muted-foreground">
                                Reviewer note:{' '}
                              </span>
                              <span className="text-foreground">{req.reviewNotes}</span>
                            </div>
                          )}
                        </CardContent>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Join Request Modal */}
      <JoinRequestModal
        organization={selectedOrgForJoin}
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
        onSuccess={() => {
          refetchDiscover();
          refetchRequests();
          refetchOrgs();
        }}
      />

      <ConfirmDialog
        open={Boolean(cancelRequestId)}
        onOpenChange={(open) => {
          if (!open) setCancelRequestId(null);
        }}
        title="Cancel join request?"
        description="Your pending membership request for this organization will be withdrawn."
        confirmLabel="Cancel Request"
        isPending={cancelMutation.isPending}
        onConfirm={handleConfirmCancelRequest}
      />
    </div>
  );
}
