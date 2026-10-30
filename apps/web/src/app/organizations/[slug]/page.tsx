'use client';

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
import { Skeleton } from '@/components/ui/skeleton';
import { usePublicOrganizationProfile } from '@/lib/tenancy-query';
import { ORGANIZATION_TYPE_CONFIGS } from '@learnsphere/shared';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';

export default function PublicOrganizationProfilePage() {
  const router = useRouter();
  const params = useParams();
  const slug = (params.slug as string) || '';

  const { data: org, isLoading, isError, error, refetch } = usePublicOrganizationProfile(slug);
  const [isJoinModalOpen, setIsJoinModalOpen] = React.useState(false);

  // 1. Loading State
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4 md:p-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <Skeleton className="h-8 w-40" />
          <Card className="border-border">
            <CardHeader className="space-y-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-16 w-16 rounded-2xl" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-7 w-2/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-20 w-full" />
              <div className="grid grid-cols-2 gap-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // 2. Error or Not Found (Private/Unlisted non-existent) State
  if (isError || !org) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4 md:p-8 flex items-center justify-center">
        <Card className="max-w-md w-full border-destructive/30 bg-card text-center p-8 shadow-lg">
          <CardHeader className="space-y-2 items-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-2">
              <AlertCircle className="h-7 w-7" />
            </div>
            <CardTitle className="text-xl font-bold">Organization Unavailable</CardTitle>
            <CardDescription>
              {error instanceof Error
                ? error.message
                : 'This organization does not exist, has been suspended, or is private.'}
            </CardDescription>
          </CardHeader>
          <CardFooter className="justify-center gap-3 pt-4">
            <Button variant="outline" asChild className="gap-2">
              <Link href="/organizations">
                <ArrowLeft className="h-4 w-4" />
                <span>Back to Directory</span>
              </Link>
            </Button>
            <Button onClick={() => refetch()} variant="secondary" className="gap-2">
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </Button>
          </CardFooter>
        </Card>
      </div>
    );
  }

  const typeConfig = ORGANIZATION_TYPE_CONFIGS[org.organizationType];
  const isMember = org.membershipStatus === 'ACTIVE_MEMBER';
  const isPending = org.membershipStatus === 'REQUEST_PENDING';
  const isInviteOnly = org.membershipPolicy === 'INVITE_ONLY';
  const isOpenJoin = org.membershipPolicy === 'OPEN_JOIN';

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Navigation bar */}
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild className="gap-2 text-xs">
            <Link href="/organizations">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Directory</span>
            </Link>
          </Button>

          <Badge variant="outline" className="text-xs capitalize font-medium">
            {org.visibility.toLowerCase()} Workspace
          </Badge>
        </div>

        {/* Main Profile Card */}
        <Card className="border-border shadow-lg overflow-hidden">
          <div className="h-28 bg-gradient-to-r from-primary/15 via-primary/5 to-transparent border-b border-border/50 relative">
            <div className="absolute -bottom-8 left-6">
              {org.logo ? (
                <img
                  src={org.logo}
                  alt={org.name}
                  className="h-18 w-18 rounded-2xl object-contain border-4 border-card bg-card shadow-md"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <div className="h-18 w-18 rounded-2xl bg-primary text-primary-foreground font-extrabold text-2xl flex items-center justify-center border-4 border-card shadow-md">
                  {org.name.substring(0, 1).toUpperCase()}
                </div>
              )}
            </div>
          </div>

          <CardHeader className="pt-12 space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-2xl md:text-3xl font-extrabold text-foreground flex items-center gap-2">
                  <span>{org.name}</span>
                </CardTitle>
                <CardDescription className="font-mono text-xs text-muted-foreground mt-0.5">
                  learnsphere.app/t/{org.slug}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {typeConfig && (
                  <Badge variant="secondary" className="text-xs font-semibold">
                    {typeConfig.label}
                  </Badge>
                )}
                <Badge
                  variant="outline"
                  className={`text-xs ${
                    isOpenJoin
                      ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                      : isInviteOnly
                        ? 'text-muted-foreground'
                        : 'border-blue-500/30 text-blue-600 dark:text-blue-400 bg-blue-500/10'
                  }`}
                >
                  {isOpenJoin
                    ? 'Open Enrollment'
                    : isInviteOnly
                      ? 'Invitation Only'
                      : 'Approval Required'}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6 pt-2">
            {/* Description */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                About the Organization
              </h3>
              <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-line">
                {org.description || 'This organization has not published a detailed bio.'}
              </p>
            </div>

            {/* Type Overview Details */}
            {typeConfig && (
              <div className="p-4 rounded-xl bg-muted/40 border border-border space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span>Program Structure & Domain Vocabulary</span>
                </div>
                <p className="text-xs text-muted-foreground">{typeConfig.description}</p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
                  <div className="p-2 rounded bg-background border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">Learner Term</span>
                    <span className="font-medium text-foreground">{typeConfig.studentLabel}</span>
                  </div>
                  <div className="p-2 rounded bg-background border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">Instructor Term</span>
                    <span className="font-medium text-foreground">{typeConfig.instructorLabel}</span>
                  </div>
                  <div className="p-2 rounded bg-background border border-border/60">
                    <span className="text-[10px] text-muted-foreground block">Curriculum Term</span>
                    <span className="font-medium text-foreground">{typeConfig.courseLabel}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Key Information Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-card">
                <Globe className="h-4 w-4 text-primary shrink-0" />
                <div>
                  <span className="text-muted-foreground block text-[11px]">Primary Language</span>
                  <span className="font-medium uppercase">{org.defaultLanguage || 'EN'}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-card">
                <Clock className="h-4 w-4 text-primary shrink-0" />
                <div>
                  <span className="text-muted-foreground block text-[11px]">Official Timezone</span>
                  <span className="font-medium">{org.timezone || 'UTC'}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-card">
                <Calendar className="h-4 w-4 text-primary shrink-0" />
                <div>
                  <span className="text-muted-foreground block text-[11px]">Member Since</span>
                  <span className="font-medium">
                    {new Date(org.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'long',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-card">
                <Shield className="h-4 w-4 text-primary shrink-0" />
                <div>
                  <span className="text-muted-foreground block text-[11px]">Security Isolation</span>
                  <span className="font-medium">Tenant Isolated (Composite Key)</span>
                </div>
              </div>
            </div>
          </CardContent>

          <CardFooter className="border-t border-border bg-muted/20 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              {isMember ? (
                <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>You are an active {org.memberRole || 'STUDENT'} of this organization.</span>
                </div>
              ) : isPending ? (
                <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400 font-medium">
                  <Clock className="h-4 w-4" />
                  <span>Your membership request is currently awaiting administrator review.</span>
                </div>
              ) : isInviteOnly ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Lock className="h-4 w-4" />
                  <span>This organization is private. You must have an invite link to join.</span>
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  {isOpenJoin
                    ? 'Anyone with a verified account can join immediately.'
                    : 'Submit your request for administrator review and role assignment.'}
                </div>
              )}
            </div>

            <div>
              {isMember ? (
                <Button asChild className="gap-2 min-w-[160px]">
                  <Link href={`/t/${org.slug}/dashboard`}>
                    <span>Enter Workspace</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : isPending ? (
                <Button
                  onClick={() => router.push('/organizations')}
                  variant="secondary"
                  className="gap-2"
                >
                  <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>Track Requests</span>
                </Button>
              ) : isInviteOnly ? (
                <Button variant="ghost" disabled className="text-xs">
                  Invite Required
                </Button>
              ) : (
                <Button
                  onClick={() => setIsJoinModalOpen(true)}
                  className="gap-2 min-w-[160px]"
                  variant={isOpenJoin ? 'default' : 'secondary'}
                >
                  <span>{isOpenJoin ? 'Join Organization' : 'Request to Join'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </CardFooter>
        </Card>

        {/* Join Request Modal */}
        <JoinRequestModal
          organization={org}
          isOpen={isJoinModalOpen}
          onClose={() => setIsJoinModalOpen(false)}
          onSuccess={() => refetch()}
        />
      </div>
    </div>
  );
}
