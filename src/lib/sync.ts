import { Budget, Transaction } from '../types/finance';
import {
  getAllBudgets,
  getAllTransactions,
  getSettings,
  reconcileSyncedState,
  saveSettings,
} from './db';

export interface SyncOutcome {
  ok: boolean;
  pushedCount: number;
  pulledCount: number;
  message: string;
  timestamp: string;
}

export interface TestReportOutcome {
  ok: boolean;
  message: string;
  sentTo?: string;
  subject?: string;
  entryCount?: number;
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://script.google.com/') ||
    trimmed.startsWith('https://script.googleusercontent.com/')
  );
}

export async function testAppsScriptConnection(
  appsScriptUrl: string,
  apiKey: string
): Promise<{ ok: boolean; message: string }> {
  const url = appsScriptUrl.trim();
  if (!url) {
    return { ok: false, message: 'Enter your deployed Apps Script Web App URL first.' };
  }
  try {
    const separator = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${separator}action=ping&key=${encodeURIComponent(apiKey.trim())}`, {
      method: 'GET',
      mode: 'cors',
    });
    if (!res.ok) {
      return { ok: false, message: `Endpoint returned HTTP ${res.status}.` };
    }
    const data = await res.json();
    if (data && data.ok) {
      return {
        ok: true,
        message: `Connected to "${data.spreadsheetName || 'Google Sheets'}".`,
      };
    }
    return { ok: false, message: data?.error || 'Unexpected response from Apps Script.' };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Connection failed: ${err.message}. Verify the Web App is deployed with access "Anyone".`
          : 'Connection failed.',
    };
  }
}

export async function syncWithAppsScript(): Promise<SyncOutcome> {
  const settings = await getSettings();
  const url = settings.appsScriptUrl.trim();

  if (!url) {
    return {
      ok: false,
      pushedCount: 0,
      pulledCount: 0,
      message: 'No Apps Script URL configured. Changes stay safely queued in IndexedDB.',
      timestamp: new Date().toISOString(),
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      pushedCount: 0,
      pulledCount: 0,
      message: 'Device is offline. Pending entries will sync automatically once online.',
      timestamp: new Date().toISOString(),
    };
  }

  const allLocal = await getAllTransactions(true);
  const pendingMutations = allLocal.filter((t) => t.syncStatus !== 'synced');
  const budgets = await getAllBudgets();

  try {
    // Use text/plain to prevent CORS preflight OPTIONS failure on Google Apps Script Web Apps
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'sync',
        key: settings.apiKey.trim(),
        mutations: pendingMutations,
        budgets,
        settings: {
          report_email: settings.reportEmail,
          currency: settings.currency,
        },
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const payload = (await res.json()) as {
      ok: boolean;
      error?: string;
      acknowledgedIds?: string[];
      deletedIds?: string[];
      transactions?: Transaction[];
      budgets?: Budget[];
      serverTime?: string;
    };

    if (!payload.ok) {
      throw new Error(payload.error || 'Apps Script rejected sync request');
    }

    const ackIds =
      payload.acknowledgedIds ??
      pendingMutations.filter((m) => m.syncStatus === 'pending').map((m) => m.id);
    const delIds =
      payload.deletedIds ??
      pendingMutations.filter((m) => m.syncStatus === 'deleted').map((m) => m.id);

    await reconcileSyncedState(
      ackIds,
      delIds,
      payload.transactions || [],
      payload.budgets
    );

    const syncTime = payload.serverTime || new Date().toISOString();
    await saveSettings({ lastSyncAt: syncTime });

    return {
      ok: true,
      pushedCount: pendingMutations.length,
      pulledCount: payload.transactions?.length || 0,
      message: `Synced ${pendingMutations.length} local change(s) with Google Sheets.`,
      timestamp: syncTime,
    };
  } catch (err) {
    return {
      ok: false,
      pushedCount: 0,
      pulledCount: 0,
      message: err instanceof Error ? `Sync error: ${err.message}` : 'Sync failed.',
      timestamp: new Date().toISOString(),
    };
  }
}

export async function sendTestReportNow(
  appsScriptUrl: string,
  monthKey: string,
  reportEmail: string,
  currency: string
): Promise<TestReportOutcome> {
  const url = appsScriptUrl.trim();
  if (!url) {
    return {
      ok: false,
      message: 'Configure your Apps Script Web App URL above first to send an actual email via Gmail.',
    };
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      message: 'You are currently offline. Connect to the internet to trigger the Apps Script email.',
    };
  }

  try {
    // Sync latest pending local entries + settings first so the Google Sheet has current month data
    await syncWithAppsScript();

    const { apiKey } = await getSettings();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action: 'sendTestReport',
        key: apiKey.trim(),
        month: monthKey,
        report_email: reportEmail,
        currency,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as {
      ok: boolean;
      error?: string;
      message?: string;
      sentTo?: string;
      subject?: string;
      entryCount?: number;
    };

    if (!data.ok) {
      return {
        ok: false,
        message: data.error || 'Apps Script could not send the test report.',
      };
    }

    return {
      ok: true,
      message: data.message || `Test report sent to ${data.sentTo || reportEmail}.`,
      sentTo: data.sentTo,
      subject: data.subject,
      entryCount: data.entryCount,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? `Failed to call Apps Script: ${err.message}` : 'Request failed.',
    };
  }
}
