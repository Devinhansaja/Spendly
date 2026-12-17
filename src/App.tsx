import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  Mail,
  Moon,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings as SettingsIcon,
  Sun,
  WifiOff,
} from 'lucide-react';
import { BudgetsView } from './components/BudgetsView';
import { ChartsPanel } from './components/ChartsPanel';
import { EmailReportPreviewModal } from './components/EmailReportPreviewModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SettingsView } from './components/SettingsView';
import { TransactionModal } from './components/TransactionModal';
import { TransactionsView } from './components/TransactionsView';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  computeMonthlySummary,
  computeSixMonthTrend,
  formatCurrency,
  getCurrentMonthKey,
  shiftMonthKey,
} from './lib/analytics';
import {
  clearAllTransactions,
  getAllBudgets,
  getAllTransactions,
  getSettings,
  initializeDatabase,
  resetToSampleData,
  saveBudget,
  saveSettings,
  softDeleteTransaction,
  upsertTransaction,
} from './lib/db';
import { sendTestReportNow, syncWithAppsScript } from './lib/sync';
import { AppSettings, Budget, Transaction } from './types/finance';

type TabKey = 'overview' | 'transactions' | 'budgets' | 'settings';

const NAV_ITEMS: { key: TabKey; label: string; mobileLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Overview', mobileLabel: 'Overview', icon: BarChart3 },
  { key: 'transactions', label: 'Transactions', mobileLabel: 'Ledger', icon: ListOrdered },
  { key: 'budgets', label: 'Budgets', mobileLabel: 'Budgets', icon: PiggyBank },
  { key: 'settings', label: 'Settings', mobileLabel: 'Settings', icon: SettingsIcon },
];

