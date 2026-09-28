import { forwardRef, useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { formatNumber } from '@/lib/digits';
import { getCurrencyLabel, parseAmount } from '@/lib/money';
import { numberToWords } from '@/lib/words';
import { inputClass, useFieldProps } from './Field';

interface Props {
  value: number | null;
  onChange: (value: number | null) => void;
  id?: string;
  invalid?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  showWords?: boolean;
  allowNegative?: boolean;
  className?: string;
  'aria-describedby'?: string;
}

/**
 * Money input: accepts Persian or Latin digits, shows thousands separators while typing,
 * offers a quick "000" button and spells the amount out in Persian words.
 */
export const AmountInput = forwardRef<HTMLInputElement, Props>(function AmountInput(
  { value, onChange, id, invalid, placeholder = '۰', autoFocus, showWords = true, allowNegative, className, ...rest },
  ref,
) {
  const f = useFieldProps(id);
  const [text, setText] = useState(value == null ? '' : format(value));
  const [negative, setNegative] = useState(value != null && value < 0);

  useEffect(() => {
    const parsed = parseSigned(text, negative);
    if (parsed !== value) {
      setText(value == null ? '' : format(Math.abs(value)));
      setNegative(value != null && value < 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function update(raw: string, neg = negative) {
    const cleaned = raw.replace(/[^\d۰-۹٠-٩]/g, '');
    const n = parseAmount(cleaned);
    setText(n == null ? '' : format(n));
    onChange(n == null ? null : neg ? -n : n);
  }

  return (
    <div className={className}>
      <div className="relative">
        <input
          ref={ref}
          id={f.id}
          aria-describedby={rest['aria-describedby'] ?? f['aria-describedby']}
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          autoFocus={autoFocus}
          aria-invalid={invalid || f.invalid || undefined}
          placeholder={placeholder}
          value={text}
          onChange={(e) => update(e.target.value)}
          className={cn(inputClass, 'num h-11 ps-24 pe-3.5 text-left text-base font-semibold tracking-wide', allowNegative && 'pe-12')}
        />
        {allowNegative && (
          <button
            type="button"
            onClick={() => {
              setNegative(!negative);
              update(text, !negative);
            }}
            className={cn('absolute top-1/2 right-2 -translate-y-1/2 rounded-md px-2 py-0.5 text-sm font-bold', negative ? 'bg-danger-soft text-danger-ink' : 'bg-surface-2 text-fg-muted')}
            aria-label={negative ? 'منفی' : 'مثبت'}
          >
            {negative ? '−' : '+'}
          </button>
        )}
        <div className="absolute inset-y-0 left-1.5 flex items-center gap-1">
          <button
            type="button"
            tabIndex={-1}
            onClick={() => update((text || '1') + '000')}
            className="rounded-md bg-surface-2 px-1.5 py-0.5 text-xs text-fg-muted hover:text-fg"
            aria-label="افزودن سه صفر"
          >
            ۰۰۰+
          </button>
          <span className="px-1 text-xs text-fg-subtle">{getCurrencyLabel()}</span>
        </div>
      </div>
      {showWords && value != null && value !== 0 && (
        <p className="mt-1 text-xs text-fg-subtle">
          {negative ? 'منفی ' : ''}
          {numberToWords(Math.abs(value))} {getCurrencyLabel()}
        </p>
      )}
    </div>
  );
});

function format(n: number) {
  return formatNumber(n);
}

function parseSigned(text: string, neg: boolean): number | null {
  const n = parseAmount(text);
  return n == null ? null : neg ? -n : n;
}
