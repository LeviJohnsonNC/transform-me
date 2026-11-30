// @vitest-environment jsdom
import { act, renderHook, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useRestTimer } from './useRestTimer';
import { restStorageKey, formatCountdown, secondsRemaining } from '@/lib/restTimer';

describe('session rest timer', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-30T18:00:00Z')); });
  afterEach(() => { cleanup(); vi.useRealTimers(); localStorage.clear(); });

  it('recovers elapsed time on remount, extends, and clears the deadline', () => {
    const first = renderHook(() => useRestTimer('s1'));
    act(() => first.result.current.start(90));
    expect(first.result.current.remaining).toBe(90);
    first.unmount();
    vi.setSystemTime(Date.now() + 40000);
    const next = renderHook(() => useRestTimer('s1'));
    expect(next.result.current.remaining).toBe(50);
    act(() => next.result.current.add30());
    expect(next.result.current.remaining).toBe(80);
    act(() => vi.advanceTimersByTime(81000));
    expect(next.result.current.remaining).toBe(0);
    expect(next.result.current.deadline).not.toBeNull();
    act(() => next.result.current.clear());
    expect(localStorage.getItem(restStorageKey('s1'))).toBeNull();
  });
  it('keeps timers scoped to their session and catches up on visibility change', () => {
    const hook = renderHook(({ id }) => useRestTimer(id), { initialProps: { id: 's1' } });
    act(() => hook.result.current.start(120));
    hook.rerender({ id: 's2' });
    expect(hook.result.current.deadline).toBeNull();
    hook.rerender({ id: 's1' });
    vi.setSystemTime(Date.now() + 60000);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(hook.result.current.remaining).toBe(60);
    expect(formatCountdown(65)).toBe('1:05');
    expect(secondsRemaining(null)).toBe(0);
  });
});
