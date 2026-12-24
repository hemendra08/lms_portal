'use client';

import { cn } from '@/lib/utils';
import { sanitizeHref } from '@learnsphere/shared';
import * as React from 'react';

interface OrgAvatarProps {
  name: string;
  logo?: string | null | undefined;
  className?: string;
}

export function OrgAvatar({ name, logo, className }: OrgAvatarProps) {
  const [failedLogo, setFailedLogo] = React.useState<string | null>(null);
  const safeLogo = sanitizeHref(logo);

  if (safeLogo && failedLogo !== safeLogo) {
    return (
      <img
        src={safeLogo}
        alt={name}
        onError={() => setFailedLogo(safeLogo)}
        className={cn('rounded-xl object-cover border border-border/70 bg-card shrink-0', className)}
      />
    );
  }

  return (
    <div
      className={cn(
        'flex items-center justify-center rounded-xl bg-primary/10 text-primary font-bold border border-primary/15 shrink-0',
        className,
      )}
    >
      {name ? name.substring(0, 1).toUpperCase() : 'O'}
    </div>
  );
}
