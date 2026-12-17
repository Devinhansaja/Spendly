import emailjs from '@emailjs/browser';
import { AppSettings, MonthlySummary } from '../types/finance';
import { formatCurrency } from './analytics';

export interface EmailOutcome {
  ok: boolean;
  message: string;
}

export function isEmailJsConfigured(s: AppSettings): boolean {
  return Boolean(s.emailjsServiceId && s.emailjsTemplateId && s.emailjsPublicKey && s.reportEmail);
}

function esc(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function delta(pct: number | null, invertGood = false): string {
  if (pct === null) return '<span style="color:#737373;">No data last month</span>';
  const up = pct >= 0;
  const good = invertGood ? !up : up;
  return `<span style="color:${good ? '#16a34a' : '#dc2626'};font-weight:bold;">${up ? '↑' : '↓'} ${Math.abs(pct).toFixed(1)}%</span>`;
}

function bar(pct: number, color = '#000000'): string {
  const w = Math.max(1, Math.min(100, Math.round(pct)));
  return (
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#e5e5e5;border-radius:4px;">' +
    `<tr><td width="${w}%" style="background:${color};height:8px;border-radius:4px;font-size:0;line-height:0;">&nbsp;</td>` +
    (w < 100 ? `<td style="font-size:0;line-height:0;">&nbsp;</td>` : '') +
    '</tr></table>'
  );
}

/** Builds an email-safe HTML report (inline styles, tables only). */
export function buildReportHtml(summary: MonthlySummary, currency: string): string {
  const m = (n: number) => esc(formatCurrency(n, currency));
  const cell = 'padding:8px 0;border-bottom:1px solid #e5e5e5;font-size:13px;';

  if (summary.entryCount === 0) {
    return (
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e5e5;border-radius:12px;color:#0a0a0a;">' +
      `<h2 style="margin:0 0 8px 0;">Spendly · ${esc(summary.monthLabel)}</h2>` +
      `<p style="margin:0;font-size:15px;">No entries recorded for <strong>${esc(summary.monthLabel)}</strong>.</p></div>`
    );
  }

  const card = (label: string, value: string, sub: string, dark = false) =>
    `<td width="50%" style="padding:4px;"><div style="border-radius:12px;padding:14px;${
      dark ? 'background:#000000;color:#ffffff;' : 'border:1px solid #e5e5e5;color:#0a0a0a;'
    }">` +
    `<div style="font-size:11px;${dark ? 'color:#a3a3a3;' : 'color:#737373;'}">${label}</div>` +
    `<div style="font-size:19px;font-weight:bold;margin-top:4px;">${value}</div>` +
    `<div style="font-size:11px;margin-top:4px;">${sub}</div></div></td>`;

  const categories = summary.categoryBreakdown
    .map(
      (c) =>
        `<tr><td style="${cell}">${esc(c.category)}</td><td style="${cell}text-align:right;font-weight:bold;">${m(c.amount)}</td><td style="${cell}text-align:right;color:#737373;width:48px;">${c.percentage.toFixed(0)}%</td></tr>` +
        `<tr><td colspan="3" style="padding:0 0 6px 0;">${bar(c.percentage)}</td></tr>`
    )
    .join('');

  const maxDay = Math.max(1, ...summary.dailyExpenses.map((d) => d.amount));
  const daily = summary.dailyExpenses
    .filter((d) => d.amount > 0)
    .map(
      (d) =>
        `<tr><td style="padding:3px 8px 3px 0;font-size:12px;color:#737373;width:28px;">${d.day}</td><td style="padding:3px 0;">${bar(
          (d.amount / maxDay) * 100,
          '#dc2626'
        )}</td><td style="padding:3px 0 3px 8px;font-size:12px;text-align:right;white-space:nowrap;">${m(d.amount)}</td></tr>`
    )
    .join('');

  const budgets = summary.budgetStatuses
    .filter((b) => b.limit > 0)
    .map((b) => {
      const color = b.status === 'Over limit' ? '#dc2626' : b.status === 'Near limit' ? '#d97706' : '#16a34a';
      return (
        `<tr><td style="${cell}">${esc(b.category)}</td><td style="${cell}text-align:right;">${m(b.spent)} / ${m(b.limit)}</td>` +
        `<td style="${cell}text-align:right;font-weight:bold;color:${color};">${esc(b.status)}</td></tr>`
      );
    })
    .join('');

  const top5 = summary.top5Expenses
    .map(
      (t, i) =>
        `<tr><td style="${cell}color:#737373;width:20px;">${i + 1}</td><td style="${cell}">${esc(t.note || t.category)}<br><span style="color:#737373;font-size:11px;">${esc(
          t.category
        )} · ${esc(t.date)}</span></td><td style="${cell}text-align:right;font-weight:bold;">${m(t.amount)}</td></tr>`
    )
    .join('');

  const payments = summary.paymentBreakdown
    .map(
      (p) =>
        `<tr><td style="${cell}">${esc(p.method)}</td><td style="${cell}text-align:right;color:#737373;">${p.count}×</td><td style="${cell}text-align:right;font-weight:bold;">${m(
          p.amount
        )}</td></tr>`
    )
    .join('');

  const h3 = (t: string) => `<h3 style="font-size:15px;margin:24px 0 8px 0;color:#0a0a0a;">${t}</h3>`;
  const table = (rows: string) =>
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">${rows}</table>`;

  return (
    '<div style="background:#f5f5f5;padding:16px 8px;font-family:Arial,Helvetica,sans-serif;color:#0a0a0a;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;">' +
    '<tr><td style="background:#000000;color:#ffffff;padding:24px;">' +
    '<div style="font-size:12px;color:#a3a3a3;">SPENDLY · MONTHLY REPORT</div>' +
    `<div style="font-size:24px;font-weight:bold;margin-top:4px;">${esc(summary.monthLabel)}</div>` +
    `<div style="margin-top:6px;font-size:13px;color:#d4d4d4;">${summary.entryCount} entries</div>` +
    '</td></tr><tr><td style="padding:20px 20px 24px 20px;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">' +
    `<tr>${card('Income', m(summary.totalIncome), delta(summary.incomeChangePct))}${card('Expense', m(summary.totalExpense), delta(summary.expenseChangePct, true))}</tr>` +
    `<tr>${card('Savings', m(summary.savings), delta(summary.savingsChangePct), true)}${card('Savings rate', `${summary.savingsRate.toFixed(1)}%`, `<span style="color:#737373;">vs ${esc(summary.prevMonthLabel)}</span>`)}</tr>` +
    '</table>' +
    (categories ? h3('Spending by category') + table(categories) : '') +
    (daily ? h3('Daily spending') + table(daily) : '') +
    (budgets ? h3('Budget status') + table(budgets) : '') +
    (top5 ? h3('Top 5 expenses') + table(top5) : '') +
    (payments ? h3('Payment methods') + table(payments) : '') +
    '<p style="margin:24px 0 0 0;font-size:11px;color:#a3a3a3;text-align:center;">Sent automatically by Spendly</p>' +
    '</td></tr></table></div>'
  );
}

export async function sendReportEmail(settings: AppSettings, summary: MonthlySummary): Promise<EmailOutcome> {
  if (!isEmailJsConfigured(settings)) {
    return { ok: false, message: 'Add your EmailJS Service ID, Template ID, Public key and report email in Settings first.' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, message: 'You are offline. Connect to the internet to send the report.' };
  }
  const subject = `💰 Money report – ${summary.monthLabel}`;
  try {
    await emailjs.send(
      settings.emailjsServiceId.trim(),
      settings.emailjsTemplateId.trim(),
      {
        to_email: settings.reportEmail.trim(),
        subject,
        month: summary.monthLabel,
        total_income: formatCurrency(summary.totalIncome, settings.currency),
        total_expense: formatCurrency(summary.totalExpense, settings.currency),
        savings: formatCurrency(summary.savings, settings.currency),
        report_html: buildReportHtml(summary, settings.currency),
      },
      { publicKey: settings.emailjsPublicKey.trim() }
    );
    return { ok: true, message: `Report for ${summary.monthLabel} sent to ${settings.reportEmail}.` };
  } catch (err) {
    const text =
      err && typeof err === 'object' && 'text' in err ? String((err as { text: unknown }).text) : err instanceof Error ? err.message : 'Unknown error';
    return { ok: false, message: `EmailJS error: ${text}` };
  }
}
