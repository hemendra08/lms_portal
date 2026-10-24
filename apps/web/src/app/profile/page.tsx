'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { signOut, useSession } from '@/lib/auth-client';
import { useUserOrganizations } from '@/lib/tenancy-query';
import { ArrowLeft, ArrowRight, Building2, LogOut, Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';

export default function ProfilePage() {
  const router = useRouter();
  const { data: session, isPending: isSessionLoading } = useSession();
  const { data: userOrgs } = useUserOrganizations();

  React.useEffect(() => {
    if (!isSessionLoading && !session?.user) {
      router.push('/login');
    }
  }, [isSessionLoading, session, router]);

  const handleSignOut = async () => {
    await signOut();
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
          <Button variant="destructive" size="sm" onClick={handleSignOut} className="gap-2">
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </Button>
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
          <CardContent className="border-t border-border/50 pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="rounded-lg bg-muted/40 p-3 space-y-1">
                <p className="text-xs text-muted-foreground">User ID</p>
                <p className="font-mono text-xs truncate">{user?.id || '—'}</p>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Session Authentication</p>
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Better Auth (Active HTTP-Only Cookie)</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Organization Memberships Card */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="flex items-center gap-2 text-primary font-semibold text-sm">
              <Building2 className="h-4 w-4" />
              <span>Workspace Memberships</span>
            </div>
            <CardTitle className="text-lg">Your Organizations</CardTitle>
            <CardDescription>
              Organizations and educational institutions where your identity holds active
              permissions
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {userOrgs && userOrgs.length > 0 ? (
              userOrgs.map((org) => (
                <div
                  key={org.organizationId}
                  className="flex items-center justify-between p-3 rounded-lg border border-border bg-card hover:bg-muted/30 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary font-bold text-sm">
                      {org.organizationName.substring(0, 1).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-foreground text-sm">{org.organizationName}</p>
                      <p className="text-xs text-muted-foreground font-mono">
                        /t/{org.organizationSlug}
                      </p>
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
