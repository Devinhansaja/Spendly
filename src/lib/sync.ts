import { Budget, Transaction } from '../types/finance';
import { getAllBudgets, getAllTransactions, getSettings, reconcileSyncedState, saveSettings } from './db';

/** Spendly's sync API runs on Vercel. Other origins (GitHub Pages, local dev) call it there. */
const VERCEL_ORIGIN = 'https://spendly-fawn-seven.vercel.app';
const API_URL = `${
  typeof location !== 'undefined' && location.origin === VERCEL_ORIGIN ? '' : VERCEL_ORIGIN
}/api/sync`;

export interface SyncOutcome {
  ok: boolean;
  pushedCount: number;
  pulledCount: number;
  message: string;
  timestamp: string;
}

async function readError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data?.error || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

/** Checks a sync password against the server without changing anything. */
export async function testSyncPassword(password: string): Promise<{ ok: boolean; message: string }> {
  if (!password.trim()) return { ok: false, message: 'Enter your sync password first.' };
  try {
    const res = await fetch(API_URL, { headers: { 'x-spendly-password': password.trim() } });
    if (!res.ok) return { ok: false, message: await readError(res) };
    return { ok: true, message: 'Connected to the Spendly database ✓' };
  } catch (err) {
    return { ok: false, message: `Connection failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}

let inFlight: Promise<SyncOutcome> | null = null;

/**
 * Sends local changes to the database and pulls every entry back.
 * Calls made while a sync is running share that sync instead of starting another.
 */
export function syncNow(): Promise<SyncOutcome> {
  if (!inFlight) {
    inFlight = runSync().finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function runSync(): Promise<SyncOutcome> {
  const now = new Date().toISOString();
  const fail = (message: string): SyncOutcome => ({ ok: false, pushedCount: 0, pulledCount: 0, message, timestamp: now });

  const settings = await getSettings();
  const password = settings.syncPassword.trim();
  if (!password) return fail('Sync is off. Add your sync password in Settings.');
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return fail('Offline. Changes are saved on this device and will sync when you are back online.');
  }

  const allLocal = await getAllTransactions(true);
  const changed = allLocal.filter((t) => t.syncStatus !== 'synced');
  const budgets = await getAllBudgets();

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-spendly-password': password },
      body: JSON.stringify({ transactions: changed, budgets }),
    });
    if (!res.ok) throw new Error(await readError(res));

    const payload = (await res.json()) as {
      acknowledgedIds: string[];
      deletedIds: string[];
      transactions: Transaction[];
      budgets: Budget[];
      serverTime: string;
    };

    await reconcileSyncedState(payload.acknowledgedIds, payload.deletedIds, payload.transactions, payload.budgets, {
      pruneMissing: true,
    });
    await saveSettings({ lastSyncAt: payload.serverTime });

    return {
      ok: true,
      pushedCount: changed.length,
      pulledCount: payload.transactions.length,
      message: changed.length ? `Synced ${changed.length} change(s) ✓` : 'Up to date ✓',
      timestamp: payload.serverTime,
    };
  } catch (err) {
    return fail(`Sync error: ${err instanceof Error ? err.message : String(err)}`);
  }
}
