import { Button } from '@/components/ui/button';
import { ArrowRight, BookOpen, Layers, ShieldCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-6 md:p-24 bg-gradient-to-b from-background to-secondary/30">
      <div className="max-w-3xl text-center space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-semibold text-muted-foreground shadow-sm">
          <ShieldCheck className="h-4 w-4 text-primary" />
          <span>Multi-Tenant Architecture Foundation Initialized</span>
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-foreground">
          LearnSphere <span className="text-primary">LMS</span>
        </h1>

        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
          High-performance, isolated multi-tenant learning management system built with Next.js 15,
          Fastify 5, PostgreSQL 16, and Drizzle ORM.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 text-left">
          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <Layers className="h-6 w-6 text-primary mb-2" />
            <h3 className="font-semibold text-foreground">Day-1 Multi-Tenancy</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Strict isolation at the database, policy, and API route perimeter.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <BookOpen className="h-6 w-6 text-primary mb-2" />
            <h3 className="font-semibold text-foreground">Modular Monolith</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Clean boundaries across identity, catalog, enrollment, and assessment.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <ShieldCheck className="h-6 w-6 text-primary mb-2" />
            <h3 className="font-semibold text-foreground">Authoritative RBAC</h3>
            <p className="text-sm text-muted-foreground mt-1">
              Role derivation with server-side enforcement and cross-tenant 404 denial.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
          <Button asChild size="lg" className="gap-2">
            <Link href="/login">
              Sign In <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="gap-2">
            <Link href="/register">
              <UserPlus className="h-4 w-4" />
              <span>Create Account</span>
            </Link>
          </Button>
          <Button asChild variant="ghost" size="lg">
            <Link href="/organizations">
              Workspaces Hub
            </Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
