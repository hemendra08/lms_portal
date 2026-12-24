'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { signUp, useSession } from '@/lib/auth-client';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, CheckCircle2, GraduationCap, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';

function getSafeRedirect(rawRedirect: string | null, fallback = '/organizations/new'): string {
  if (!rawRedirect) return fallback;
  return rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : fallback;
}

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { refetch: refetchSession } = useSession();
  const rawRedirect = searchParams.get('redirect');
  const redirectTarget = getSafeRedirect(rawRedirect);
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setLoading(true);

    try {
      const res = await signUp.email({
        name,
        email,
        password,
      });

      if (res.error) {
        setError(res.error.message || 'Registration failed');
      } else if (res.data?.user && !res.data?.token) {
        const redirectQuery =
          rawRedirect && rawRedirect === redirectTarget
            ? `&redirect=${encodeURIComponent(redirectTarget)}`
            : '';
        router.push(`/verify-email?email=${encodeURIComponent(email)}${redirectQuery}`);
        router.refresh();
      } else {
        queryClient.clear();
        await refetchSession();
        router.push(redirectTarget);
        router.refresh();
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'An error occurred during registration');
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
            Launch your learning workspace in minutes.
          </h2>
          <p className="text-primary-foreground/80 text-base leading-relaxed">
            Create an account to set up your own organization, teach structured courses, or enroll
            as a student.
          </p>
          <ul className="space-y-3 pt-2 text-sm text-primary-foreground/90">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Build courses with modules, videos &amp; files</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Create timed quizzes and graded assignments</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Invite instructors and students effortlessly</span>
            </li>
          </ul>
        </div>

        <p className="text-xs text-primary-foreground/70">LearnSphere Learning Platform</p>
      </aside>

      {/* Right Registration Form */}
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
              <h1 className="text-3xl font-bold tracking-tight text-foreground">
                Create your account
              </h1>
              <p className="text-sm text-muted-foreground">
                Get started for free — set up an organization or join one.
              </p>
            </div>

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-5">
              {error && (
                <div className="flex items-center gap-2.5 rounded-xl bg-destructive/10 p-3.5 text-sm text-destructive font-medium border border-destructive/20">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="name">Full Name</Label>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  placeholder="Dr. Jane Smith"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={loading}
                  className="min-h-11 bg-card"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="jane@institution.edu"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  className="min-h-11 bg-card"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  name="password"
                  placeholder="Minimum 8 characters"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="min-h-11 bg-card"
                />
              </div>

              <Button type="submit" size="lg" className="w-full text-base" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {loading ? 'Creating Account...' : 'Create Account'}
              </Button>
            </form>

            <p className="text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link
                href={
                  rawRedirect && rawRedirect === redirectTarget
                    ? `/login?redirect=${encodeURIComponent(redirectTarget)}`
                    : '/login'
                }
                className="font-semibold text-primary hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center p-4 bg-background">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <RegisterContent />
    </React.Suspense>
  );
}
