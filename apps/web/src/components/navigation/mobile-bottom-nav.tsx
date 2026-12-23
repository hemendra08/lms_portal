'use client';

import { cn } from '@/lib/utils';
import { BookOpen, BookmarkCheck, LayoutDashboard, Megaphone } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

interface MobileBottomNavProps {
  tenantSlug: string;
}

/**
 * Fixed mobile thumb-zone navigation bar.
 * Hidden on desktop (md+) and on distraction-free lesson/quiz runner screens
 * that provide their own sticky bottom action bars.
 */
export function MobileBottomNav({ tenantSlug }: MobileBottomNavProps) {
  const pathname = usePathname();

  if (pathname?.includes('/learn') || pathname?.includes('/take/')) {
    return null;
  }

  const items = [
    {
      title: 'Home',
      href: `/t/${tenantSlug}/dashboard`,
      icon: LayoutDashboard,
      match: (path: string) => path === `/t/${tenantSlug}/dashboard`,
    },
    {
      title: 'Learning',
      href: `/t/${tenantSlug}/my-learning`,
      icon: BookmarkCheck,
      match: (path: string) => path.startsWith(`/t/${tenantSlug}/my-learning`),
    },
    {
      title: 'Courses',
      href: `/t/${tenantSlug}/courses`,
      icon: BookOpen,
      match: (path: string) => path.startsWith(`/t/${tenantSlug}/courses`),
    },
    {
      title: 'Updates',
      href: `/t/${tenantSlug}/announcements`,
      icon: Megaphone,
      match: (path: string) => path.startsWith(`/t/${tenantSlug}/announcements`),
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 pb-[env(safe-area-inset-bottom,0px)]"
    >
      <div className="flex items-stretch justify-around px-1">
        {items.map((item) => {
          const isActive = pathname ? item.match(pathname) : false;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 min-h-[56px] min-w-[44px] text-[11px] font-medium transition-colors',
                isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                  isActive ? 'bg-primary/12' : '',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              </span>
              <span className="truncate leading-none">{item.title}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
