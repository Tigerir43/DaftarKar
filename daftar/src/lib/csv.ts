import { isDesktop, saveFileDesktop } from './desktop';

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

/** Saves a file for the user. Resolves to false if the desktop "Save as" dialog was cancelled. */
export async function downloadFile(content: string | Blob, fileName: string, mime = 'text/plain;charset=utf-8'): Promise<boolean> {
  // WebView2 has no browser download bar: the desktop app writes the file via the native save dialog
  if (isDesktop) return saveFileDesktop(fileName, content instanceof Blob ? await content.text() : content);
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
