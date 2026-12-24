'use client';

import { OrgAvatar } from '@/components/ui/org-avatar';
import { useTenantProfile } from '@/lib/tenancy-query';
import { cn } from '@/lib/utils';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  BookmarkCheck,
  FileQuestion,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Settings,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface SidebarProps {
  tenantSlug: string;
  userRole?: string;
}

export function Sidebar({ tenantSlug, userRole = 'STUDENT' }: SidebarProps) {
  const pathname = usePathname();
  const { data: tenant } = useTenantProfile(tenantSlug);

  const isOwner = userRole === 'OWNER';
  const isInstructorOrHigher = ['OWNER', 'ADMIN', 'INSTRUCTOR'].includes(userRole);
  const isQuizzesEnabled = tenant?.features?.quizzes !== false;

  const learningNav = [
    {
      title: 'Dashboard',
      href: `/t/${tenantSlug}/dashboard`,
      icon: LayoutDashboard,
      show: true,
    },
    {
      title: 'My Learning',
      href: `/t/${tenantSlug}/my-learning`,
      icon: BookmarkCheck,
      show: true,
    },
    {
      title: 'Courses',
      href: `/t/${tenantSlug}/courses`,
      icon: BookOpen,
      show: true,
    },
    {
      title: 'Announcements',
      href: `/t/${tenantSlug}/announcements`,
      icon: Megaphone,
      show: true,
    },
    {
      title: 'Notifications',
      href: `/t/${tenantSlug}/notifications`,
      icon: Bell,
      show: true,
    },
  ];

  const manageNav = [
    {
      title: 'Quizzes',
      href: `/t/${tenantSlug}/quizzes`,
      icon: FileQuestion,
      show: isInstructorOrHigher && isQuizzesEnabled,
    },
    {
      title: 'Members',
      href: `/t/${tenantSlug}/members`,
      icon: Users,
      show: isInstructorOrHigher,
    },
    {
      title: 'Settings',
      href: `/t/${tenantSlug}/settings`,
      icon: Settings,
      show: isOwner,
    },
  ].filter((item) => item.show);

  const renderNavLink = (item: (typeof learningNav)[number]) => {
    const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          'flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors',
          isActive
            ? 'bg-accent text-accent-foreground font-semibold'
            : 'text-muted-foreground font-medium hover:bg-secondary/70 hover:text-foreground',
        )}
      >
        <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : '')} />
        <span>{item.title}</span>
      </Link>
    );
  };

  return (
    <aside className="hidden md:flex h-full w-64 flex-col border-r border-border/80 bg-card">
      <div className="flex h-16 items-center border-b border-border/70 px-5">
        <Link
          href="/organizations"
          className="flex items-center gap-2.5 min-w-0 hover:opacity-85 transition-opacity"
        >
          {tenant?.logo ? (
            <OrgAvatar name={tenant.name} logo={tenant.logo} className="h-8 w-8" />
          ) : (
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
              <GraduationCap className="h-4 w-4" />
            </div>
          )}
          <span className="font-display text-base font-bold tracking-tight text-foreground truncate">
            {tenant?.name || 'LearnSphere'}
          </span>
        </Link>
      </div>

      <nav className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
        <div className="space-y-1">
          <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
            Learn
          </p>
          {learningNav.map(renderNavLink)}
        </div>

        {manageNav.length > 0 && (
          <div className="space-y-1">
            <p className="px-3.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              Manage
            </p>
            {manageNav.map(renderNavLink)}
          </div>
        )}
      </nav>

      <div className="border-t border-border/70 p-3.5">
        <Link
          href="/organizations"
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-secondary/70 hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All Organizations</span>
        </Link>
      </div>
    </aside>
  );
}
