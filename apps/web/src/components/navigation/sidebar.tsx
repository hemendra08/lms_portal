'use client';

import { useTenantProfile } from '@/lib/tenancy-query';
import { cn } from '@/lib/utils';
import {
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

  const navItems = [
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
      title: 'Course Catalog',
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
    {
      title: 'Quizzes & Tests',
      href: `/t/${tenantSlug}/quizzes`,
      icon: FileQuestion,
      show: isInstructorOrHigher && isQuizzesEnabled,
    },
    {
      title: 'Members Roster',
      href: `/t/${tenantSlug}/members`,
      icon: Users,
      show: isInstructorOrHigher, // Requirement 9: Role-aware navigation
    },
    {
      title: 'Organization Settings',
      href: `/t/${tenantSlug}/settings`,
      icon: Settings,
      show: isOwner,
    },
  ];

  return (
    <aside className="hidden md:flex h-full w-64 flex-col border-r border-border bg-card">
      <div className="flex h-16 items-center gap-2 border-b border-border px-6">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
          <GraduationCap className="h-5 w-5" />
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-bold tracking-tight text-foreground">LearnSphere</span>
          <span className="text-[10px] text-muted-foreground uppercase font-medium">
            LMS Platform
          </span>
        </div>
      </div>

      <nav className="flex-1 space-y-1.5 p-4">
        {navItems
          .filter((item) => item.show)
          .map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{item.title}</span>
              </Link>
            );
          })}
      </nav>

      <div className="border-t border-border p-4">
        <div className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground space-y-1">
          <p className="font-semibold text-foreground">Tenant Context</p>
          <p className="truncate">Slug: {tenantSlug}</p>
          <p className="font-medium text-primary">Role: {userRole}</p>
        </div>
      </div>
    </aside>
  );
}
