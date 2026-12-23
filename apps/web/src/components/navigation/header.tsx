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
import { signOut, useSession } from '@/lib/auth-client';
import { Building, LogOut, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface HeaderProps {
  currentTenantSlug?: string;
  currentTenantName?: string;
  userRole?: string;
}

export function Header({ currentTenantSlug, currentTenantName, userRole }: HeaderProps) {
  const router = useRouter();
  const { data: session } = useSession();

  const handleSignOut = async () => {
    await signOut();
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
    <header className="sticky top-0 z-40 flex h-16 w-full items-center justify-between gap-2 border-b border-border bg-card/85 px-3 sm:px-4 md:px-6 backdrop-blur pt-[env(safe-area-inset-top,0px)]">
      <div className="flex items-center gap-1.5 sm:gap-4 min-w-0 flex-1">
        {currentTenantSlug && (
          <MobileNav
            tenantSlug={currentTenantSlug}
            userRole={userRole}
            tenantName={currentTenantName}
          />
        )}
        {currentTenantSlug && (
          <TenantSwitcher
            currentTenantSlug={currentTenantSlug}
            currentTenantName={currentTenantName}
          />
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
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
                  {session?.user?.name || 'Authenticated User'}
                </p>
                <p className="text-xs leading-none text-muted-foreground truncate">
                  {session?.user?.email || 'user@learnsphere.local'}
                </p>
                {userRole && (
                  <p className="text-[10px] font-semibold text-primary uppercase pt-1">
                    Role: {userRole}
                  </p>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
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
