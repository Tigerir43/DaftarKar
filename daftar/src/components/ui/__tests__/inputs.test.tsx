import { describe, expect, it } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { AmountInput } from '../AmountInput';
import { DatePicker } from '../DatePicker';
import { Field } from '../Field';

function AmountHarness() {
  const [v, setV] = useState<number | null>(null);
  return (
    <>
      <Field label="مبلغ">
        <AmountInput value={v} onChange={setV} />
      </Field>
      <output data-testid="value">{v ?? 'null'}</output>
    </>
  );
}

function DateHarness() {
  const [v, setV] = useState<string | null>(null);
  return (
    <>
      <Field label="تاریخ">
        <DatePicker value={v} onChange={setV} />
      </Field>
      <output data-testid="value">{v ?? 'null'}</output>
    </>
  );
}

describe('form inputs', () => {
  it('amount input accepts Persian digits, formats with separators and stores an integer', () => {
    render(<AmountHarness />);
    const input = screen.getByLabelText('مبلغ') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '۱۵۰۰۰۰۰' } });
    expect(screen.getByTestId('value').textContent).toBe('1500000');
    expect(input.value).toBe('۱٬۵۰۰٬۰۰۰');
    expect(screen.getByText('یک میلیون و پانصد هزار تومان')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'abc' } });
    expect(screen.getByTestId('value').textContent).toBe('null');
  });

  it('date picker parses typed Jalali dates into ISO and rejects invalid ones', () => {
    render(<DateHarness />);
    const input = screen.getByLabelText('تاریخ') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '1405/7/6' } });
    fireEvent.blur(input);
    expect(screen.getByTestId('value').textContent).toBe('2026-09-28');
    expect(screen.getByText('دوشنبه ۶ مهر ۱۴۰۵')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '1404/12/30' } });
    fireEvent.blur(input);
    expect(screen.getByText(/تاریخ نامعتبر است/)).toBeInTheDocument();
    expect(screen.getByTestId('value').textContent).toBe('2026-09-28');
  });
});
