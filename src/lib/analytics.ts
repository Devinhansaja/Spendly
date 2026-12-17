import {
  Budget,
  BudgetHealth,
  BudgetStatusItem,
  CATEGORY_COLORS,
  CURRENCY_OPTIONS,
  MonthlySummary,
  PAYMENT_METHODS,
  PaymentMethod,
  SixMonthTrendPoint,
  Transaction,
} from '../types/finance';

export function getMonthKey(dateStr: string): string {
  return dateStr.slice(0, 7);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthKey(monthKey: string, offset: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string, short = false): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', {
    month: short ? 'short' : 'long',
    year: 'numeric',
  });
}

export function formatCurrency(amount: number, currencyCode: string): string {
  const found = CURRENCY_OPTIONS.find((c) => c.code === currencyCode);
  if (currencyCode === 'LKR') {
    const abs = Math.abs(amount).toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    return `${amount < 0 ? '-' : ''}Rs. ${abs}`;
  }
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${found?.symbol ?? '$'}${amount.toFixed(2)}`;
  }
}

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function computeMonthlySummary(
  transactions: Transaction[],
  budgets: Budget[],
  monthKey: string
): MonthlySummary {
  const active = transactions.filter((t) => t.syncStatus !== 'deleted');
  const monthTxs = active.filter((t) => getMonthKey(t.date) === monthKey);
  const prevKey = shiftMonthKey(monthKey, -1);
  const prevTxs = active.filter((t) => getMonthKey(t.date) === prevKey);

  let totalIncome = 0;
  let totalExpense = 0;
  const catMap = new Map<string, number>();
  const pmMap = new Map<PaymentMethod, { amount: number; count: number }>();

  monthTxs.forEach((t) => {
    if (t.type === 'income') {
      totalIncome += t.amount;
    } else {
      totalExpense += t.amount;
      catMap.set(t.category, (catMap.get(t.category) || 0) + t.amount);
      const pmPrev = pmMap.get(t.paymentMethod) || { amount: 0, count: 0 };
      pmMap.set(t.paymentMethod, {
        amount: pmPrev.amount + t.amount,
        count: pmPrev.count + 1,
      });
    }
  });

  let prevIncome = 0;
  let prevExpense = 0;
  prevTxs.forEach((t) => {
    if (t.type === 'income') prevIncome += t.amount;
    else prevExpense += t.amount;
  });

  const savings = totalIncome - totalExpense;
  const prevSavings = prevIncome - prevExpense;
  const savingsRate = totalIncome > 0 ? (savings / totalIncome) * 100 : 0;

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      percentage: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      color: CATEGORY_COLORS[category] || '#64748B',
    }))
    .sort((a, b) => b.amount - a.amount);

  const [y, m] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const dailyExpenseTotals = new Array<number>(daysInMonth).fill(0);
  const dailyIncomeTotals = new Array<number>(daysInMonth).fill(0);

  monthTxs.forEach((t) => {
    const day = Number(t.date.slice(8, 10));
    if (day >= 1 && day <= daysInMonth) {
      if (t.type === 'expense') dailyExpenseTotals[day - 1] += t.amount;
      else dailyIncomeTotals[day - 1] += t.amount;
    }
  });

  const dailyExpenses = dailyExpenseTotals.map((amount, i) => ({
    day: i + 1,
    label: String(i + 1),
    amount,
  }));

  const dailyIncomeVsExpense = dailyExpenseTotals.map((expense, i) => ({
    day: i + 1,
    label: String(i + 1),
    income: dailyIncomeTotals[i],
    expense,
  }));

  const budgetMap = new Map(budgets.map((b) => [b.category, b.monthlyLimit]));
  const allBudgetCategories = Array.from(
    new Set([...budgets.map((b) => b.category), ...Array.from(catMap.keys())])
  );

  const budgetStatuses: BudgetStatusItem[] = allBudgetCategories
    .map((category) => {
      const limit = budgetMap.get(category) ?? 0;
      const spent = catMap.get(category) ?? 0;
      const percentage = limit > 0 ? (spent / limit) * 100 : spent > 0 ? 100 : 0;
      let status: BudgetHealth = 'OK';
      if (limit > 0) {
        if (spent > limit) status = 'Over limit';
        else if (percentage >= 80) status = 'Near limit';
      }
      return {
        category,
        spent,
        limit,
        percentage,
        status,
      };
    })
    .filter((b) => b.limit > 0 || b.spent > 0)
    .sort((a, b) => b.percentage - a.percentage);

  const top5Expenses = monthTxs
    .filter((t) => t.type === 'expense')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const paymentBreakdown = PAYMENT_METHODS.map((method) => {
    const info = pmMap.get(method) || { amount: 0, count: 0 };
    return {
      method,
      amount: info.amount,
      count: info.count,
      percentage: totalExpense > 0 ? (info.amount / totalExpense) * 100 : 0,
    };
  })
    .filter((item) => item.count > 0 || item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    totalIncome,
    totalExpense,
    savings,
    savingsRate,
    entryCount: monthTxs.length,
    prevMonthLabel: formatMonthLabel(prevKey, true),
    incomeChangePct: pctChange(totalIncome, prevIncome),
    expenseChangePct: pctChange(totalExpense, prevExpense),
    savingsChangePct: pctChange(savings, prevSavings),
    categoryBreakdown,
    dailyExpenses,
    dailyIncomeVsExpense,
    budgetStatuses,
    top5Expenses,
    paymentBreakdown,
  };
}

export function computeSixMonthTrend(
  transactions: Transaction[],
  anchorMonthKey: string
): SixMonthTrendPoint[] {
  const active = transactions.filter((t) => t.syncStatus !== 'deleted');
  const points: SixMonthTrendPoint[] = [];

  for (let i = -5; i <= 0; i++) {
    const key = shiftMonthKey(anchorMonthKey, i);
    const monthTxs = active.filter((t) => getMonthKey(t.date) === key);
    let income = 0;
    let expense = 0;
    monthTxs.forEach((t) => {
      if (t.type === 'income') income += t.amount;
      else expense += t.amount;
    });
    points.push({
      monthKey: key,
      label: formatMonthLabel(key, true),
      income,
      expense,
      savings: income - expense,
    });
  }

  return points;
}

export function exportTransactionsCSV(transactions: Transaction[], monthKey?: string): void {
  const rows = transactions
    .filter((t) => t.syncStatus !== 'deleted')
    .filter((t) => (!monthKey || monthKey === 'all' ? true : getMonthKey(t.date) === monthKey));

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const header = ['Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Note', 'ID', 'Sync Status'];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.date,
        r.type,
        r.category,
        r.amount.toFixed(2),
        r.paymentMethod,
        r.note,
        r.id,
        r.syncStatus,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `coffer-transactions-${monthKey || 'all'}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
