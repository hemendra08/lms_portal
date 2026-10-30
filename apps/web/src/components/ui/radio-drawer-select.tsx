'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export interface RadioDrawerOption {
  value: string;
  label: string;
}

export interface RadioDrawerSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: RadioDrawerOption[];
  className?: string;
  name?: string;
}

/**
 * RadioDrawerSelect Component
 *
 * An interactive, animated drawer-style select built with pure CSS transitions
 * and accessible radio inputs. The drawer smoothly expands on hover or click,
 * rotating the indicator chevron and allowing the user to select an option.
 */
export function RadioDrawerSelect({
  value,
  onChange,
  options,
  className,
  name = 'radio-drawer-option',
}: RadioDrawerSelectProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value) || options[0];

  // Close when clicking outside
  React.useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div
      ref={containerRef}
      className={cn('relative inline-block w-fit select-none font-sans group', className)}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
    >
      {/* Selected Header Trigger */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
        className={cn(
          'min-w-[150px] bg-[#2a2f3b] hover:bg-[#323741] text-white px-3.5 py-2 rounded-md',
          'flex items-center justify-between gap-3 text-sm font-medium shadow-sm cursor-pointer',
          'transition-all duration-300 relative z-20 border border-slate-700/50'
        )}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : 'Select...'}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          height="1em"
          viewBox="0 0 512 512"
          className={cn(
            'h-2.5 w-3.5 shrink-0 fill-white transition-transform duration-300',
            isOpen ? 'rotate-0' : '-rotate-90'
          )}
          aria-hidden="true"
        >
          <path d="M233.4 406.6c12.5 12.5 32.8 12.5 45.3 0l192-192c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L256 338.7 86.6 169.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l192 192z" />
        </svg>
      </div>

      {/* Drawer Options List */}
      <div
        className={cn(
          'absolute left-0 right-0 top-full mt-1 bg-[#2a2f3b] rounded-md p-1 flex flex-col gap-0.5',
          'shadow-xl z-30 transition-all duration-300 ease-out border border-slate-700/50',
          isOpen
            ? 'opacity-100 translate-y-0 pointer-events-auto visible'
            : 'opacity-0 -translate-y-2 pointer-events-none invisible'
        )}
        role="radiogroup"
      >
        {options.map((opt) => {
          const isChecked = opt.value === value;
          // Hide currently checked option from dropdown list (matches the snippet's :checked + label { display: none })
          if (isChecked) return null;

          return (
            <div key={opt.value} className="relative">
              <input
                id={`${name}-${opt.value}`}
                name={name}
                type="radio"
                value={opt.value}
                checked={isChecked}
                onChange={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className="sr-only"
              />
              <label
                htmlFor={`${name}-${opt.value}`}
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={cn(
                  'block w-full px-3 py-1.5 rounded text-sm text-white/90 hover:text-white',
                  'bg-[#2a2f3b] hover:bg-[#323741] transition-colors duration-200 cursor-pointer text-left'
                )}
              >
                {opt.label}
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );
}
