import { Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputClass } from './Field';

export function SearchInput({ value, onChange, placeholder = 'جستجو…', className, label }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; label?: string }) {
  return (
    <div className={cn('relative min-w-0', className)}>
      <Search className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        className={cn(inputClass, 'h-10 ps-9 pe-8 [&::-webkit-search-cancel-button]:hidden')}
      />
      {value && (
        <button type="button" onClick={() => onChange('')} className="absolute top-1/2 left-2 grid size-6 -translate-y-1/2 place-items-center rounded text-fg-subtle hover:text-fg" aria-label="پاک کردن جستجو">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
