'use client';

import { Input, type InputProps } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import * as React from 'react';

export interface PasswordInputProps extends Omit<InputProps, 'type'> {}

/**
 * Password input with a subtle animated eye visibility toggle.
 */
const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, disabled, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          disabled={disabled}
          className={cn('pr-10', className)}
          {...props}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className={cn(
            'absolute right-1.5 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring active:scale-95 disabled:pointer-events-none disabled:opacity-50',
          )}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="h-4 w-4 overflow-visible"
          >
            {/* Outer eye contour */}
            <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
            {/* Pupil with subtle scale transition */}
            <circle
              cx="12"
              cy="12"
              r="3"
              className={cn(
                'origin-center transition-all duration-200 ease-out',
                visible ? 'scale-100 opacity-100' : 'scale-75 opacity-60',
              )}
            />
            {/* Animated diagonal slash when hidden */}
            <line
              x1="3"
              y1="3"
              x2="21"
              y2="21"
              strokeDasharray="26"
              strokeDashoffset={visible ? 26 : 0}
              className={cn(
                'transition-[stroke-dashoffset,opacity] duration-200 ease-out',
                visible ? 'opacity-0' : 'opacity-100',
              )}
            />
          </svg>
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';

export { PasswordInput };
