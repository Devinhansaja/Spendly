import React, { useState } from 'react';
import { formatCurrency } from '../lib/analytics';
import { Budget, EXPENSE_CATEGORIES, MonthlySummary } from '../types/finance';

interface BudgetsViewProps {
  budgets: Budget[];
  summary: MonthlySummary;
  currency: string;
  onSaveBudget: (category: string, limit: number) => Promise<void>;
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  budgets,
  summary,
  currency,
  onSaveBudget,
}) => {
  const budgetMap = new Map<string, number>(budgets.map((b) => [b.category, b.monthlyLimit]));
  const spentMap = new Map<string, number>(
    summary.categoryBreakdown.map((c) => [c.category, c.amount])
  );

  const [drafts, setDrafts] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    EXPENSE_CATEGORIES.forEach((cat) => {
      initial[cat] = String(budgetMap.get(cat) ?? 0);
    });
    return initial;
  });

  const [savingCategory, setSavingCategory] = useState<string | null>(null);
  const [savedCategory, setSavedCategory] = useState<string | null>(null);

  const handleSave = async (category: string) => {
    const parsed = parseFloat(drafts[category] || '0');
    const limit = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    setSavingCategory(category);
    await onSaveBudget(category, limit);
    setSavingCategory(null);
    setSavedCategory(category);
    setTimeout(() => setSavedCategory((curr) => (curr === category ? null : curr)), 2000);
  };

  const totalBudgeted = EXPENSE_CATEGORIES.reduce(
    (sum, cat) => sum + (budgetMap.get(cat) ?? 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            Monthly Category Budgets
          </h2>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            Limits sync to the Google Sheets Budgets tab and power your monthly email status table.
          </p>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-xs text-neutral-500 dark:text-neutral-400">
            Total Spent vs. Total Budget ({summary.monthLabel})
          </div>
          <div className="text-lg font-semibold text-neutral-900 dark:text-neutral-100 mt-0.5">
            {formatCurrency(summary.totalExpense, currency)} / {formatCurrency(totalBudgeted, currency)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {EXPENSE_CATEGORIES.map((category) => {
          const limit = budgetMap.get(category) ?? 0;
          const spent = spentMap.get(category) ?? 0;
          const pct = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0;
          const status =
            limit > 0 && spent > limit
              ? 'Over limit'
              : limit > 0 && pct >= 80
              ? 'Near limit'
              : 'OK';

          const barClass =
            status === 'Over limit'
              ? 'bg-red-600'
              : status === 'Near limit'
              ? 'bg-amber-600'
              : 'bg-red-700 dark:bg-red-500';
          const statusTextClass =
            status === 'Over limit'
              ? 'text-red-700 dark:text-red-400'
              : status === 'Near limit'
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-emerald-700 dark:text-emerald-400';

          return (
            <div
              key={category}
              className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 space-y-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {category}
                </h3>
                <span className={`text-xs font-semibold ${statusTextClass}`}>
                  {status}
                </span>
              </div>

              <div className="flex items-baseline justify-between text-xs tabular-nums text-neutral-600 dark:text-neutral-300">
                <span>Spent: {formatCurrency(spent, currency)}</span>
                <span>{limit > 0 ? `${pct.toFixed(0)}% used` : 'No limit set'}</span>
              </div>

              <div className="h-2 w-full rounded-full bg-neutral-100 dark:bg-white/5 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <label className="sr-only" htmlFor={`budget-${category}`}>
                  Monthly limit for {category}
                </label>
                <input
                  id={`budget-${category}`}
                  type="number"
                  min="0"
                  step="10"
                  inputMode="decimal"
                  value={drafts[category] ?? '0'}
                  onChange={(e) =>
                    setDrafts((prev) => ({ ...prev, [category]: e.target.value }))
                  }
                  className="flex-1 min-h-[42px] rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 px-3 py-1.5 tabular-nums text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
                />
                <button
                  type="button"
                  onClick={() => handleSave(category)}
                  disabled={savingCategory === category}
                  className="min-h-[42px] px-4 py-1.5 rounded-xl bg-neutral-900 dark:bg-red-700 text-xs font-medium text-white hover:bg-neutral-800 dark:hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {savingCategory === category
                    ? 'Saving...'
                    : savedCategory === category
                    ? 'Saved'
                    : 'Update'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
