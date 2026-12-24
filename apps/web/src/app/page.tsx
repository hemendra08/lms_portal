import { Button } from '@/components/ui/button';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  Megaphone,
  PlayCircle,
  Users,
} from 'lucide-react';
import Link from 'next/link';

const STEPS = [
  {
    number: '01',
    title: 'Create or join an organization',
    description:
      'Start a dedicated learning portal for your school, team, or coaching group — or request to join an existing one.',
  },
  {
    number: '02',
    title: 'Organize courses & assessments',
    description:
      'Add video lessons, reading notes, downloadable files, timed quizzes, and assignments in minutes.',
  },
  {
    number: '03',
    title: 'Track progress together',
    description:
      'Learners study at their own pace while instructors and admins see real-time completion and scores.',
  },
];

const ROLES = [
  {
    icon: Building2,
    tag: 'Admins & Owners',
    title: 'For Organizations',
    points: [
      'Launch a branded portal with your own logo and color',
      'Invite members, approve join requests, and set roles',
      'Turn quizzes, assignments, or self-enrollment on or off',
    ],
  },
  {
    icon: GraduationCap,
    tag: 'Teachers & Mentors',
    title: 'For Instructors',
    points: [
      'Structure courses into modules and drag-and-drop lessons',
      'Build timed multiple-choice quizzes with instant scoring',
      'Review student submissions and share written feedback',
    ],
  },
  {
    icon: Users,
    tag: 'Students & Teams',
    title: 'For Learners',
    points: [
      'Resume right where you left off in every enrolled course',
      'Take quizzes, submit assignments, and view results clearly',
      'Stay in sync with course announcements and notifications',
    ],
  },
];

