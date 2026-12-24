'use client';

import { Button } from '@/components/ui/button';
import { Moon, Sun } from 'lucide-react';
import * as React from 'react';

const STORAGE_KEY = 'color-scheme';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function getStoredScheme(): 'light' | 'dark' | null {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}

function applyScheme(stored: 'light' | 'dark' | null) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = stored ?? 'light dark';
  }
  const isDark = stored ? stored === 'dark' : getSystemPrefersDark();
  document.documentElement.classList.toggle('dark', isDark);
  return isDark;
}

export function ThemeToggle() {
  const [isDark, setIsDark] = React.useState(false);

  React.useEffect(() => {
    const sync = () => {
      setIsDark(applyScheme(getStoredScheme()));
    };
    sync();

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = () => {
      if (!getStoredScheme()) {
        sync();
      }
    };
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        sync();
      }
    };

    mq.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      mq.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleToggle = () => {
    const currentStored = getStoredScheme();
    const currentlyDark = currentStored ? currentStored === 'dark' : getSystemPrefersDark();
    const target: 'light' | 'dark' = currentlyDark ? 'light' : 'dark';
    const systemDark = getSystemPrefersDark();
    const systemScheme: 'light' | 'dark' = systemDark ? 'dark' : 'light';

    const nextStored = target === systemScheme ? null : target;
    try {
      if (nextStored) {
        localStorage.setItem(STORAGE_KEY, nextStored);
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Continue applying scheme in memory if storage is blocked
    }

    setIsDark(applyScheme(nextStored));
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className="h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}
