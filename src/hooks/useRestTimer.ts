import { useEffect, useState } from 'react';
import { readRestDeadline, writeRestDeadline, secondsRemaining } from '@/lib/restTimer';

/** Per-session, per-device countdown. Recompute from the clock after a
 * background pause; storage contains no workout results or personal details. */
export function useRestTimer(sessionId: string | undefined) {
  const [stored, setStored] = useState(() => ({ sessionId, deadline: readRestDeadline(sessionId) }));
  const [now, setNow] = useState(Date.now);
  const deadline = stored.sessionId === sessionId ? stored.deadline : readRestDeadline(sessionId);

  useEffect(() => {
    setStored({ sessionId, deadline: readRestDeadline(sessionId) });
    setNow(Date.now());
  }, [sessionId]);

  useEffect(() => {
    if (deadline === null) return;
    const refresh = () => setNow(Date.now());
    refresh();
    // Refresh immediately after switching apps, even if the interval was suspended.
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const tick = window.setInterval(() => {
      refresh();
      if (deadline <= Date.now()) window.clearInterval(tick);
    }, 1000);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deadline]);

  const update = (next: number | null) => {
    if (!sessionId) return;
    writeRestDeadline(sessionId, next);
    setStored({ sessionId, deadline: next });
    setNow(Date.now());
  };
  return {
    deadline,
    remaining: secondsRemaining(deadline, now),
    start: (seconds: number, startedAt = Date.now()) => update(startedAt + seconds * 1000),
    add30: () => update(Math.max(deadline ?? 0, Date.now()) + 30000),
    clear: () => update(null),
  };
}
