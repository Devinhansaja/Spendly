import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Mail,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { getCurrentMonthKey } from '../lib/analytics';
import { sendTestReportNow, testAppsScriptConnection } from '../lib/sync';
import {
  AppSettings,
  CURRENCY_OPTIONS,
  PAYMENT_METHODS,
  PaymentMethod,
} from '../types/finance';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onOpenReportPreview: () => void;
  onResetSampleData: () => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  pendingSyncCount,
  isSyncing,
  onSaveSettings,
  onSyncNow,
  onOpenReportPreview,
  onResetSampleData,
  onClearAllData,
}) => {
  const [appsScriptUrl, setAppsScriptUrl] = useState(settings.appsScriptUrl);
  const [reportEmail, setReportEmail] = useState(settings.reportEmail);
  const [currency, setCurrency] = useState(settings.currency);
  const [defaultPaymentMethod, setDefaultPaymentMethod] = useState<PaymentMethod>(
    settings.defaultPaymentMethod
  );

  const [savedBanner, setSavedBanner] = useState('');
  const [connectionStatus, setConnectionStatus] = useState<{ ok: boolean; message: string } | null>(
    null
  );
  const [testingConn, setTestingConn] = useState(false);

  const [sendingReport, setSendingReport] = useState(false);
  const [reportStatus, setReportStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings({
      appsScriptUrl: appsScriptUrl.trim(),
      reportEmail: reportEmail.trim(),
      currency,
      defaultPaymentMethod,
    });
    setSavedBanner('Settings saved to IndexedDB. Sync will push report_email to Google Sheets.');
    setTimeout(() => setSavedBanner(''), 3500);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnectionStatus(null);
    await onSaveSettings({ appsScriptUrl: appsScriptUrl.trim() });
    const res = await testAppsScriptConnection(appsScriptUrl);
    setConnectionStatus(res);
    setTestingConn(false);
  };

  const handleSendTestReport = async () => {
    setSendingReport(true);
    setReportStatus(null);
    await onSaveSettings({
      appsScriptUrl: appsScriptUrl.trim(),
      reportEmail: reportEmail.trim(),
      currency,
    });
    const outcome = await sendTestReportNow(
      appsScriptUrl,
      getCurrentMonthKey(),
      reportEmail.trim(),
      currency
    );
    setReportStatus({ ok: outcome.ok, message: outcome.message });
    setSendingReport(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Sync & Google Apps Script Connection */}
      <form
        onSubmit={handleSavePreferences}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Google Sheets Sync & Report Settings
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect your Google Apps Script Web App to sync IndexedDB entries and deliver monthly Gmail reports.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="apps-script-url" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Apps Script Web App URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="apps-script-url"
                type="url"
                placeholder="https://script.google.com/macros/s/.../exec"
                value={appsScriptUrl}
                onChange={(e) => setAppsScriptUrl(e.target.value)}
                className="flex-1 min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingConn}
                className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {testingConn ? 'Testing...' : 'Test Connection'}
              </button>
            </div>
            {connectionStatus && (
              <p
                className={`mt-2 text-xs flex items-center gap-1.5 ${
                  connectionStatus.ok
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {connectionStatus.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{connectionStatus.message}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <label htmlFor="report-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Monthly Report Email (Settings sheet: report_email)
              </label>
              <input
                id="report-email"
                type="email"
                placeholder="you@gmail.com"
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="currency-select" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Display Currency
              </label>
              <select
                id="currency-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="default-payment" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Default Payment Method
              </label>
              <select
                id="default-payment"
                value={defaultPaymentMethod}
                onChange={(e) => setDefaultPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Queued offline changes: <span className="font-mono font-semibold">{pendingSyncCount}</span>
            {settings.lastSyncAt && (
              <>
                <span aria-hidden="true"> · </span>
                <span>Last synced {new Date(settings.lastSyncAt).toLocaleString()}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync Now'}</span>
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-slate-900 dark:bg-teal-700 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-teal-800 transition-colors"
            >
              Save Settings
            </button>
          </div>
        </div>

        {savedBanner && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{savedBanner}</p>
        )}
      </form>

      {/* Monthly Email Report Actions */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Mail className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>Monthly Email Report (1st of Month · 8:00 AM Asia/Colombo)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Sends an inline-chart HTML report with CSV &amp; PDF attachments via Apps Script MailApp to your <span className="font-mono">report_email</span> address.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSendTestReport}
            disabled={sendingReport}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-teal-700 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{sendingReport ? 'Sending current month report...' : 'Send test report now'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenReportPreview}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Preview HTML Email</span>
          </button>
        </div>

        {reportStatus && (
          <div
            className={`rounded-lg border p-3 text-xs flex items-start gap-2 ${
              reportStatus.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
            }`}
          >
            {reportStatus.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{reportStatus.message}</span>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-2">
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            First-time Apps Script &amp; Gmail Authorization Steps:
          </p>
          <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
            <li>Open your Google Sheet → <strong>Extensions → Apps Script</strong> and paste <span className="font-mono">apps-script/Code.gs</span>.</li>
            <li>Run <span className="font-mono">setupSheets()</span> once, then enter your email in the <strong>Settings</strong> sheet (<span className="font-mono">report_email</span>) or above.</li>
            <li>Select <span className="font-mono">setupTrigger()</span> in the Apps Script toolbar and click <strong>Run</strong>. Approve the Google permissions screen (<em>Review permissions → Advanced → Go to project → Allow</em>) to authorize Gmail/MailApp and time-driven triggers.</li>
            <li>Click <strong>Deploy → New deployment → Web app</strong> (Execute as: <em>Me</em>, Who has access: <em>Anyone</em>) and paste the <span className="font-mono">/exec</span> URL above.</li>
          </ol>
        </div>
      </section>

      {/* Local IndexedDB Data Management */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Local IndexedDB Data
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Restore demo entries to inspect all charts or clear all local transactions to start fresh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onResetSampleData}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load Sample Data</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Transactions</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearAllData();
                  setConfirmClear(false);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-lg bg-red-600 text-xs font-medium text-white hover:bg-red-700"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
