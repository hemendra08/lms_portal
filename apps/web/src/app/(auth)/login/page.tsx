'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { signIn, useSession } from '@/lib/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, GraduationCap, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

function getSafeRedirect(rawRedirect: string | null, fallback = '/organizations'): string {
  if (!rawRedirect) return fallback;
  return rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : fallback;
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { refetch: refetchSession } = useSession();
  const rawRedirect = searchParams.get('redirect');
  const redirectTarget = getSafeRedirect(rawRedirect);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);
    setLoading(true);

    try {
      const res = await signIn.email({
        email,
        password,
      });

      if (res.error) {
        const msg = res.error.message || 'Invalid email or password';
        setError(msg);
        if (res.error.code === 'EMAIL_NOT_VERIFIED' || msg.toLowerCase().includes('verif')) {
          setNeedsVerification(true);
        }
      } else {
        queryClient.clear();
        await refetchSession();
        router.push(redirectTarget);
        router.refresh();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh grid grid-cols-1 lg:grid-cols-12 bg-background">
      {/* Left Brand Showcase Panel */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-primary text-primary-foreground p-12">
        <Link href="/" className="flex items-center gap-2.5 font-bold text-lg w-fit">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
            <GraduationCap className="h-5 w-5" />
          </div>
          <span className="font-display">LearnSphere</span>
        </Link>

        <div className="space-y-6 max-w-md">
          <h2 className="text-3xl font-bold leading-tight">
            Pick up right where your learning left off.
          </h2>
          <p className="text-primary-foreground/80 text-base leading-relaxed">
            Sign in to access your organizations, resume courses, take quizzes, and check updates
            from your instructors.
          </p>
          <ul className="space-y-3 pt-2 text-sm text-primary-foreground/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Track lesson progress across all courses</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Submit assignments and view quiz feedback</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Switch easily between your organizations</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/70">LearnSphere Learning Platform</p>
      </aside>

      {/* Right Sign-In Form */}
      <main className="lg:col-span-7 flex flex-col">
        <header className="flex items-center justify-between px-6 sm:px-10 py-5">
          <Link href="/" className="flex lg:hidden items-center gap-2 font-bold text-base">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <GraduationCap className="h-4 w-4" />
            </div>
            <span className="font-display">LearnSphere</span>
          </Link>

          <Button
            variant="ghost"
            size="sm"
            asChild
            className="gap-1.5 text-muted-foreground lg:ml-auto"
          >
            <Link href="/">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Home</span>
            </Link>
          </Button>
        </header>

        <div className="flex-1 flex items-center justify-center px-6 py-8 pb-16">
          <div className="w-full max-w-md space-y-7">
            <div className="space-y-2">
              <h1 className="text-3xl font-bold tracking-tight text-foreground">Welcome back</h1>
              <p className="text-sm text-muted-foreground">
                Sign in with your email and password to continue.
              </p>
            </div>

            <form onSubmit={handleSubmit} autoComplete="on" className="space-y-5">
              {error && (
                <div className="space-y-2 rounded-xl bg-destructive/10 p-3.5 text-sm text-destructive font-medium border border-destructive/20">
                  <div className="flex items-center gap-2.5">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                  {needsVerification && email && (
                    <Link
                      href={`/verify-email?email=${encodeURIComponent(email)}${
                        rawRedirect && rawRedirect === redirectTarget
                          ? `&redirect=${encodeURIComponent(redirectTarget)}`
                          : ''
                      }`}
                      className="inline-block text-xs font-semibold underline underline-offset-4 hover:opacity-80"
                    >
                      Verify email with 6-digit code
                    </Link>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@institution.edu"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  className="min-h-11 bg-card"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link
                    href="/forgot-password"
                    className="text-xs font-medium text-primary hover:underline underline-offset-4"
                  >
                    Forgot password?
                  </Link>
                </div>
                <PasswordInput
                  id="password"
                  name="password"
                  placeholder="••••••••"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="min-h-11 bg-card"
                />
              </div>

              <Button type="submit" size="lg" className="w-full text-base" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {loading ? 'Signing in...' : 'Sign In'}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              New to LearnSphere?{' '}
              <Link
                href={
                  rawRedirect && rawRedirect === redirectTarget
                    ? `/register?redirect=${encodeURIComponent(redirectTarget)}`
                    : '/register'
                }
                className="font-semibold text-primary hover:underline"
              >
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center p-4 bg-background">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <LoginContent />
    </React.Suspense>
  );
}
