'use client';

import { MobileNav } from '@/components/navigation/mobile-nav';
import { TenantSwitcher } from '@/components/navigation/tenant-switcher';
import { NotificationBell } from '@/components/notifications/notification-bell';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useQueryClient } from '@tanstack/react-query';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { signOut, useSession } from '@/lib/auth-client';
import { ArrowLeft, Building, ChevronRight, Home, LogOut, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

interface HeaderProps {
  currentTenantSlug?: string;
  currentTenantName?: string;
  userRole?: string;
  isFocusMode?: boolean;
}

const SECTION_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  'my-learning': 'My Learning',
  courses: 'Courses',
  new: 'New',
  edit: 'Edit',
  builder: 'Course Builder',
  learn: 'Learning Player',
  roster: 'Roster',
  assignments: 'Assignments',
  announcements: 'Announcements',
  notifications: 'Notifications',
  quizzes: 'Quizzes',
  take: 'Take Quiz',
  attempts: 'Attempt Review',
  members: 'Members',
  settings: 'Settings',
};

function getWorkspaceBreadcrumbs(pathname: string, tenantSlug?: string) {
  if (!tenantSlug) return [];
  const prefix = `/t/${tenantSlug}`;
  if (!pathname.startsWith(prefix)) return [];
  const segments = pathname.slice(prefix.length).split('/').filter(Boolean);

  const crumbs: Array<{ label: string; href: string }> = [];
  let accPath = prefix;

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg) continue;
    accPath += `/${seg}`;
    const mapped = SECTION_LABELS[seg];
    if (mapped) {
      crumbs.push({ label: mapped, href: accPath });
    } else if (i === 1 && segments[0] === 'courses') {
      crumbs.push({ label: 'Course', href: accPath });
    } else if (i === 1 && segments[0] === 'quizzes') {
      crumbs.push({ label: 'Quiz', href: accPath });
    }
  }

  return crumbs;
}

export function Header({
  currentTenantSlug,
  currentTenantName,
  userRole,
  isFocusMode = false,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { data: session } = useSession();

  const breadcrumbs = getWorkspaceBreadcrumbs(pathname, currentTenantSlug);

  const handleSignOut = async () => {
    await signOut();
    queryClient.clear();
    router.push('/login');
    router.refresh();
  };

  const userInitials = session?.user?.name
    ? session.user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .substring(0, 2)
    : 'U';

  return (
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between gap-2 border-b border-border/70 bg-background/85 px-3 sm:px-4 md:px-8 backdrop-blur-md pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0 flex-1">
        {currentTenantSlug && (
          <MobileNav
            tenantSlug={currentTenantSlug}
            userRole={userRole}
            tenantName={currentTenantName}
          />
        )}

        {isFocusMode && currentTenantSlug ? (
          <Button variant="ghost" size="sm" asChild className="gap-1.5 text-muted-foreground">
            <Link
              href={
                pathname.includes('/quizzes/')
                  ? `/t/${currentTenantSlug}/quizzes`
                  : `/t/${currentTenantSlug}/my-learning`
              }
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Exit Focus Mode</span>
            </Link>
          </Button>
        ) : (
          currentTenantSlug && (
            <TenantSwitcher
              currentTenantSlug={currentTenantSlug}
              currentTenantName={currentTenantName}
            />
          )
        )}

        {!isFocusMode && breadcrumbs.length > 0 && (
          <nav
            aria-label="Breadcrumb"
            className="hidden lg:flex items-center gap-1.5 text-xs text-muted-foreground pl-2"
          >
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <span key={crumb.href} className="flex items-center gap-1.5">
                  <ChevronRight className="h-3.5 w-3.5 opacity-50" />
                  {isLast ? (
                    <span className="font-medium text-foreground">{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href} className="hover:text-foreground transition-colors">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <ThemeToggle />
        <NotificationBell tenantSlug={currentTenantSlug} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-11 w-11 md:h-9 md:w-9 rounded-full">
              <Avatar className="h-9 w-9 border border-border">
                <AvatarImage
                  src={session?.user?.image || undefined}
                  alt={session?.user?.name || 'User'}
                />
                <AvatarFallback className="bg-primary/10 text-primary font-semibold text-xs">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56 p-1.5" align="end">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-semibold leading-none text-foreground">
                  {session?.user?.name || 'User'}
                </p>
                {session?.user?.email && (
                  <p className="text-xs leading-none text-muted-foreground truncate">
                    {session.user.email}
                  </p>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/" className="flex items-center gap-2 cursor-pointer">
                <Home className="h-4 w-4 text-muted-foreground" />
                <span>Home</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/organizations" className="flex items-center gap-2 cursor-pointer">
                <Building className="h-4 w-4 text-muted-foreground" />
                <span>My Organizations</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/profile" className="flex items-center gap-2 cursor-pointer">
                <User className="h-4 w-4 text-muted-foreground" />
                <span>Profile Settings</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleSignOut}
              className="flex items-center gap-2 text-destructive focus:text-destructive cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
