'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { OrgAvatar } from '@/components/ui/org-avatar';
import { useQueryClient } from '@tanstack/react-query';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { authClient, signOut, useSession } from '@/lib/auth-client';
import { useUserOrganizations } from '@/lib/tenancy-query';
import { ArrowLeft, ArrowRight, Building2, LogOut, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

export default function ProfilePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    data: session,
    isPending: isSessionLoading,
    isRefetching: isSessionRefetching,
    refetch: refetchSession,
  } = useSession();
  const { data: userOrgs } = useUserOrganizations();

  React.useEffect(() => {
    if (isSessionLoading || isSessionRefetching || session?.user) return;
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
  }, [isSessionLoading, isSessionRefetching, session?.user, refetchSession, router]);

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    router.push('/login');
  };

  const user = session?.user;
  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .substring(0, 2)
    : 'U';

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/20 p-4 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" asChild className="gap-2">
            <Link href="/organizations">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Organizations</span>
            </Link>
          </Button>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="destructive" size="sm" onClick={handleSignOut} className="gap-2">
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </Button>
          </div>
        </div>

        {/* User Identity Card */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <Avatar className="h-16 w-16 border-2 border-primary/20">
                <AvatarImage src={user?.image || undefined} alt={user?.name || 'User'} />
                <AvatarFallback className="bg-primary/10 text-primary text-xl font-bold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="text-center sm:text-left space-y-1">
                <CardTitle className="text-2xl font-bold">{user?.name || 'Loading...'}</CardTitle>
                <CardDescription className="flex items-center justify-center sm:justify-start gap-1.5 text-sm">
                  <Mail className="h-3.5 w-3.5" />
                  <span>{user?.email || 'Loading...'}</span>
                </CardDescription>
              </div>
            </div>
          </CardHeader>
        </Card>

        {/* Organization Memberships Card */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm">
              <Building2 className="h-4 w-4" />
              <span>Organizations</span>
            </div>
            <CardTitle className="text-lg">Your Organizations</CardTitle>
            <CardDescription>Organizations you belong to and your role in each one</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {userOrgs && userOrgs.length > 0 ? (
              userOrgs.map((org) => (
                <div
                  key={org.organizationId}
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <OrgAvatar
                      name={org.organizationName}
                      logo={org.logo}
                      className="h-9 w-9 text-sm"
                    />
                    <div>
                      <p className="font-medium text-foreground text-sm">{org.organizationName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge
                      variant={org.role === 'OWNER' ? 'default' : 'secondary'}
                      className="text-[11px] uppercase"
                    >
                      {org.role}
                    </Badge>
                    <Button asChild size="sm" variant="ghost" className="h-8 px-2">
                      <Link href={`/t/${org.organizationSlug}/dashboard`}>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-sm text-muted-foreground">
                No organization memberships found.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
