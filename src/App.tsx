import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CloudCheck,
  CloudUpload,
  Home,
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
  loadDemoData,
  saveBudget,
  saveSettings,
  importTransactions,
  softDeleteTransaction,
  upsertTransaction,
} from './lib/db';
import { parseTransactionsCsv } from './lib/csvImport';
import { isEmailJsConfigured, sendReportEmail } from './lib/emailReport';
import { syncNow } from './lib/sync';
import { AppSettings, Budget, CATEGORY_EMOJI, CURRENCY_OPTIONS, Transaction } from './types/finance';

type TabKey = 'overview' | 'transactions' | 'budgets' | 'settings';

const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Home', icon: Home },
  { key: 'transactions', label: 'History', icon: ListOrdered },
  { key: 'budgets', label: 'Budgets', icon: PiggyBank },
  { key: 'settings', label: 'Settings', icon: SettingsIcon },
];

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function useSystemDark(): boolean {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return dark;
}

function MoMBadge({ pct, invertGood = false }: { pct: number | null; invertGood?: boolean }) {
  if (pct === null) return <span className="text-white/60">—</span>;
  const up = pct >= 0;
  const good = invertGood ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`inline-flex items-center gap-0.5 ${good ? 'text-emerald-200' : 'text-rose-200'}`}>
      <Icon className="w-3.5 h-3.5" />
      {Math.abs(pct).toFixed(0)}%
    </span>
  );
}

