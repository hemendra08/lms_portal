import { describe, expect, it } from 'vitest';
import { cn } from '../src/lib/utils';

describe('Frontend Foundation & Utilities', () => {
  it('cn helper merges Tailwind classes cleanly without conflicts', () => {
    const result = cn('px-2 py-1', 'bg-red-500', 'px-4');
    expect(result).toBe('py-1 bg-red-500 px-4');
  });

  it('cn handles conditional falsy values', () => {
    const condition = false;
    const result = cn('base-class', condition && 'hidden-class', undefined, null);
    expect(result).toBe('base-class');
  });
});
