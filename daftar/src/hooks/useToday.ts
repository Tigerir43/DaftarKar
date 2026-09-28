import { useEffect, useState } from 'react';
import { todayISO } from '@/lib/dates';

/** Current local date; re-renders automatically when the day changes (app left open past midnight). */
export function useToday(): string {
  const [today, setToday] = useState(todayISO());
  useEffect(() => {
    const t = setInterval(() => {
      const now = todayISO();
      setToday((prev) => (prev === now ? prev : now));
    }, 60_000);
    return () => clearInterval(t);
  }, []);
  return today;
}