export default function HomePage() {
  return (
    <div className="min-h-dvh flex flex-col bg-background text-foreground">
      {/* Sticky Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <span className="font-display">LearnSphere</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-muted-foreground">
            <a href="#how-it-works" className="hover:text-foreground transition-colors">
              How it works
            </a>
            <a href="#features" className="hover:text-foreground transition-colors">
              Features
            </a>
            <Link href="/organizations" className="hover:text-foreground transition-colors">
              Organizations
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Sign In</Link>
            </Button>
            <Button asChild size="sm" className="px-4">
              <Link href="/register">Get Started</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Asymmetric Split Hero */}
        <section className="border-b border-border/70 bg-gradient-to-b from-secondary/50 via-background to-background">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-24 lg:py-28">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-14 items-center">
              {/* Left Copy */}
              <div className="lg:col-span-7 space-y-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground/80 shadow-xs">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  <span>For Academies, Teams &amp; Independent Educators</span>
                </div>

                <h1 className="text-[clamp(2.25rem,1.4rem+3vw,3.75rem)] font-extrabold tracking-tight leading-[1.08] text-foreground">
                  One calm place to{' '}
                  <span className="text-primary">teach, assess, and grow</span> together.
                </h1>

                <p className="text-base sm:text-lg text-muted-foreground max-w-[58ch] leading-relaxed text-pretty">
                  Create structured courses, run timed quizzes and assignments, and manage your
                  organization&apos;s learning portal — designed so teachers and students stay
                  focused on learning.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <Button asChild size="lg" className="gap-2 text-base">
                    <Link href="/register">
                      <span>Get Started Free</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="lg" className="text-base">
                    <Link href="/organizations">Browse Organizations</Link>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    Courses &amp; Lessons
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    Quizzes &amp; Grading
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-primary" />
                    Private Portals
                  </span>
                </div>
              </div>

              {/* Right Product Preview Card */}
              <div className="lg:col-span-5">
                <div className="relative rounded-3xl border border-border bg-card p-6 sm:p-7 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)] space-y-5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                      <PlayCircle className="h-3.5 w-3.5" />
                      Active Course
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      <Award className="h-3.5 w-3.5" />
                      Quiz: 94%
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Design &amp; Product Cohort
                    </p>
                    <h3 className="text-xl font-bold text-foreground">
                      Interface &amp; Visual Systems
                    </h3>
                  </div>

                  {/* Progress indicator */}
                  <div className="space-y-2 rounded-2xl bg-secondary/70 p-4">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>Course Progress</span>
                      <span className="text-primary">75% Complete</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-border overflow-hidden">
                      <div className="h-full w-3/4 rounded-full bg-primary" />
                    </div>
                  </div>

                  {/* Lesson checklist preview */}
                  <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between rounded-xl border border-border/70 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
                        <span className="font-medium">1. Typography &amp; Rhythm</span>
                      </div>
                      <span className="text-xs text-muted-foreground">Done</span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-primary/40 bg-accent/60 px-3.5 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <PlayCircle className="h-4 w-4 text-primary shrink-0" />
                        <span className="font-semibold text-foreground">2. Layout Hierarchy</span>
                      </div>
                      <span className="text-xs font-semibold text-primary">Up next</span>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border/70 px-3.5 py-2.5 text-muted-foreground">
                      <div className="flex items-center gap-2.5">
                        <ClipboardCheck className="h-4 w-4 shrink-0" />
                        <span>3. Module Check Quiz</span>
                      </div>
                      <span className="text-xs">15m</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-20 sm:py-24 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">How it works</p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
              From setup to first lesson in minutes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-2xl border border-border/80 bg-card p-7 space-y-4 shadow-xs"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-secondary font-display text-sm font-bold text-primary">
                  {step.number}
                </div>
                <h3 className="text-lg font-bold text-foreground">{step.title}</h3>
                <p className="text-[15px] text-muted-foreground leading-relaxed text-pretty">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Bento Grid Features */}
        <section id="features" className="border-y border-border/70 bg-secondary/40 py-20 sm:py-24">
          <div className="mx-auto max-w-6xl px-6 space-y-12">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-bold uppercase tracking-widest text-primary">
                Platform Features
              </p>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
                Everything your courses need, without the clutter
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Featured Dark Card */}
              <div className="md:col-span-7 rounded-3xl bg-primary text-primary-foreground p-8 sm:p-10 flex flex-col justify-between gap-8 shadow-sm">
                <div className="space-y-4">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
                    <BookOpen className="h-5 w-5" />
                  </div>
                  <h3 className="text-2xl font-bold">Structured Courses &amp; Lesson Builder</h3>
                  <p className="text-primary-foreground/85 text-[15px] leading-relaxed max-w-[52ch]">
                    Organize modules and lessons cleanly with video embeds, formatted notes, and
                    downloadable resources. Draft privately, then publish when ready.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 text-xs sm:text-sm">
                  <div className="rounded-xl bg-white/10 px-4 py-3 font-medium">
                    Drag &amp; drop modules
                  </div>
                  <div className="rounded-xl bg-white/10 px-4 py-3 font-medium">
                    Lesson completion tracking
                  </div>
                </div>
              </div>

              {/* Warm Accent Card */}
              <div className="md:col-span-5 rounded-3xl border border-border bg-card p-8 sm:p-10 flex flex-col justify-between gap-6 shadow-xs">
                <div className="space-y-4">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                    <ClipboardCheck className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold">Quizzes &amp; Assignments</h3>
                  <p className="text-muted-foreground text-[15px] leading-relaxed">
                    Create timed quizzes with automatic scoring, or collect assignment submissions
                    with revision requests and detailed instructor feedback.
                  </p>
                </div>
                <div className="text-xs font-semibold text-primary">
                  Instant grading &amp; attempt history →
                </div>
              </div>

              {/* Bottom Left Card */}
              <div className="md:col-span-5 rounded-3xl border border-border bg-card p-8 sm:p-10 flex flex-col justify-between gap-6 shadow-xs">
                <div className="space-y-4">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-primary">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-bold">Dedicated Organizations</h3>
                  <p className="text-muted-foreground text-[15px] leading-relaxed">
                    Keep your academy, coaching cohort, or company training separate with custom
                    branding, join policies, and role-based access.
                  </p>
                </div>
                <div className="text-xs font-semibold text-primary">
                  Open, approval, or invite-only →
                </div>
              </div>

              {/* Bottom Right Card */}
              <div className="md:col-span-7 rounded-3xl border border-border bg-card p-8 sm:p-10 flex flex-col justify-between gap-6 shadow-xs">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
                      <BarChart3 className="h-5 w-5" />
                    </div>
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-primary">
                      <Megaphone className="h-5 w-5" />
                    </div>
                  </div>
                  <h3 className="text-2xl font-bold">
                    Live Progress &amp; Announcements
                  </h3>
                  <p className="text-muted-foreground text-[15px] leading-relaxed max-w-[54ch]">
                    See enrollment activity, completion percentages, and quiz performance at a
                    glance — while keeping learners updated with announcements and notifications.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
                  <span className="rounded-full bg-secondary px-3 py-1">Student rosters</span>
                  <span className="rounded-full bg-secondary px-3 py-1">Completion rates</span>
                  <span className="rounded-full bg-secondary px-3 py-1">Course notices</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Built for Every Role */}
        <section className="mx-auto max-w-6xl px-6 py-20 sm:py-24 space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-primary">
              Designed for everyone
            </p>
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">
              A focused experience for every role
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {ROLES.map((role) => {
              const Icon = role.icon;
              return (
                <div
                  key={role.title}
                  className="rounded-2xl border border-border bg-card p-7 space-y-5 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="text-xs font-semibold text-muted-foreground">{role.tag}</span>
                  </div>

                  <h3 className="text-xl font-bold">{role.title}</h3>

                  <ul className="space-y-3 text-sm text-muted-foreground">
                    {role.points.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 leading-relaxed">
                        <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-1" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-6 pb-20 sm:pb-24">
          <div className="rounded-3xl bg-primary text-primary-foreground px-6 py-14 sm:px-14 sm:py-16 text-center space-y-6 shadow-md">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight max-w-2xl mx-auto">
              Ready to launch your learning space?
            </h2>
            <p className="text-primary-foreground/85 text-base sm:text-lg max-w-xl mx-auto text-pretty">
              Create your free account to start teaching or join an organization today.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="text-base font-semibold gap-2"
              >
                <Link href="/register">
                  <span>Create Free Account</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                size="lg"
                variant="ghost"
                className="text-base text-primary-foreground hover:bg-white/15 hover:text-primary-foreground"
              >
                <Link href="/organizations">Browse Organizations</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/80 bg-card/70 py-8 px-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <GraduationCap className="h-4 w-4 text-primary" />
            <span className="font-display">LearnSphere</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/organizations" className="hover:text-foreground transition-colors">
              Organizations
            </Link>
            <Link href="/login" className="hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-foreground transition-colors">
              Get Started
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
