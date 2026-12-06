import { useEffect } from 'react';
import { useSettings } from '@/store/data';
import { setDigitStyle } from '@/lib/digits';
import { setCurrencyLabel } from '@/lib/money';
import { setDateStyle } from '@/lib/dates';
import { syncSystemBars } from '@/platform/lifecycle';

/** Applies appearance settings (theme, density, font scale) and number formatting preferences. */
export function applyFormatting(settings: { digitStyle: 'fa' | 'en'; currencyLabel: string; dateFormat: 'long' | 'short' }) {
  setDigitStyle(settings.digitStyle);
  setDateStyle(settings.dateFormat);
  setCurrencyLabel(settings.currencyLabel);
}

export function ThemeSync() {
  const s = useSettings();
  applyFormatting(s);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.density = s.density;
    root.dataset.font = s.fontScale;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'system' && mq.matches);
      root.classList.toggle('dark', dark);
      root.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0b1020' : '#f5f6fa');
      syncSystemBars(dark);
      try {
        localStorage.setItem('daftar.theme', dark ? 'dark' : 'light');
      } catch {
        /* ignore */
      }
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.density, s.fontScale]);
  return null;
}