function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-bold tracking-tight ${className}`}>
      <span className="grid place-items-center w-8 h-8 rounded-xl bg-black text-white dark:bg-white dark:text-black text-sm">
        S
      </span>
      Spendly
    </span>
  );
}

export default function App() {
  const isOnline = useOnlineStatus();
  const systemDark = useSystemDark();
  const [ready, setReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>(() => getCurrentMonthKey());

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    syncPassword: '',
    reportEmail: '',
    emailjsServiceId: '',
    emailjsTemplateId: '',
    emailjsPublicKey: '',
    lastReportMonth: null,
    currency: 'LKR',
    defaultPaymentMethod: 'Cash',
    lastSyncAt: null,
    theme: 'system',
  });

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [sendingReportFromModal, setSendingReportFromModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);
  const currencySymbol = CURRENCY_OPTIONS.find((c) => c.code === settings.currency)?.symbol ?? 'Rs.';
  const money = useCallback((n: number) => formatCurrency(n, settings.currency), [settings.currency]);
  const moneyShort = useCallback(
    (n: number) => `${n < 0 ? '-' : ''}${currencySymbol} ${Math.round(Math.abs(n)).toLocaleString('en-US')}`,
    [currencySymbol]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((cur) => (cur === msg ? null : cur)), 3500);
  }, []);

  const refreshData = useCallback(async () => {
    const [txs, bgs, cfg] = await Promise.all([getAllTransactions(false), getAllBudgets(), getSettings()]);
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

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#000000' : '#F5F5F5');
  }, [isDark]);

  const pendingSyncCount = useMemo(() => transactions.filter((t) => t.syncStatus !== 'synced').length, [transactions]);

  const handleSyncNow = useCallback(async () => {
    setIsSyncing(true);
    const outcome = await syncNow();
    await refreshData();
    setIsSyncing(false);
    showToast(outcome.message);
  }, [refreshData, showToast]);

  // Live updates: sync quietly on open, when the app comes back to the screen,
  // when the network returns, and every 10 seconds while it is visible.
  const syncEnabled = Boolean(settings.syncPassword);
  useEffect(() => {
    if (!ready || !isOnline || !syncEnabled) return;
    const quietSync = async () => {
      if (document.visibilityState !== 'visible') return;
      const outcome = await syncNow();
      if (outcome.ok) await refreshData();
    };
    void quietSync();
    const timer = window.setInterval(quietSync, 10_000);
    document.addEventListener('visibilitychange', quietSync);
    window.addEventListener('focus', quietSync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', quietSync);
      window.removeEventListener('focus', quietSync);
    };
  }, [ready, isOnline, syncEnabled, refreshData]);

  // Monthly report: EmailJS has no scheduler, so the first time the app is opened
  // after a month ends, it emails the report for that finished month.
  useEffect(() => {
    if (!ready || !isOnline || !isEmailJsConfigured(settings)) return;
    const prevMonth = shiftMonthKey(getCurrentMonthKey(), -1);
    if (settings.lastReportMonth && settings.lastReportMonth >= prevMonth) return;
    let cancelled = false;
    (async () => {
      const report = computeMonthlySummary(transactions, budgets, prevMonth);
      const res = await sendReportEmail(settings, report);
      if (cancelled) return;
      if (res.ok) {
        await handleUpdateSettings({ lastReportMonth: prevMonth });
        showToast(`📧 ${report.monthLabel} report emailed`);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, isOnline, settings.lastReportMonth, settings.emailjsServiceId, settings.emailjsTemplateId, settings.emailjsPublicKey, settings.reportEmail]);

  const summary = useMemo(
    () => computeMonthlySummary(transactions, budgets, selectedMonthKey),
    [transactions, budgets, selectedMonthKey]
  );
  const sixMonthTrend = useMemo(() => computeSixMonthTrend(transactions, selectedMonthKey), [transactions, selectedMonthKey]);

  const quickTotals = useMemo(() => {
    const now = new Date();
    const today = localDateKey(now);
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - ((now.getDay() + 6) % 7)); // Monday
    const weekStartKey = localDateKey(weekStart);
    let todaySpent = 0;
    let weekSpent = 0;
    transactions.forEach((t) => {
      if (t.type !== 'expense') return;
      if (t.date === today) todaySpent += t.amount;
      if (t.date >= weekStartKey && t.date <= today) weekSpent += t.amount;
    });
    const totalBudget = budgets.reduce((s, b) => s + b.monthlyLimit, 0);
    return { todaySpent, weekSpent, totalBudget };
  }, [transactions, budgets]);

  const recent = useMemo(
    () => transactions.filter((t) => t.date.startsWith(selectedMonthKey)).slice(0, 5),
    [transactions, selectedMonthKey]
  );

  const openNew = () => {
    setEditingTx(null);
    setIsModalOpen(true);
  };
  const openEdit = (tx: Transaction) => {
    setEditingTx(tx);
    setIsModalOpen(true);
  };

  const canSync = syncEnabled;

  const handleSaveTransaction = async (payload: Parameters<typeof upsertTransaction>[0]) => {
    await upsertTransaction(payload);
    await refreshData();
    if (isOnline && canSync) {
      const outcome = await syncNow();
      await refreshData();
      showToast(outcome.ok ? 'Saved & synced ✓' : 'Saved on this device. Sync will retry.');
    } else {
      showToast('Saved ✓');
    }
  };

  const handleImportCsv = async (file: File) => {
    try {
      const { transactions: rows, invalidRows } = parseTransactionsCsv(await file.text());
      const { added, skipped } = await importTransactions(rows);
      await refreshData();
      const extra = [
        skipped ? `${skipped} already here` : '',
        invalidRows ? `${invalidRows} invalid rows skipped` : '',
      ].filter(Boolean);
      showToast(`Imported ${added} ${added === 1 ? 'entry' : 'entries'}${extra.length ? ` (${extra.join(', ')})` : ''}`);
      if (added && isOnline && canSync) {
        await syncNow();
        await refreshData();
      }
    } catch (err) {
      showToast(`Import failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    await softDeleteTransaction(id);
    await refreshData();
    showToast('Entry deleted');
    if (isOnline && canSync) {
      await syncNow();
      await refreshData();
    }
  };

  const handleSaveBudget = async (category: string, limit: number) => {
    await saveBudget(category, limit);
    await refreshData();
    showToast(`${category} budget updated`);
    if (isOnline && canSync) {
      await syncNow();
      await refreshData();
    }
  };

  const handleUpdateSettings = async (partial: Partial<AppSettings>) => {
    const next = await saveSettings(partial);
    setSettings(next);
  };

  const sendCurrentMonthReport = useCallback(async () => {
    const fresh = await getSettings();
    const current = computeMonthlySummary(transactions, budgets, getCurrentMonthKey());
    return sendReportEmail(fresh, current);
  }, [transactions, budgets]);

  const handleSendTestReportFromPreview = async () => {
    setSendingReportFromModal(true);
    const res = await sendCurrentMonthReport();
    setSendingReportFromModal(false);
    showToast(res.message);
  };

  const toggleNightMode = () => {
    void handleUpdateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  if (!ready) {
    return (
      <div className="min-h-dvh grid place-items-center bg-[#F5F5F5] dark:bg-[#000000]">
        <Logo className="text-xl text-neutral-900 dark:text-white animate-pulse" />
      </div>
    );
  }

  const budgetUsedPct = quickTotals.totalBudget > 0 ? Math.min(100, (summary.totalExpense / quickTotals.totalBudget) * 100) : 0;
  const isCurrentMonth = selectedMonthKey === getCurrentMonthKey();

  const SyncBadge = () =>
    !canSync ? null : (
      <button
        type="button"
        onClick={handleSyncNow}
        disabled={isSyncing}
        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 rounded-full px-2.5 text-xs font-medium text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-white/5"
        aria-label={pendingSyncCount > 0 ? `${pendingSyncCount} entries waiting to sync. Sync now` : 'All synced. Sync now'}
      >
        {isSyncing ? (
          <RefreshCw className="w-4 h-4 animate-spin" />
        ) : pendingSyncCount > 0 ? (
          <>
            <CloudUpload className="w-4 h-4 text-amber-500" />
            <span className="tabular-nums">{pendingSyncCount}</span>
          </>
        ) : (
          <CloudCheck className="w-4 h-4 text-emerald-500" />
        )}
      </button>
    );

  return (
    <div className="min-h-dvh bg-[#F5F5F5] dark:bg-[#000000] text-neutral-900 dark:text-neutral-100 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-neutral-200/70 dark:border-white/5 bg-white/60 dark:bg-white/[0.02] backdrop-blur-xl">
        <div className="h-20 px-6 flex items-center">
          <Logo className="text-xl text-neutral-900 dark:text-white" />
        </div>
        <div className="px-4">
          <button
            type="button"
            onClick={openNew}
            className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-700 text-sm font-semibold text-white shadow-lg shadow-red-600/30 hover:brightness-110 transition inline-flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4" /> Add entry
          </button>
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
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-black text-white dark:bg-white dark:text-black'
                    : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="p-4 text-xs text-neutral-500 dark:text-neutral-400 space-y-1">
          <div className="flex justify-between">
            <span>Waiting to sync</span>
            <span className="tabular-nums font-semibold">{pendingSyncCount}</span>
          </div>
          <div className="flex justify-between">
            <span>Network</span>
            <span className="font-semibold">{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-[#F5F5F5]/80 dark:bg-[#000000]/80 backdrop-blur-xl pt-safe">
          <div className="h-14 lg:h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 max-w-6xl mx-auto w-full">
            <Logo className="lg:hidden text-lg text-neutral-900 dark:text-white" />
            <h1 className="hidden lg:block text-lg font-semibold">{NAV_ITEMS.find((n) => n.key === activeTab)?.label}</h1>

            <div className="flex items-center gap-1">
              <div className="flex items-center rounded-full bg-white dark:bg-white/5 border border-neutral-200/70 dark:border-white/5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setSelectedMonthKey((m) => shiftMonthKey(m, -1))}
                  className="min-h-[40px] min-w-[40px] grid place-items-center rounded-full text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonthKey(getCurrentMonthKey())}
                  className="text-xs sm:text-sm font-semibold min-w-[92px] text-center"
                  title="Jump to this month"
                >
                  {summary.monthLabel.replace(/(\w{3})\w*/, '$1')}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonthKey((m) => shiftMonthKey(m, 1))}
                  className="min-h-[40px] min-w-[40px] grid place-items-center rounded-full text-neutral-500 hover:text-neutral-900 dark:hover:text-white"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={toggleNightMode}
                className="min-h-[40px] min-w-[40px] grid place-items-center rounded-full text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-white/5"
                aria-label={isDark ? 'Switch to day mode' : 'Switch to night mode'}
                title={isDark ? 'Day mode' : 'Night mode'}
              >
                {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
              </button>
              <SyncBadge />
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 pt-2 pb-32 lg:pb-12 max-w-6xl w-full mx-auto space-y-5">
          {activeTab === 'overview' && (
            <>
              {/* Hero balance card */}
              <section className="relative overflow-hidden rounded-[2rem] p-6 sm:p-8 text-white bg-black ring-1 ring-white/10 shadow-xl shadow-black/20">
                <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/10 blur-2xl" aria-hidden="true" />
                <div className="absolute -bottom-20 -left-10 w-56 h-56 rounded-full bg-white/5 blur-2xl" aria-hidden="true" />
                <div className="relative">
                  <div className="flex items-center justify-between text-sm text-white/80">
                    <span>Balance · {summary.monthLabel}</span>
                    <span className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                      Saved {summary.savingsRate.toFixed(0)}%
                    </span>
                  </div>
                  <div className="mt-2 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">{money(summary.savings)}</div>

                  <div className="mt-6 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white/15 backdrop-blur p-3.5">
                      <div className="flex items-center justify-between text-xs text-white/80">
                        <span className="inline-flex items-center gap-1">
                          <ArrowDownRight className="w-3.5 h-3.5" /> Income
                        </span>
                        <MoMBadge pct={summary.incomeChangePct} />
                      </div>
                      <div className="mt-1 text-lg font-semibold tabular-nums truncate">{moneyShort(summary.totalIncome)}</div>
                    </div>
                    <div className="rounded-2xl bg-white/15 backdrop-blur p-3.5">
                      <div className="flex items-center justify-between text-xs text-white/80">
                        <span className="inline-flex items-center gap-1">
                          <ArrowUpRight className="w-3.5 h-3.5" /> Spent
                        </span>
                        <MoMBadge pct={summary.expenseChangePct} invertGood />
                      </div>
                      <div className="mt-1 text-lg font-semibold tabular-nums truncate">{moneyShort(summary.totalExpense)}</div>
                    </div>
                  </div>

                  {quickTotals.totalBudget > 0 && (
                    <div className="mt-5">
                      <div className="flex justify-between text-xs text-white/80 mb-1.5">
                        <span>Monthly budget</span>
                        <span className="tabular-nums">
                          {moneyShort(summary.totalExpense)} / {moneyShort(quickTotals.totalBudget)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${budgetUsedPct >= 100 ? 'bg-rose-300' : budgetUsedPct >= 80 ? 'bg-amber-300' : 'bg-white'}`}
                          style={{ width: `${budgetUsedPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Quick stats */}
              {isCurrentMonth && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-3xl bg-white dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/5 p-4">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">Today</div>
                    <div className="mt-1 text-xl font-bold tabular-nums">{money(quickTotals.todaySpent)}</div>
                  </div>
                  <div className="rounded-3xl bg-white dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/5 p-4">
                    <div className="text-xs text-neutral-500 dark:text-neutral-400">This week</div>
                    <div className="mt-1 text-xl font-bold tabular-nums">{money(quickTotals.weekSpent)}</div>
                  </div>
                </div>
              )}

              {/* Recent */}
              <section className="rounded-3xl bg-white dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/5 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold">Recent</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('transactions')}
                    className="text-sm font-medium text-red-600 dark:text-red-400"
                  >
                    See all
                  </button>
                </div>
                {recent.length === 0 ? (
                  <div className="py-10 text-center">
                    <div className="text-4xl" aria-hidden="true">
                      🪙
                    </div>
                    <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">No entries for {summary.monthLabel} yet.</p>
                    <button
                      type="button"
                      onClick={openNew}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-700 px-4 py-2 text-sm font-semibold text-white"
                    >
                      <Plus className="w-4 h-4" /> Add your first entry
                    </button>
                  </div>
                ) : (
                  <ul className="mt-2 -mx-2">
                    {recent.map((tx) => (
                      <li key={tx.id}>
                        <button
                          type="button"
                          onClick={() => openEdit(tx)}
                          className="w-full flex items-center gap-3 px-2 py-2.5 rounded-2xl hover:bg-neutral-50 dark:hover:bg-white/5 text-left"
                        >
                          <span className="grid place-items-center w-11 h-11 rounded-2xl bg-neutral-100 dark:bg-white/5 text-xl shrink-0" aria-hidden="true">
                            {CATEGORY_EMOJI[tx.category] ?? '•'}
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="block text-sm font-medium truncate">{tx.note || tx.category}</span>
                            <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                              {tx.category} · {tx.date.slice(8, 10)}/{tx.date.slice(5, 7)}
                            </span>
                          </span>
                          <span
                            className={`text-sm font-semibold tabular-nums ${tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}
                          >
                            {tx.type === 'income' ? '+' : '−'}
                            {money(tx.amount)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <ChartsPanel
                summary={summary}
                sixMonthTrend={sixMonthTrend}
                currency={settings.currency}
                isDark={isDark}
                onEditBudgets={() => setActiveTab('budgets')}
              />

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <section className="rounded-3xl bg-white dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/5 p-5">
                  <h2 className="text-base font-semibold">Top 5 expenses</h2>
                  {summary.top5Expenses.length === 0 ? (
                    <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">No expenses yet.</p>
                  ) : (
                    <ol className="mt-3 space-y-2.5">
                      {summary.top5Expenses.map((tx, i) => (
                        <li key={tx.id} className="flex items-center gap-3 text-sm">
                          <span className="w-6 text-center text-xs font-bold text-neutral-400">{i + 1}</span>
                          <span className="flex-1 min-w-0">
                            <span className="block font-medium truncate">{tx.note || tx.category}</span>
                            <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                              {tx.category} · {tx.paymentMethod}
                            </span>
                          </span>
                          <span className="font-semibold tabular-nums">{money(tx.amount)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>

                <section className="rounded-3xl bg-white dark:bg-white/[0.04] border border-neutral-200/70 dark:border-white/5 p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold">Payment methods</h2>
                    <button
                      type="button"
                      onClick={() => setIsReportPreviewOpen(true)}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 dark:text-red-400"
                    >
                      <Mail className="w-4 h-4" /> Email preview
                    </button>
                  </div>
                  {summary.paymentBreakdown.length === 0 ? (
                    <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">No payments yet.</p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {summary.paymentBreakdown.map((pm) => (
                        <li key={pm.method} className="text-sm">
                          <div className="flex justify-between">
                            <span className="font-medium">{pm.method}</span>
                            <span className="tabular-nums font-semibold">{money(pm.amount)}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 rounded-full bg-neutral-100 dark:bg-white/5 overflow-hidden">
                            <div className="h-full rounded-full bg-black dark:bg-white" style={{ width: `${pm.percentage}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              transactions={transactions}
              selectedMonthKey={selectedMonthKey}
              currency={settings.currency}
              onAddNew={openNew}
              onEdit={openEdit}
              onDelete={handleDeleteTransaction}
              onImport={handleImportCsv}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView budgets={budgets} summary={summary} currency={settings.currency} onSaveBudget={handleSaveBudget} />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              pendingSyncCount={pendingSyncCount}
              isSyncing={isSyncing}
              onSaveSettings={handleUpdateSettings}
              onSyncNow={handleSyncNow}
              onOpenReportPreview={() => setIsReportPreviewOpen(true)}
              onLoadDemoData={async () => {
                await loadDemoData();
                await refreshData();
                showToast('Demo data loaded');
              }}
              onSendTestReport={sendCurrentMonthReport}
              onClearAllData={async () => {
                await clearAllTransactions();
                await refreshData();
                showToast('All entries on this device cleared');
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile bottom navigation with centre add button */}
      <nav
        aria-label="Main navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 px-4 pb-safe"
      >
        <div className="mb-3 mx-auto max-w-md grid grid-cols-5 items-center h-16 rounded-[1.75rem] bg-white/90 dark:bg-[#111111]/90 backdrop-blur-xl border border-neutral-200/70 dark:border-white/10 shadow-xl shadow-neutral-900/10">
          {[NAV_ITEMS[0], NAV_ITEMS[1]].map((item) => (
            <NavButton key={item.key} item={item} active={activeTab === item.key} onClick={() => setActiveTab(item.key)} />
          ))}
          <div className="grid place-items-center">
            <button
              type="button"
              onClick={openNew}
              className="-mt-8 w-16 h-16 rounded-full bg-red-600 hover:bg-red-700 text-white grid place-items-center shadow-xl shadow-red-600/30 ring-4 ring-[#F5F5F5] dark:ring-[#000000] active:scale-95 transition"
              aria-label="Add entry"
            >
              <Plus className="w-7 h-7" />
            </button>
          </div>
          {[NAV_ITEMS[2], NAV_ITEMS[3]].map((item) => (
            <NavButton key={item.key} item={item} active={activeTab === item.key} onClick={() => setActiveTab(item.key)} />
          ))}
        </div>
      </nav>

      {!isOnline && (
        <div
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top)+3.75rem)] left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5" /> Offline · saving on this device
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-28 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-full bg-neutral-900 dark:bg-white px-4 py-2.5 text-sm font-medium text-white dark:text-neutral-900 shadow-xl max-w-[90vw] text-center animate-fade-in"
        >
          {toastMessage}
        </div>
      )}

      <TransactionModal
        isOpen={isModalOpen}
        editingTransaction={editingTx}
        defaultPaymentMethod={settings.defaultPaymentMethod}
        currencySymbol={currencySymbol}
        onClose={() => {
          setIsModalOpen(false);
          setEditingTx(null);
        }}
        onDelete={handleDeleteTransaction}
        onSave={handleSaveTransaction}
      />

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

function NavButton({
  item,
  active,
  onClick,
}: {
  item: (typeof NAV_ITEMS)[number];
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`flex flex-col items-center justify-center h-full gap-0.5 transition-colors ${
        active ? 'text-red-600 dark:text-red-500' : 'text-neutral-400 dark:text-neutral-500'
      }`}
    >
      <Icon className="w-5 h-5" />
      <span className="text-[10px] font-semibold">{item.label}</span>
    </button>
  );
}
