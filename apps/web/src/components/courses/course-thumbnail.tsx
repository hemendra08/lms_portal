'use client';

import { cn } from '@/lib/utils';
import { sanitizeHref } from '@learnsphere/shared';
import * as React from 'react';

interface CourseThumbnailProps {
  title: string;
  thumbnailUrl?: string | null | undefined;
  className?: string;
}

export function CourseThumbnail({ title, thumbnailUrl, className }: CourseThumbnailProps) {
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const safeUrl = sanitizeHref(thumbnailUrl);

  if (!safeUrl || failedUrl === safeUrl) {
    return null;
  }

  return (
    <div className={cn('aspect-video w-full overflow-hidden bg-muted border-b border-border/60', className)}>
      <img
        src={safeUrl}
        alt={title}
        onError={() => setFailedUrl(safeUrl)}
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}
