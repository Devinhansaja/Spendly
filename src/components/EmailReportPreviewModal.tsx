import React from 'react';
import { Send, X } from 'lucide-react';
import { formatCurrency } from '../lib/analytics';
import { MonthlySummary } from '../types/finance';

interface EmailReportPreviewModalProps {
  isOpen: boolean;
  summary: MonthlySummary;
  currency: string;
  reportEmail: string;
  onClose: () => void;
  onSendTestReport?: () => void;
  sending?: boolean;
}

function formatDelta(pct: number | null, invertGood = false): { text: string; tone: string } {
  if (pct === null) return { text: 'No prior month data', tone: '#64748B' };
  const arrow = pct >= 0 ? '↑' : '↓';
  const abs = Math.abs(pct).toFixed(1);
  const isPositiveGood = invertGood ? pct <= 0 : pct >= 0;
  return {
    text: `${arrow} ${abs}% vs last month`,
    tone: isPositiveGood ? '#16A34A' : '#DC2626',
  };
}

export const EmailReportPreviewModal: React.FC<EmailReportPreviewModalProps> = ({
  isOpen,
  summary,
  currency,
  reportEmail,
  onClose,
  onSendTestReport,
  sending = false,
}) => {
  if (!isOpen) return null;

  const subject = `💰 Money report – ${summary.monthLabel}`;
  const incomeDelta = formatDelta(summary.incomeChangePct, false);
  const expenseDelta = formatDelta(summary.expenseChangePct, true);
  const savingsDelta = formatDelta(summary.savingsChangePct, false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-preview-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 id="email-preview-title" className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              Monthly Gmail Report Preview
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              To: {reportEmail || '(set report_email in Settings)'} · Subject: {subject}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onSendTestReport && (
              <button
                type="button"
                onClick={onSendTestReport}
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60 transition-colors min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Send test report now'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close email preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Simulated Gmail HTML body */}
        <div className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-4 sm:p-6">
          <div className="max-w-xl mx-auto bg-white text-slate-900 rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="bg-teal-800 text-white px-6 py-5">
              <div className="text-xs text-teal-200">Automated Monthly Statement</div>
              <div className="text-xl font-bold mt-1">{subject}</div>
              <div className="text-xs text-teal-100 mt-1">
                Attachments included in Gmail: transactions-{summary.monthKey}.csv, report-{summary.monthKey}.pdf
              </div>
            </div>

            {summary.entryCount === 0 ? (
              <div className="p-6 text-sm text-slate-700">
                <p className="font-semibold text-base text-slate-900">No entries recorded</p>
                <p className="mt-2 text-slate-600">
                  No income or expense transactions were logged for {summary.monthLabel}. Your scheduled trigger still ran successfully on Asia/Colombo time.
                </p>
              </div>
            ) : (
              <div className="p-6 space-y-6 text-sm">
                {/* Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-[11px] text-slate-500">Total Income</div>
                    <div className="text-base font-bold font-mono tabular-nums text-emerald-700 mt-1">
                      {formatCurrency(summary.totalIncome, currency)}
                    </div>
                    <div className="text-[11px] mt-1" style={{ color: incomeDelta.tone }}>
                      {incomeDelta.text}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-[11px] text-slate-500">Total Expense</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {formatCurrency(summary.totalExpense, currency)}
                    </div>
                    <div className="text-[11px] mt-1" style={{ color: expenseDelta.tone }}>
                      {expenseDelta.text}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-[11px] text-slate-500">Net Savings</div>
                    <div className="text-base font-bold font-mono tabular-nums text-teal-700 mt-1">
                      {formatCurrency(summary.savings, currency)}
                    </div>
                    <div className="text-[11px] mt-1" style={{ color: savingsDelta.tone }}>
                      {savingsDelta.text}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-[11px] text-slate-500">Savings Rate</div>
                    <div className="text-base font-bold font-mono tabular-nums text-slate-900 mt-1">
                      {summary.savingsRate.toFixed(1)}%
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {summary.entryCount} entries
                    </div>
                  </div>
                </div>

                {/* Spending by Category */}
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">
                    Spending by Category (with inline cid:categoryPie chart in Gmail)
                  </h3>
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-left">
                        <th className="py-2 px-3 border-b border-slate-200">Category</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Amount</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.categoryBreakdown.map((c) => (
                        <tr key={c.category} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-medium text-slate-800">{c.category}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(c.amount, currency)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {c.percentage.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Budget Status */}
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Budget Status per Category</h3>
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-left">
                        <th className="py-2 px-3 border-b border-slate-200">Category</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Spent / Limit</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.budgetStatuses.map((b) => (
                        <tr key={b.category} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-medium text-slate-800">{b.category}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(b.spent, currency)} / {formatCurrency(b.limit, currency)}
                          </td>
                          <td
                            className="py-2 px-3 text-right font-semibold"
                            style={{
                              color:
                                b.status === 'Over limit'
                                  ? '#DC2626'
                                  : b.status === 'Near limit'
                                  ? '#D97706'
                                  : '#16A34A',
                            }}
                          >
                            {b.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Top 5 Biggest Expenses */}
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Top 5 Biggest Expenses</h3>
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-left">
                        <th className="py-2 px-3 border-b border-slate-200">Date</th>
                        <th className="py-2 px-3 border-b border-slate-200">Category · Note</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.top5Expenses.map((tx) => (
                        <tr key={tx.id} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-600">{tx.date}</td>
                          <td className="py-2 px-3 text-slate-800">
                            {tx.category}{tx.note ? ` · ${tx.note}` : ''}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                            {formatCurrency(tx.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Payment Method Breakdown */}
                <div>
                  <h3 className="font-semibold text-slate-900 mb-2">Payment Method Breakdown</h3>
                  <table className="w-full text-xs border-collapse border border-slate-200">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600 text-left">
                        <th className="py-2 px-3 border-b border-slate-200">Method</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Entries</th>
                        <th className="py-2 px-3 border-b border-slate-200 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.paymentBreakdown.map((pm) => (
                        <tr key={pm.method} className="border-b border-slate-100">
                          <td className="py-2 px-3 font-medium text-slate-800">{pm.method}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">{pm.count}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatCurrency(pm.amount, currency)} ({pm.percentage.toFixed(0)}%)
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
