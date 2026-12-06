import { useEffect, useState } from 'react';

const LEGACY_HOLD_DURATION_MS = 5 * 60 * 1000;

// Use the API deadline; derive it from creation time for older API responses.
export function useCountdown(holdUntil, createdAt) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const apiDeadline = Date.parse(holdUntil);
  const createdTime = Date.parse(createdAt);
  const deadline = Number.isFinite(apiDeadline)
    ? apiDeadline
    : Number.isFinite(createdTime)
      ? createdTime + LEGACY_HOLD_DURATION_MS
      : Number.NaN;

  if (!Number.isFinite(deadline)) return 0;
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}
