import React from 'react';
import { Send, X } from 'lucide-react';
import { buildReportHtml } from '../lib/emailReport';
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-preview-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <div className="min-w-0">
            <h2 id="email-preview-title" className="text-base font-semibold text-neutral-900 dark:text-neutral-100 truncate">
              Monthly report preview
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
              To: {reportEmail || '(set your email in Settings)'} · Subject: {subject}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onSendTestReport && (
              <button
                type="button"
                onClick={onSendTestReport}
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors min-h-[40px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sending ? 'Sending...' : 'Send test report now'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
              aria-label="Close email preview"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Exactly the HTML that EmailJS sends */}
        <iframe
          title="Email report preview"
          srcDoc={buildReportHtml(summary, currency)}
          sandbox=""
          className="flex-1 w-full min-h-[60vh] bg-neutral-100 border-0"
        />
      </div>
    </div>
  );
};
