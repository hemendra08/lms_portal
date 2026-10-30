'use client';

import { Button } from '@/components/ui/button';
import { useTenantProfile } from '@/lib/tenancy-query';
import { cn } from '@/lib/utils';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  Bell,
  BookOpen,
  BookmarkCheck,
  FileQuestion,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';

interface MobileNavProps {
  tenantSlug: string;
  userRole?: string | undefined;
  tenantName?: string | undefined;
}

export function MobileNav({ tenantSlug, userRole = 'STUDENT', tenantName }: MobileNavProps) {
  const [open, setOpen] = React.useState(false);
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
      show: isInstructorOrHigher,
    },
    {
      title: 'Organization Settings',
      href: `/t/${tenantSlug}/settings`,
      icon: Settings,
      show: isOwner,
    },
  ];

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="md:hidden h-9 w-9 text-muted-foreground hover:text-foreground"
          aria-label="Open Navigation Menu"
        >
          <Menu className="h-5 w-5" />
        </Button>
      </DialogPrimitive.Trigger>

      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 flex h-full w-72 max-w-[80vw] flex-col border-r border-border bg-card p-6 shadow-2xl transition ease-in-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left duration-200">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-border">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-bold tracking-tight text-foreground truncate max-w-[140px]">
                  {tenantName || 'LearnSphere'}
                </span>
                <span className="text-[10px] text-muted-foreground uppercase font-medium">
                  Workspace Menu
                </span>
              </div>
            </div>

            <DialogPrimitive.Close className="rounded-sm p-1 text-muted-foreground opacity-70 transition-opacity hover:opacity-100 focus:outline-none">
              <X className="h-5 w-5" />
              <span className="sr-only">Close</span>
            </DialogPrimitive.Close>
          </div>

          {/* Navigation Items */}
          <nav className="flex-1 space-y-1.5 py-4 overflow-y-auto">
            {navItems
              .filter((item) => item.show)
              .map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.title}</span>
                  </Link>
                );
              })}
          </nav>

          {/* Footer */}
          <div className="pt-4 border-t border-border text-xs text-muted-foreground">
            <p className="truncate">
              Role: <span className="font-semibold text-foreground">{userRole}</span>
            </p>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
