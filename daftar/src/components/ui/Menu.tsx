import type { ReactNode } from 'react';
import * as DM from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  hidden?: boolean;
}

export function Menu({ items, trigger, label = 'گزینه‌های بیشتر', align = 'end' }: { items: (MenuItem | 'sep')[]; trigger?: ReactNode; label?: string; align?: 'start' | 'end' }) {
  const visible = items.filter((i) => i === 'sep' || !i.hidden);
  return (
    <DM.Root dir="rtl" modal={false}>
      <DM.Trigger asChild>
        {trigger ?? (
          <button
            type="button"
            aria-label={label}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-fg-subtle hover:bg-surface-2 hover:text-fg data-[state=open]:bg-surface-2"
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="size-4" />
          </button>
        )}
      </DM.Trigger>
      <DM.Portal>
        <DM.Content
          align={align}
          sideOffset={6}
          className="z-[60] min-w-44 rounded-xl border border-line bg-surface p-1 shadow-pop animate-pop"
          onClick={(e) => e.stopPropagation()}
        >
          {visible.map((item, i) =>
            item === 'sep' ? (
              <DM.Separator key={`s${i}`} className="my-1 h-px bg-line" />
            ) : (
              <DM.Item
                key={item.label}
                disabled={item.disabled}
                onSelect={item.onSelect}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none data-[disabled]:opacity-40 data-[highlighted]:bg-surface-2',
                  item.danger ? 'text-danger' : 'text-fg',
                )}
              >
                {item.icon && <span className="text-fg-subtle [&>svg]:size-4">{item.icon}</span>}
                {item.label}
              </DM.Item>
            ),
          )}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
