export type CsvColumn<T> = { header: string; value: (row: T) => string | number | null | undefined };

function escapeCell(v: string | number | null | undefined): string {
  if (v == null) return '';
  let s = String(v);
  // neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map((c) => escapeCell(c.header)).join(',')];
  for (const r of rows) lines.push(columns.map((c) => escapeCell(c.value(r))).join(','));
  // BOM so Excel opens UTF-8 Persian text correctly
  return '﻿' + lines.join('\r\n');
}

export function downloadFile(content: string | Blob, fileName: string, mime = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
