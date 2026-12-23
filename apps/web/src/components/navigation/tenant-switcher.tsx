'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OrgAvatar } from '@/components/ui/org-avatar';
import { useUserOrganizations } from '@/lib/tenancy-query';
import { useQueryClient } from '@tanstack/react-query';
import { Check, ChevronsUpDown, PlusCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface TenantSwitcherProps {
  currentTenantSlug?: string | undefined;
  currentTenantName?: string | undefined;
}

export function TenantSwitcher({ currentTenantSlug, currentTenantName }: TenantSwitcherProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: userOrgs, isLoading } = useUserOrganizations();

  const currentOrg = userOrgs?.find((org) => org.organizationSlug === currentTenantSlug);

  const handleSwitch = (newSlug: string) => {
    if (newSlug === currentTenantSlug) return;
    // Requirement 4: Clear all tenant-dependent queries to prevent stale data bleed
    queryClient.clear();
    router.push(`/t/${newSlug}/dashboard`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="flex h-11 sm:h-10 w-full max-w-[165px] sm:max-w-[240px] min-w-0 items-center justify-between gap-2 border-border bg-card px-2.5 sm:px-3 text-left font-normal shadow-sm hover:bg-accent"
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <OrgAvatar
              name={currentTenantName || currentOrg?.organizationName || 'Organization'}
              logo={currentOrg?.logo}
              className="h-6 w-6 rounded-md text-xs"
            />
            <div className="truncate">
              <div className="truncate text-xs font-semibold leading-tight text-foreground">
                {currentTenantName || currentOrg?.organizationName || 'Select Organization'}
              </div>
              {currentOrg && (
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider">
                  {currentOrg.role}
                </div>
              )}
            </div>
          </div>
          <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64 max-w-[calc(100vw-1.5rem)] p-1.5" align="start">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Organizations
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {isLoading ? (
          <div className="p-2 text-xs text-muted-foreground">Loading organizations...</div>
        ) : userOrgs && userOrgs.length > 0 ? (
          userOrgs.map((org) => {
            const isSelected = org.organizationSlug === currentTenantSlug;
            return (
              <DropdownMenuItem
                key={org.organizationId}
                onClick={() => handleSwitch(org.organizationSlug)}
                className="flex items-center justify-between py-2 cursor-pointer"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <OrgAvatar
                    name={org.organizationName}
                    logo={org.logo}
                    className="h-5 w-5 rounded text-[10px]"
                  />
                  <span className="truncate text-sm font-medium">{org.organizationName}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                    {org.role}
                  </Badge>
                  {isSelected && <Check className="h-4 w-4 text-primary" />}
                </div>
              </DropdownMenuItem>
            );
          })
        ) : (
          <div className="p-2 text-xs text-muted-foreground">No organizations found</div>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link
            href="/organizations/new"
            className="flex items-center gap-2 text-primary text-sm font-medium cursor-pointer"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Create Organization</span>
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
