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
import { getCurrentMonthKey, shiftMonthKey } from '../lib/analytics';
import { testAppsScriptConnection } from '../lib/sync';
import {
  AppSettings,
  CURRENCY_OPTIONS,
  PAYMENT_METHODS,
  PaymentMethod,
  ThemeMode,
} from '../types/finance';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: AppSettings;
  pendingSyncCount: number;
  isSyncing: boolean;
  onSaveSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onSyncNow: () => Promise<void>;
  onOpenReportPreview: () => void;
  onLoadDemoData: () => Promise<void>;
  onSendTestReport: () => Promise<{ ok: boolean; message: string }>;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  pendingSyncCount,
  isSyncing,
  onSaveSettings,
  onSyncNow,
  onOpenReportPreview,
  onLoadDemoData,
  onClearAllData,
  onSendTestReport,
}) => {
  const [appsScriptUrl, setAppsScriptUrl] = useState(settings.appsScriptUrl);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [reportEmail, setReportEmail] = useState(settings.reportEmail);
  const [emailjsServiceId, setEmailjsServiceId] = useState(settings.emailjsServiceId);
  const [emailjsTemplateId, setEmailjsTemplateId] = useState(settings.emailjsTemplateId);
  const [emailjsPublicKey, setEmailjsPublicKey] = useState(settings.emailjsPublicKey);
  const [copied, setCopied] = useState(false);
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
      apiKey: apiKey.trim(),
      currency,
      defaultPaymentMethod,
    });
    setSavedBanner('Settings saved ✓');
    setTimeout(() => setSavedBanner(''), 3500);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnectionStatus(null);
    await onSaveSettings({ appsScriptUrl: appsScriptUrl.trim(), apiKey: apiKey.trim() });
    const res = await testAppsScriptConnection(appsScriptUrl, apiKey);
    setConnectionStatus(res);
    setTestingConn(false);
  };

  const saveEmailSettings = async () => {
    await onSaveSettings({
      reportEmail: reportEmail.trim(),
      emailjsServiceId: emailjsServiceId.trim(),
      emailjsTemplateId: emailjsTemplateId.trim(),
      emailjsPublicKey: emailjsPublicKey.trim(),
      // Don't email an old month the first time EmailJS is configured.
      lastReportMonth: settings.lastReportMonth ?? shiftMonthKey(getCurrentMonthKey(), -1),
    });
  };

  const handleSendTestReport = async () => {
    setSendingReport(true);
    setReportStatus(null);
    await saveEmailSettings();
    const outcome = await onSendTestReport();
    setReportStatus(outcome);
    setSendingReport(false);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Sync & Google Apps Script Connection */}
      <form
        onSubmit={handleSavePreferences}
        className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Google Sheets sync
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Connect your Apps Script web app to back up entries and get the monthly email report.
            </p>
          </div>
          <PWAInstallButton />
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="apps-script-url" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Apps Script Web App URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="apps-script-url"
                type="url"
                placeholder="https://script.google.com/macros/s/.../exec"
                value={appsScriptUrl}
                onChange={(e) => setAppsScriptUrl(e.target.value)}
                className="flex-1 min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 tabular-nums text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={testingConn}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 whitespace-nowrap shrink-0"
              >
                {testingConn ? 'Testing...' : 'Test connection'}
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

          <div>
            <label htmlFor="api-key" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
              Secret key (from <span className="font-mono">setupApiKey()</span> in Apps Script)
            </label>
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              placeholder="Paste your secret key"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="w-full min-h-[44px] rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 tabular-nums text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="currency-select" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Currency
              </label>
              <select
                id="currency-select"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="default-payment" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">
                Default payment method
              </label>
              <select
                id="default-payment"
                value={defaultPaymentMethod}
                onChange={(e) => setDefaultPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full min-h-[44px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-neutral-100 dark:border-neutral-800">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Waiting to sync: <span className="tabular-nums font-semibold">{pendingSyncCount}</span>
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
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Syncing...' : 'Sync now'}</span>
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-neutral-900 dark:bg-red-700 text-xs font-medium text-white hover:bg-neutral-800 dark:hover:bg-red-800 transition-colors"
            >
              Save settings
            </button>
          </div>
        </div>

        {savedBanner && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{savedBanner}</p>
        )}
      </form>

      {/* Monthly email report (EmailJS) */}
      <section className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100 flex items-center gap-2">
            <Mail className="w-4 h-4 text-red-600" />
            <span>Monthly email report</span>
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Sent with EmailJS. When a month ends, the report for that month is emailed the next time you open Spendly.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="report-email" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">Send report to</label>
              <input
                id="report-email"
                type="email"
                autoComplete="off"
                placeholder="you@gmail.com"
                value={reportEmail}
                onChange={(e) => setReportEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div>
              <label htmlFor="ejs-service" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">EmailJS Service ID</label>
              <input
                id="ejs-service"
                type="text"
                autoComplete="off"
                placeholder="service_xxxxxxx"
                value={emailjsServiceId}
                onChange={(e) => setEmailjsServiceId(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div>
              <label htmlFor="ejs-template" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">EmailJS Template ID</label>
              <input
                id="ejs-template"
                type="text"
                autoComplete="off"
                placeholder="template_xxxxxxx"
                value={emailjsTemplateId}
                onChange={(e) => setEmailjsTemplateId(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
            <div>
              <label htmlFor="ejs-key" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300 mb-1.5">EmailJS Public key</label>
              <input
                id="ejs-key"
                type="text"
                autoComplete="off"
                placeholder="Account → API keys"
                value={emailjsPublicKey}
                onChange={(e) => setEmailjsPublicKey(e.target.value)}
                className="w-full min-h-[44px] rounded-2xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3.5 py-2 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
              />
            </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleSendTestReport}
            disabled={sendingReport}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-2xl bg-red-600 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            <span>{sendingReport ? 'Sending…' : 'Save & send test report'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenReportPreview}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-2xl border border-neutral-300 dark:border-neutral-700 text-sm font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-white/5 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>Preview email</span>
          </button>
        </div>

        {reportStatus && (
          <div
            role="status"
            className={`rounded-2xl border p-3 text-sm flex items-start gap-2 ${
              reportStatus.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
            }`}
          >
            {reportStatus.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
            <span>{reportStatus.message}</span>
          </div>
        )}

        <details className="pt-2 border-t border-neutral-100 dark:border-neutral-800 text-sm text-neutral-600 dark:text-neutral-300">
          <summary className="cursor-pointer font-semibold text-neutral-900 dark:text-neutral-100 py-1">How to set up EmailJS</summary>
          <ol className="list-decimal list-inside space-y-1.5 mt-2">
            <li>Sign up at <span className="font-semibold">emailjs.com</span> (the free plan gives 200 emails a month).</li>
            <li><strong>Email Services → Add New Service → Gmail</strong>, connect your account, and copy the <strong>Service ID</strong>.</li>
            <li><strong>Email Templates → Create New Template</strong>. Set <em>To Email</em> to <code>{'{{to_email}}'}</code> and <em>Subject</em> to <code>{'{{subject}}'}</code>. In the content, switch to the code (&lt;&gt;) editor and paste the template below. Save, then copy the <strong>Template ID</strong>.</li>
            <li><strong>Account → General</strong>: copy your <strong>Public key</strong>.</li>
          </ol>
          <div className="mt-3 flex items-center gap-2">
            <code className="flex-1 rounded-xl bg-neutral-100 dark:bg-white/5 px-3 py-2 text-xs">{'{{{report_html}}}'}</code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText('{{{report_html}}}');
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="min-h-[36px] px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium"
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </button>
          </div>
        </details>
      </section>

      {/* Appearance */}
      <section className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">Appearance</h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">System follows your iPhone's light/dark setting.</p>
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-neutral-100 dark:bg-white/5" role="radiogroup" aria-label="Theme">
          {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={settings.theme === mode}
              onClick={() => onSaveSettings({ theme: mode })}
              className={`min-h-[40px] px-4 rounded-xl text-sm font-medium capitalize transition ${
                settings.theme === mode
                  ? 'bg-white dark:bg-neutral-800 text-red-700 dark:text-red-300 shadow-sm'
                  : 'text-neutral-500 dark:text-neutral-400'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </section>

      {/* Data on this device */}
      <section className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Data on this device
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Demo data replaces the entries on this device, so only use it to try the app. Clear removes everything stored on this device.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadDemoData}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Load demo data</span>
          </button>

          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear all entries</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearAllData();
                  setConfirmClear(false);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-red-600 text-xs font-medium text-white hover:bg-red-700"
              >
                Yes, clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-600 dark:text-neutral-300"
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
