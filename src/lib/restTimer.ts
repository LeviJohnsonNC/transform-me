// Deadlines rather than decrementing counters: background tabs and suspended
// PWAs may stop JavaScript entirely. Wall-clock time still elapses.
export const restStorageKey = (sessionId: string) => `transform-me:rest:${sessionId}`;

export function readRestDeadline(sessionId: string | undefined): number | null {
  if (!sessionId) return null;
  try {
    const raw = localStorage.getItem(restStorageKey(sessionId));
    if (raw === null) return null;
    const deadline = Number(raw);
    return Number.isFinite(deadline) && deadline > 0 ? deadline : null;
  } catch { return null; }
}

export function writeRestDeadline(sessionId: string, deadline: number | null): void {
  try {
    if (deadline === null) localStorage.removeItem(restStorageKey(sessionId));
    else localStorage.setItem(restStorageKey(sessionId), String(deadline));
  } catch { /* storage is optional; live countdown still works */ }
}

export function secondsRemaining(deadline: number | null, now = Date.now()): number {
  return deadline === null ? 0 : Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
