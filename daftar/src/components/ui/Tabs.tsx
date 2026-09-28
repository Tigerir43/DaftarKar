import type { ReactNode } from 'react';
import * as T from '@radix-ui/react-tabs';
import { cn } from '@/lib/cn';
import { faDigits } from '@/lib/digits';

export function Tabs({ tabs, defaultValue, value, onValueChange }: { tabs: { value: string; label: string; count?: number; content: ReactNode }[]; defaultValue?: string; value?: string; onValueChange?: (v: string) => void }) {
  return (
    <T.Root defaultValue={defaultValue ?? tabs[0]?.value} value={value} onValueChange={onValueChange} dir="rtl">
      <T.List className="-mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0" aria-label="بخش‌ها">
        {tabs.map((t) => (
          <T.Trigger
            key={t.value}
            value={t.value}
            className={cn(
              'relative shrink-0 px-3 py-2.5 text-sm font-medium whitespace-nowrap text-fg-subtle transition-colors hover:text-fg',
              'data-[state=active]:text-primary-ink data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-primary',
            )}
          >
            {t.label}
            {t.count != null && <span className="num ms-1.5 rounded-full bg-surface-2 px-1.5 text-[0.7rem] text-fg-subtle">{faDigits(t.count)}</span>}
          </T.Trigger>
        ))}
      </T.List>
      {tabs.map((t) => (
        <T.Content key={t.value} value={t.value} className="focus-visible:outline-none">
          {t.content}
        </T.Content>
      ))}
    </T.Root>
  );
}
