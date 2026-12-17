import React, { useMemo } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  ChartOptions,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { Bar, Line, Pie } from 'react-chartjs-2';
import { formatCurrency } from '../lib/analytics';
import { MonthlySummary, SixMonthTrendPoint } from '../types/finance';

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

interface ChartsPanelProps {
  summary: MonthlySummary;
  sixMonthTrend: SixMonthTrendPoint[];
  currency: string;
  isDark: boolean;
  onEditBudgets: () => void;
}

export const ChartsPanel: React.FC<ChartsPanelProps> = ({
  summary,
  sixMonthTrend,
  currency,
  isDark,
  onEditBudgets,
}) => {
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.06)';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const legendColor = isDark ? '#CBD5E1' : '#334155';

  // 1. Pie chart by category
  const pieData = useMemo(
    () => ({
      labels: summary.categoryBreakdown.map((c) => c.category),
      datasets: [
        {
          data: summary.categoryBreakdown.map((c) => c.amount),
          backgroundColor: summary.categoryBreakdown.map((c) => c.color),
          borderColor: isDark ? '#0F172A' : '#FFFFFF',
          borderWidth: 2,
          hoverOffset: 6,
        },
      ],
    }),
    [summary.categoryBreakdown, isDark]
  );

  const pieOptions: ChartOptions<'pie'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false,
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const val = Number(ctx.raw || 0);
              const total = summary.totalExpense || 1;
              const pct = ((val / total) * 100).toFixed(1);
              return ` ${ctx.label}: ${formatCurrency(val, currency)} (${pct}%)`;
            },
          },
        },
      },
    }),
    [currency, summary.totalExpense]
  );

  // 2. Daily spending bar chart
  const dailyBarData = useMemo(
    () => ({
      labels: summary.dailyExpenses.map((d) => d.label),
      datasets: [
        {
          label: 'Daily Expense',
          data: summary.dailyExpenses.map((d) => d.amount),
          backgroundColor: isDark ? '#A78BFA' : '#000000',
          borderRadius: 4,
          maxBarThickness: 18,
        },
      ],
    }),
    [summary.dailyExpenses, isDark]
  );

  const barOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            title: (items) => `Day ${items[0]?.label || ''}`,
            label: (ctx) => ` Spent: ${formatCurrency(Number(ctx.raw || 0), currency)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            callback: (value) => formatCurrency(Number(value), currency).replace(/\.00$/, ''),
          },
        },
      },
    }),
    [currency, gridColor, tickColor]
  );

  // 3. Income vs. Expense line chart (cumulative cashflow trajectory across the month)
  const incomeVsExpenseData = useMemo(() => {
    let cumIncome = 0;
    let cumExpense = 0;
    const labels: string[] = [];
    const incSeries: number[] = [];
    const expSeries: number[] = [];

    summary.dailyIncomeVsExpense.forEach((d) => {
      cumIncome += d.income;
      cumExpense += d.expense;
      labels.push(d.label);
      incSeries.push(cumIncome);
      expSeries.push(cumExpense);
    });

    return {
      labels,
      datasets: [
        {
          label: 'Cumulative Income',
          data: incSeries,
          borderColor: '#16A34A',
          backgroundColor: 'rgba(22, 163, 74, 0.08)',
          borderWidth: 2.25,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: true,
        },
        {
          label: 'Cumulative Expense',
          data: expSeries,
          borderColor: '#DC2626',
          backgroundColor: 'rgba(220, 38, 38, 0.06)',
          borderWidth: 2.25,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: true,
        },
      ],
    };
  }, [summary.dailyIncomeVsExpense]);

  const lineOptions: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { color: legendColor, boxWidth: 12, usePointStyle: true, pointStyle: 'line' },
        },
        tooltip: {
          callbacks: {
            title: (items) => `Day ${items[0]?.label || ''}`,
            label: (ctx) => ` ${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw || 0), currency)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 },
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            callback: (value) => formatCurrency(Number(value), currency).replace(/\.00$/, ''),
          },
        },
      },
    }),
    [currency, gridColor, legendColor, tickColor]
  );

  // 5. 6-month trend chart
  const sixMonthData = useMemo(
    () => ({
      labels: sixMonthTrend.map((p) => p.label),
      datasets: [
        {
          label: 'Income',
          data: sixMonthTrend.map((p) => p.income),
          backgroundColor: '#16A34A',
          borderRadius: 4,
          maxBarThickness: 22,
        },
        {
          label: 'Expense',
          data: sixMonthTrend.map((p) => p.expense),
          backgroundColor: isDark ? '#F87171' : '#DC2626',
          borderRadius: 4,
          maxBarThickness: 22,
        },
        {
          label: 'Savings',
          data: sixMonthTrend.map((p) => p.savings),
          backgroundColor: isDark ? '#C4B5FD' : '#000000',
          borderRadius: 4,
          maxBarThickness: 22,
        },
      ],
    }),
    [sixMonthTrend, isDark]
  );

  const sixMonthOptions: ChartOptions<'bar'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          align: 'end',
          labels: { color: legendColor, boxWidth: 12 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatCurrency(Number(ctx.raw || 0), currency)}`,
          },
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor },
        },
        y: {
          beginAtZero: true,
          grid: { color: gridColor },
          ticks: {
            color: tickColor,
            callback: (value) => formatCurrency(Number(value), currency).replace(/\.00$/, ''),
          },
        },
      },
    }),
    [currency, gridColor, legendColor, tickColor]
  );

  return (
    <div className="space-y-6">
      {/* Row 1: Pie Chart by Category + Daily Spending Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-5 rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Spending by Category
            </h2>
            <span className="text-xs text-neutral-500 dark:text-neutral-400 tabular-nums">
              {formatCurrency(summary.totalExpense, currency)}
            </span>
          </div>

          {summary.categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-neutral-500 dark:text-neutral-400">
              No expense entries recorded for {summary.monthLabel}.
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div className="h-52 relative">
                <Pie data={pieData} options={pieOptions} />
              </div>
              <ul className="space-y-2.5 text-sm">
                {summary.categoryBreakdown.map((item) => (
                  <li key={item.category} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate text-neutral-700 dark:text-neutral-200">
                        {item.category}
                      </span>
                    </span>
                    <span className="tabular-nums tabular-nums text-xs text-neutral-900 dark:text-neutral-100 shrink-0">
                      {item.percentage.toFixed(0)}% · {formatCurrency(item.amount, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Daily Spending
            </h2>
            <span className="text-xs text-neutral-500 dark:text-neutral-400">
              {summary.monthLabel}
            </span>
          </div>
          <div className="mt-4 h-60 flex-1">
            <Bar data={dailyBarData} options={barOptions} />
          </div>
        </section>
      </div>

      {/* Row 2: Income vs Expense Line Chart + Budget Progress Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 flex flex-col">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
                Income vs. Expense
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                Cumulative monthly trajectory across {summary.monthLabel}
              </p>
            </div>
          </div>
          <div className="mt-3 h-64 flex-1">
            <Line data={incomeVsExpenseData} options={lineOptions} />
          </div>
        </section>

        <section className="lg:col-span-5 rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              Budget Progress
            </h2>
            <button
              type="button"
              onClick={onEditBudgets}
              className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline whitespace-nowrap shrink-0"
            >
              Adjust limits
            </button>
          </div>

          {summary.budgetStatuses.length === 0 ? (
            <div className="flex-1 flex items-center justify-center py-12 text-sm text-neutral-500 dark:text-neutral-400">
              No category budgets configured yet.
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
              {summary.budgetStatuses.map((b) => {
                const clampedPct = Math.min(100, Math.max(0, b.percentage));
                const barClass =
                  b.status === 'Over limit'
                    ? 'bg-red-600'
                    : b.status === 'Near limit'
                    ? 'bg-amber-600'
                    : 'bg-red-700 dark:bg-red-500';
                const statusTextClass =
                  b.status === 'Over limit'
                    ? 'text-red-700 dark:text-red-400'
                    : b.status === 'Near limit'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400';

                return (
                  <div key={b.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-medium text-neutral-800 dark:text-neutral-200 truncate">
                        {b.category}
                      </span>
                      <span className="tabular-nums tabular-nums text-neutral-600 dark:text-neutral-300 whitespace-nowrap shrink-0">
                        {formatCurrency(b.spent, currency)} / {formatCurrency(b.limit, currency)}
                        <span aria-hidden="true"> · </span>
                        <span className={`font-sans font-semibold ${statusTextClass}`}>{b.status}</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded-full bg-neutral-100 dark:bg-white/5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                        style={{ width: `${clampedPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: 6-Month Trend Chart */}
      <section className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
              6-Month Cashflow Trend
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Monthly income, total expenses, and net savings over the trailing 6 months
            </p>
          </div>
        </div>
        <div className="mt-3 h-72">
          <Bar data={sixMonthData} options={sixMonthOptions} />
        </div>
      </section>
    </div>
  );
};
