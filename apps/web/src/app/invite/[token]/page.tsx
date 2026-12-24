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
import { ApiError } from '@/lib/api-client';
import { useSession } from '@/lib/auth-client';
import { useAcceptInvitation } from '@/lib/tenancy-query';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Loader2,
  LogIn,
  MailCheck,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import * as React from 'react';

export default function AcceptInvitationPage() {
  const params = useParams();
  const router = useRouter();
  const token = (params.token as string) || '';

  const { data: session, isPending: isSessionLoading } = useSession();
  const acceptMutation = useAcceptInvitation();

  const [acceptSuccess, setAcceptSuccess] = React.useState<{
    message: string;
    organizationId: string;
    role: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleAccept = async () => {
    setErrorMessage(null);
    try {
      const res = await acceptMutation.mutateAsync({ token });
      setAcceptSuccess(res);
      // Wait 1.5 seconds then push to organizations hub
      setTimeout(() => {
        router.push('/organizations');
      }, 1500);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to accept invitation');
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-secondary/30 flex items-center justify-center p-4">
      <Card className="max-w-md w-full shadow-lg border-border">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <GraduationCap className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl font-bold">Workspace Invitation</CardTitle>
          <CardDescription>
            You have received an invitation to collaborate in a LearnSphere organization workspace.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* 1. Error banner */}
          {errorMessage && (
            <div className="flex items-center gap-2 rounded-lg bg-destructive/15 p-3 text-sm text-destructive font-medium border border-destructive/20">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 2. Success state */}
          {acceptSuccess ? (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-3 text-center">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
              <div>
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {acceptSuccess.message}
                </p>
                <div className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1.5">
                  <span>Granted role:</span>
                  <Badge variant="outline" className="font-semibold uppercase text-[10px]">
                    {acceptSuccess.role}
                  </Badge>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Redirecting to your organizations...</p>
            </div>
          ) : isSessionLoading ? (
            <div className="flex items-center justify-center p-6">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : !session?.user ? (
            /* 3. Unauthenticated prompt */
            <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-3 text-center">
              <KeyRound className="h-8 w-8 text-muted-foreground mx-auto" />
              <div>
                <h4 className="font-medium text-foreground text-sm">Sign In to Continue</h4>
                <p className="text-xs text-muted-foreground mt-1">
                  To accept this invitation, please sign in or create an account using the email
                  address this invite was sent to.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-2">
                <Button asChild size="sm" className="gap-2">
                  <Link href={`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                    <LogIn className="h-4 w-4" />
                    <span>Sign In</span>
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/register?redirect=${encodeURIComponent(`/invite/${token}`)}`}>
                    Create an Account
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            /* 4. Authenticated accept CTA */
            <div className="rounded-lg border border-border bg-card p-4 space-y-3">
              <div className="flex items-center gap-3">
                <MailCheck className="h-5 w-5 text-primary shrink-0" />
                <div className="text-xs space-y-0.5">
                  <p className="text-muted-foreground">Accepting as:</p>
                  <p className="font-semibold text-foreground">{session.user.name}</p>
                  <p className="text-muted-foreground font-mono">{session.user.email}</p>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground border-t border-border pt-2">
                Your signed-in email must match the email address that received this invitation.
              </p>
            </div>
          )}
        </CardContent>

        <CardFooter className="flex flex-col gap-3 pt-2">
          {session?.user && !acceptSuccess && (
            <Button
              onClick={handleAccept}
              disabled={acceptMutation.isPending || !token}
              className="w-full gap-2"
            >
              {acceptMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Accepting Invitation...
                </>
              ) : (
                <>
                  <span>Join Workspace</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </Button>
          )}

          <Button asChild variant="ghost" size="sm" className="w-full">
            <Link href={session?.user ? '/organizations' : '/'}>
              {session?.user ? 'Back to Organizations' : 'Back to Home'}
            </Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
