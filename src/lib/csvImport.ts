import { Transaction, TransactionType } from '../types/finance';

/** Splits CSV text into rows of cells. Handles quotes, escaped quotes ("") and newlines inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const HEADER_ALIASES: Record<string, keyof ParsedRow> = {
  date: 'date',
  type: 'type',
  category: 'category',
  amount: 'amount',
  'payment method': 'paymentMethod',
  paymentmethod: 'paymentMethod',
  payment: 'paymentMethod',
  note: 'note',
  notes: 'note',
  id: 'id',
};

interface ParsedRow {
  date: string;
  type: string;
  category: string;
  amount: string;
  paymentMethod: string;
  note: string;
  id: string;
}

/** Accepts YYYY-MM-DD, YYYY/MM/DD and DD/MM/YYYY. Returns YYYY-MM-DD or null. */
function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  let match = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) {
    [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  } else {
    match = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (!match) return null;
    [d, m, y] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Stable id for rows without one, so importing the same file twice adds nothing new. */
function stableId(parts: string[]): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const str = parts.join('|');
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
  }
  return `csv-${h1.toString(16)}${h2.toString(16)}`;
}

export interface CsvImportResult {
  transactions: Transaction[];
  invalidRows: number;
}

/**
 * Reads a Spendly CSV export (or any CSV with Date, Type, Category, Amount columns)
 * and turns each valid row into a Transaction.
 */
export function parseTransactionsCsv(text: string): CsvImportResult {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  if (rows.length < 2) {
    throw new Error('The file has no entries.');
  }

  const columns = rows[0].map((h) => HEADER_ALIASES[h.trim().toLowerCase()]);
  for (const required of ['date', 'type', 'category', 'amount'] as const) {
    if (!columns.includes(required)) {
      throw new Error(`Missing "${required}" column. Use a file from Spendly's Export CSV.`);
    }
  }

  const now = new Date().toISOString();
  const transactions: Transaction[] = [];
  let invalidRows = 0;

  for (const cells of rows.slice(1)) {
    const row: ParsedRow = { date: '', type: '', category: '', amount: '', paymentMethod: '', note: '', id: '' };
    columns.forEach((key, i) => {
      if (key) row[key] = (cells[i] ?? '').trim();
    });

    const date = normalizeDate(row.date);
    const type = row.type.toLowerCase() as TransactionType;
    const amount = Number(row.amount.replace(/[^0-9.-]/g, ''));

    if (!date || (type !== 'income' && type !== 'expense') || !row.category || !(amount > 0)) {
      invalidRows++;
      continue;
    }

    const paymentMethod = row.paymentMethod || 'Cash';
    transactions.push({
      id: row.id || stableId([date, type, row.category, amount.toFixed(2), paymentMethod, row.note]),
      date,
      type,
      amount,
      category: row.category,
      paymentMethod,
      note: row.note,
      createdAt: now,
      updatedAt: now,
      syncStatus: 'pending',
    });
  }

  return { transactions, invalidRows };
}