function formatMoMBadge(pct: number | null, invertGood = false): { label: string; className: string } {
  if (pct === null) {
    return { label: 'No prior month', className: 'text-slate-500 dark:text-slate-400' };
  }
  const arrow = pct >= 0 ? '↑' : '↓';
  const good = invertGood ? pct <= 0 : pct >= 0;
  return {
    label: `${arrow} ${Math.abs(pct).toFixed(1)}% vs prev month`,
    className: good
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-red-700 dark:text-red-400',
  };
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getCurrentMonthKey());

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    appsScriptUrl: '',
    reportEmail: '',
    currency: 'USD',
    defaultPaymentMethod: 'Card',
    lastSyncAt: null,
    theme: 'light',
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sendingReportFromModal, setSendingReportFromModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 4000);
  }, []);

  const refreshData = useCallback(async () => {
    const [txs, bgs, cfg] = await Promise.all([
      getAllTransactions(false),
      getAllBudgets(),
      getSettings(),
    ]);
    setTransactions(txs);
    setBudgets(bgs);
    setSettings(cfg);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await initializeDatabase();
      if (!mounted) return;
      await refreshData();
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [refreshData]);

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const pendingSyncCount = useMemo(
    () => transactions.filter((t) => t.syncStatus !== 'synced').length,
    [transactions]
  );

  const handleSyncNow = useCallback(async () => {
    setIsSyncing(true);
    const outcome = await syncWithAppsScript();
    await refreshData();
    setIsSyncing(false);
    showToast(outcome.message);
  }, [refreshData, showToast]);

  // Auto-sync when connectivity returns and an Apps Script URL is configured
  useEffect(() => {
    if (ready && isOnline && settings.appsScriptUrl && pendingSyncCount > 0 && !isSyncing) {
      void handleSyncNow();
    }
  }, [ready, isOnline, settings.appsScriptUrl, pendingSyncCount, isSyncing, handleSyncNow]);

  const summary = useMemo(
    () => computeMonthlySummary(transactions, budgets, selectedMonthKey),
    [transactions, budgets, selectedMonthKey]
  );

  const sixMonthTrend = useMemo(
    () => computeSixMonthTrend(transactions, selectedMonthKey),
    [transactions, selectedMonthKey]
  );

  const handleSaveTransaction = async (payload: Parameters<typeof upsertTransaction>[0]) => {
    await upsertTransaction(payload);
    await refreshData();
    if (isOnline && settings.appsScriptUrl) {
      const outcome = await syncWithAppsScript();
      await refreshData();
      if (outcome.ok) showToast('Saved & synced to Google Sheets.');
    } else {
      showToast('Saved locally to IndexedDB.');
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    await softDeleteTransaction(id);
    await refreshData();
    showToast('Entry removed from ledger.');
  };

  const handleSaveBudget = async (category: string, limit: number) => {
    await saveBudget(category, limit);
    await refreshData();
    showToast(`${category} budget updated.`);
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  };

  const handleToggleTheme = async () => {
    const nextTheme = settings.theme === 'dark' ? 'light' : 'dark';
    await handleUpdateSettings({ theme: nextTheme });
  };

  const handleSendTestReportFromPreview = async () => {
    setSendingReportFromModal(true);
    const res = await sendTestReportNow(
      settings.appsScriptUrl,
      getCurrentMonthKey(),
      settings.reportEmail,
      settings.currency
    );
    setSendingReportFromModal(false);
    showToast(res.message);
  };

  const incomeBadge = formatMoMBadge(summary.incomeChangePct, false);
  const expenseBadge = formatMoMBadge(summary.expenseChangePct, true);
  const savingsBadge = formatMoMBadge(summary.savingsChangePct, false);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm">
        Loading local IndexedDB ledger...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <a href="/" className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            Coffer
          </a>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>IndexedDB Queue</span>
              <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200">
                {pendingSyncCount}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Network</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSyncNow}
              disabled={isSyncing}
              className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="/"
              className="lg:hidden font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Coffer
            </a>
            <span className="hidden lg:inline text-sm font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {NAV_ITEMS.find((n) => n.key === activeTab)?.label}
            </span>
          </div>

          {/* Month Selector */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedMonthKey((m) => shiftMonthKey(m, -1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 min-w-[116px] text-center whitespace-nowrap">
              {summary.monthLabel}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonthKey((m) => shiftMonthKey(m, 1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Primary CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setIsModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Entry</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 max-w-7xl w-full mx-auto space-y-6">
          {/* Mobile utility bar (theme + sync + install) inside content flow, not header */}
          <div className="flex lg:hidden flex-wrap items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{pendingSyncCount} queued</span>
              <span aria-hidden="true">·</span>
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </div>
            <div className="flex items-center gap-2">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={isSyncing}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
              <button
                type="button"
                onClick={handleToggleTheme}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
                aria-label="Toggle theme"
              >
                {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {activeTab === 'overview' && (
            <>
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Income
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatCurrency(summary.totalIncome, settings.currency)}
                  </div>
                  <div className={`mt-1 text-xs ${incomeBadge.className}`}>{incomeBadge.label}</div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Total Expense
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatCurrency(summary.totalExpense, settings.currency)}
                  </div>
                  <div className={`mt-1 text-xs ${expenseBadge.className}`}>{expenseBadge.label}</div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Net Savings
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                    {formatCurrency(summary.savings, settings.currency)}
                  </div>
                  <div className={`mt-1 text-xs ${savingsBadge.className}`}>{savingsBadge.label}</div>
                </div>

                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Savings Rate
                  </div>
                  <div className="mt-1.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {summary.savingsRate.toFixed(1)}%
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {summary.entryCount} entries in {summary.monthLabel.split(' ')[0]}
                  </div>
                </div>
              </div>

              {/* All 5 Chart.js Visualizations + Budget Progress Bars */}
              <ChartsPanel
                summary={summary}
                sixMonthTrend={sixMonthTrend}
                currency={settings.currency}
                isDark={settings.theme === 'dark'}
                onEditBudgets={() => setActiveTab('budgets')}
              />

              {/* Top 5 Biggest Expenses + Payment Method Breakdown + Email Preview link */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col">
                  <div className="flex items-center justify-between gap-4">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Top 5 Biggest Expenses
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('transactions')}
                      className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                    >
                      View full ledger
                    </button>
                  </div>

                  {summary.top5Expenses.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center py-8 text-sm text-slate-500 dark:text-slate-400">
                      No expenses recorded for {summary.monthLabel}.
                    </div>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {summary.top5Expenses.map((tx) => (
                        <li key={tx.id} className="py-2.5 flex items-center justify-between gap-4">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {tx.note || tx.category}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {tx.category} · {tx.paymentMethod} · {tx.date}
                            </p>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                            {formatCurrency(tx.amount, settings.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-4">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Payment Methods
                      </h2>
                      <button
                        type="button"
                        onClick={() => setIsReportPreviewOpen(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email preview</span>
                      </button>
                    </div>

                    {summary.paymentBreakdown.length === 0 ? (
                      <p className="py-8 text-sm text-slate-500 dark:text-slate-400 text-center">
                        No payment method activity yet.
                      </p>
                    ) : (
                      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                        {summary.paymentBreakdown.map((pm) => (
                          <li key={pm.method} className="py-2.5 flex items-center justify-between gap-4">
                            <div>
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {pm.method}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {pm.count} {pm.count === 1 ? 'entry' : 'entries'} · {pm.percentage.toFixed(0)}%
                              </p>
                            </div>
                            <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                              {formatCurrency(pm.amount, settings.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={transactions}
              selectedMonthKey={selectedMonthKey}
              currency={settings.currency}
              onAddNew={() => {
                setEditingTx(null);
                setIsModalOpen(true);
              }}
              onEdit={(tx) => {
                setEditingTx(tx);
                setIsModalOpen(true);
              }}
              onDelete={handleDeleteTransaction}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView
              budgets={budgets}
              summary={summary}
              currency={settings.currency}
              onSaveBudget={handleSaveBudget}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              pendingSyncCount={pendingSyncCount}
              isSyncing={isSyncing}
              onSaveSettings={handleUpdateSettings}
              onSyncNow={handleSyncNow}
              onOpenReportPreview={() => setIsReportPreviewOpen(true)}
              onResetSampleData={async () => {
                await resetToSampleData();
                await refreshData();
                showToast('Sample 6-month dataset restored.');
              }}
              onClearAllData={async () => {
                await clearAllTransactions();
                await refreshData();
                showToast('All local transactions cleared.');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation (<= 15% viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-0.5">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Non-intrusive Offline Indicator */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline — Saving to IndexedDB</span>
        </div>
      )}

      {/* Action Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-4 right-4 z-50 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-medium text-white shadow-lg max-w-xs"
        >
          {toastMessage}
        </div>
      )}

      {/* Add/Edit Transaction Modal */}
      <TransactionModal
        isOpen={isModalOpen}
        editingTransaction={editingTx}
        defaultPaymentMethod={settings.defaultPaymentMethod}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
      />

      {/* Live Monthly HTML Email Preview Modal */}
      <EmailReportPreviewModal
        isOpen={isReportPreviewOpen}
        summary={summary}
        currency={settings.currency}
        reportEmail={settings.reportEmail}
        onClose={() => setIsReportPreviewOpen(false)}
        onSendTestReport={handleSendTestReportFromPreview}
        sending={sendingReportFromModal}
      />
    </div>
  );
}
