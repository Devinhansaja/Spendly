/**
 * Spendly — Google Apps Script Backend & Monthly Automated Gmail Reporter
 *
 * Security: every request must include the secret key stored in
 *   Project Settings → Script Properties → API_KEY
 * Run setupApiKey() once to generate it, then paste the key into the app's Settings.
 *
 * Sheets used in the bound Google Spreadsheet:
 *   1. "Transactions": id | date | type | amount | category | paymentMethod | note | createdAt | updatedAt
 *   2. "Budgets":      category | monthlyLimit | updatedAt
 *   3. "Settings":     key | value   (must include key: "report_email")
 */

const SHEET_TRANSACTIONS = 'Transactions';
const SHEET_BUDGETS = 'Budgets';
const SHEET_SETTINGS = 'Settings';
const TIMEZONE_COLOMBO = 'Asia/Colombo';

/**
 * Run once to initialize the required sheets and headers.
 */
function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let txSheet = ss.getSheetByName(SHEET_TRANSACTIONS);
  if (!txSheet) {
    txSheet = ss.insertSheet(SHEET_TRANSACTIONS);
  }
  if (txSheet.getLastRow() === 0) {
    txSheet.appendRow([
      'id',
      'date',
      'type',
      'amount',
      'category',
      'paymentMethod',
      'note',
      'createdAt',
      'updatedAt',
    ]);
    txSheet.setFrozenRows(1);
  }

  let budgetSheet = ss.getSheetByName(SHEET_BUDGETS);
  if (!budgetSheet) {
    budgetSheet = ss.insertSheet(SHEET_BUDGETS);
  }
  if (budgetSheet.getLastRow() === 0) {
    budgetSheet.appendRow(['category', 'monthlyLimit', 'updatedAt']);
    budgetSheet.setFrozenRows(1);
  }

  let settingsSheet = ss.getSheetByName(SHEET_SETTINGS);
  if (!settingsSheet) {
    settingsSheet = ss.insertSheet(SHEET_SETTINGS);
  }
  if (settingsSheet.getLastRow() === 0) {
    settingsSheet.appendRow(['key', 'value']);
    settingsSheet.appendRow(['report_email', Session.getActiveUser().getEmail() || '']);
    settingsSheet.appendRow(['currency', 'LKR']);
    settingsSheet.setFrozenRows(1);
  }
}

/**
 * Run ONCE to create a random secret key. Copy the key from the execution log
 * (View → Logs) into the Spendly app: Settings → Secret key.
 * Running it again creates a NEW key (the old one stops working).
 */
function setupApiKey() {
  const key = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('API_KEY', key);
  Logger.log('Your Spendly secret key: ' + key);
  return key;
}

function isAuthorized(key) {
  const expected = PropertiesService.getScriptProperties().getProperty('API_KEY');
  if (!expected) return false;
  return String(key || '') === expected;
}

function unauthorizedResponse() {
  return jsonResponse({
    ok: false,
    error: 'Unauthorized: wrong or missing secret key. Run setupApiKey() and copy the key into Spendly settings.',
  });
}

/**
 * Run ONCE manually in the Apps Script editor to schedule the monthly email report
 * on the 1st of every month at 8:00 AM (Asia/Colombo).
 *
 * First-run authorization:
 *   1. Click Run -> select setupTrigger.
 *   2. Click "Review permissions" -> choose your Google account.
 *   3. Click "Advanced" -> "Go to <Project Name> (unsafe)" -> "Allow"
 *      to grant Spreadsheet, MailApp/Gmail, and Script Trigger permissions.
 */
function setupTrigger() {
  setupSheets();

  // Remove any existing triggers for sendPreviousMonthReport to avoid duplicates
  const existingTriggers = ScriptApp.getProjectTriggers();
  existingTriggers.forEach(function (trigger) {
    if (trigger.getHandlerFunction() === 'sendPreviousMonthReport') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('sendPreviousMonthReport')
    .timeBased()
    .onMonthDay(1)
    .atHour(8)
    .inTimezone(TIMEZONE_COLOMBO)
    .create();

  Logger.log('Scheduled sendPreviousMonthReport for the 1st of every month at 08:00 Asia/Colombo.');
}

/**
 * Trigger handler: sends the automated report for the previous calendar month.
 */
function sendPreviousMonthReport() {
  const nowColomboStr = Utilities.formatDate(new Date(), TIMEZONE_COLOMBO, 'yyyy-MM-dd');
  const parts = nowColomboStr.split('-');
  let year = Number(parts[0]);
  let monthIndex = Number(parts[1]) - 2; // 0-indexed previous month
  if (monthIndex < 0) {
    monthIndex = 11;
    year -= 1;
  }
  return sendMonthlyReportForMonth(year, monthIndex);
}

/**
 * GET endpoint: supports ?action=ping and ?action=sync
 */
function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || 'ping';
  if (!isAuthorized(e && e.parameter && e.parameter.key)) {
    return unauthorizedResponse();
  }
  setupSheets();

  if (action === 'ping') {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    return jsonResponse({
      ok: true,
      spreadsheetName: ss.getName(),
      sheets: ss.getSheets().map(function (s) {
        return s.getName();
      }),
      serverTime: new Date().toISOString(),
    });
  }

  if (action === 'sync') {
    return jsonResponse({
      ok: true,
      transactions: readAllTransactions(),
      budgets: readAllBudgets(),
      settings: readSettingsMap(),
      serverTime: new Date().toISOString(),
    });
  }

  return jsonResponse({ ok: false, error: 'Unsupported GET action: ' + action });
}

/**
 * POST endpoint: handles offline sync batch mutations and "Send test report now".
 */
function doPost(e) {
  let body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return jsonResponse({ ok: false, error: 'Invalid JSON payload: ' + err.message });
  }

  if (!isAuthorized(body.key)) {
    return unauthorizedResponse();
  }
  setupSheets();

  const action = body.action || 'sync';

  if (action === 'sync') {
    const result = applySyncMutations(
      body.mutations || [],
      body.budgets || [],
      body.settings || {}
    );
    return jsonResponse({
      ok: true,
      acknowledgedIds: result.acknowledgedIds,
      deletedIds: result.deletedIds,
      transactions: readAllTransactions(),
      budgets: readAllBudgets(),
      serverTime: new Date().toISOString(),
    });
  }

  if (action === 'sendTestReport') {
    if (body.report_email) {
      upsertSetting('report_email', String(body.report_email).trim());
    }
    if (body.currency) {
      upsertSetting('currency', String(body.currency).trim());
    }

    const monthStr = body.month || Utilities.formatDate(new Date(), TIMEZONE_COLOMBO, 'yyyy-MM');
    const mp = monthStr.split('-');
    const year = Number(mp[0]);
    const monthIndex = Number(mp[1]) - 1;

    try {
      const reportOutcome = sendMonthlyReportForMonth(year, monthIndex);
      return jsonResponse({
        ok: true,
        message:
          'Test report sent to ' +
          reportOutcome.sentTo +
          ' (' +
          reportOutcome.entryCount +
          ' entries).',
        sentTo: reportOutcome.sentTo,
        subject: reportOutcome.subject,
        entryCount: reportOutcome.entryCount,
      });
    } catch (err) {
      return jsonResponse({
        ok: false,
        error: err.message || String(err),
      });
    }
  }

  return jsonResponse({ ok: false, error: 'Unsupported POST action: ' + action });
}

/* ============================================================================
 * Monthly Email Report Builder & Sender
 * ========================================================================== */

function sendMonthlyReportForMonth(year, monthIndex) {
  setupSheets();
  const settings = readSettingsMap();
  const reportEmail = String(settings.report_email || '').trim();
  if (!reportEmail) {
    throw new Error(
      'No recipient email found in the "Settings" sheet (key: report_email).'
    );
  }
  const currency = String(settings.currency || 'LKR').trim();

  const targetMonthDate = new Date(year, monthIndex, 1);
  const monthKey = Utilities.formatDate(targetMonthDate, TIMEZONE_COLOMBO, 'yyyy-MM');
  const monthLabel = Utilities.formatDate(targetMonthDate, TIMEZONE_COLOMBO, 'MMMM yyyy');
  const subject = '💰 Money report – ' + monthLabel;

  let prevYear = year;
  let prevMonthIndex = monthIndex - 1;
  if (prevMonthIndex < 0) {
    prevMonthIndex = 11;
    prevYear -= 1;
  }
  const prevMonthKey = Utilities.formatDate(
    new Date(prevYear, prevMonthIndex, 1),
    TIMEZONE_COLOMBO,
    'yyyy-MM'
  );

  const allTxs = readAllTransactions();
  const monthTxs = allTxs.filter(function (t) {
    return String(t.date).slice(0, 7) === monthKey;
  });
  const prevTxs = allTxs.filter(function (t) {
    return String(t.date).slice(0, 7) === prevMonthKey;
  });

  // Empty month fallback
  if (monthTxs.length === 0) {
    const emptyHtml =
      '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:10px;color:#0f172a;">' +
      '<h2 style="margin:0 0 8px 0;color:#111111;">' + escapeHtml(subject) + '</h2>' +
      '<p style="margin:0;font-size:15px;line-height:1.5;">No entries recorded for <strong>' + escapeHtml(monthLabel) + '</strong>.</p>' +
      '</div>';

    MailApp.sendEmail({
      to: reportEmail,
      subject: subject,
      htmlBody: emptyHtml,
      body: subject + '\n\nNo entries recorded for ' + monthLabel + '.',
    });

    return { sentTo: reportEmail, subject: subject, entryCount: 0 };
  }

  // Compute monthly metrics
  let totalIncome = 0;
  let totalExpense = 0;
  const catTotals = {};
  const pmTotals = {};
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const dailyTotals = [];
  for (let d = 0; d < daysInMonth; d++) dailyTotals.push(0);

  monthTxs.forEach(function (tx) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') {
      totalIncome += amt;
    } else {
      totalExpense += amt;
      catTotals[tx.category] = (catTotals[tx.category] || 0) + amt;
      const pm = tx.paymentMethod || 'Other';
      if (!pmTotals[pm]) pmTotals[pm] = { amount: 0, count: 0 };
      pmTotals[pm].amount += amt;
      pmTotals[pm].count += 1;

      const dayNum = Number(String(tx.date).slice(8, 10));
      if (dayNum >= 1 && dayNum <= daysInMonth) {
        dailyTotals[dayNum - 1] += amt;
      }
    }
  });

  let prevIncome = 0;
  let prevExpense = 0;
  prevTxs.forEach(function (tx) {
    const amt = Number(tx.amount) || 0;
    if (tx.type === 'income') prevIncome += amt;
    else prevExpense += amt;
  });

  const savings = totalIncome - totalExpense;
  const prevSavings = prevIncome - prevExpense;
  const savingsPct = totalIncome > 0 ? (savings / totalIncome) * 100 : 0;

  const incomeDeltaStr = formatDeltaHtml(totalIncome, prevIncome, false);
  const expenseDeltaStr = formatDeltaHtml(totalExpense, prevExpense, true);
  const savingsDeltaStr = formatDeltaHtml(savings, prevSavings, false);

  const categoryRows = Object.keys(catTotals)
    .map(function (cat) {
      return {
        category: cat,
        amount: catTotals[cat],
        pct: totalExpense > 0 ? (catTotals[cat] / totalExpense) * 100 : 0,
      };
    })
    .sort(function (a, b) {
      return b.amount - a.amount;
    });

  // Budgets status
  const budgets = readAllBudgets();
  const budgetMap = {};
  budgets.forEach(function (b) {
    budgetMap[b.category] = Number(b.monthlyLimit) || 0;
  });
  const allCats = {};
  Object.keys(budgetMap).forEach(function (c) { allCats[c] = true; });
  Object.keys(catTotals).forEach(function (c) { allCats[c] = true; });

  const budgetRows = Object.keys(allCats)
    .map(function (cat) {
      const limit = budgetMap[cat] || 0;
      const spent = catTotals[cat] || 0;
      let status = 'OK';
      let color = '#16A34A';
      if (limit > 0) {
        const pct = (spent / limit) * 100;
        if (spent > limit) {
          status = 'Over limit';
          color = '#DC2626';
        } else if (pct >= 80) {
          status = 'Near limit';
          color = '#D97706';
        }
      }
      return { category: cat, spent: spent, limit: limit, status: status, color: color };
    })
    .filter(function (r) {
      return r.limit > 0 || r.spent > 0;
    });

  // Top 5 biggest expenses
  const top5 = monthTxs
    .filter(function (t) { return t.type === 'expense'; })
    .sort(function (a, b) { return Number(b.amount) - Number(a.amount); })
    .slice(0, 5);

  // Payment method breakdown
  const pmRows = Object.keys(pmTotals)
    .map(function (pm) {
      return {
        method: pm,
        amount: pmTotals[pm].amount,
        count: pmTotals[pm].count,
        pct: totalExpense > 0 ? (pmTotals[pm].amount / totalExpense) * 100 : 0,
      };
    })
    .sort(function (a, b) { return b.amount - a.amount; });

  // Build native Apps Script Charts (PNG inlineImages)
  const inlineImages = {};
  let hasPieImage = false;
  let hasDailyBarImage = false;

  if (categoryRows.length > 0) {
    const pieTable = Charts.newDataTable()
      .addColumn(Charts.ColumnType.STRING, 'Category')
      .addColumn(Charts.ColumnType.NUMBER, 'Amount');
    categoryRows.forEach(function (row) {
      pieTable.addRow([row.category, row.amount]);
    });
    const pieChart = Charts.newPieChart()
      .setDataTable(pieTable.build())
      .setTitle('Spending by Category')
      .setDimensions(520, 300)
      .setOption('pieHole', 0.35)
      .build();
    inlineImages.categoryPie = pieChart.getAs('image/png');
    hasPieImage = true;
  }

  const barTable = Charts.newDataTable()
    .addColumn(Charts.ColumnType.STRING, 'Day')
    .addColumn(Charts.ColumnType.NUMBER, 'Expense');
  dailyTotals.forEach(function (val, idx) {
    barTable.addRow([String(idx + 1), val]);
  });
  const dailyChart = Charts.newColumnChart()
    .setDataTable(barTable.build())
    .setTitle('Daily Spending (' + monthLabel + ')')
    .setDimensions(540, 260)
    .setColors(['#111111'])
    .setLegendPosition(Charts.Position.NONE)
    .build();
  inlineImages.dailyBar = dailyChart.getAs('image/png');
  hasDailyBarImage = true;

  // Build Gmail-compatible responsive HTML email
  const htmlBody = buildReportHtml({
    subject: subject,
    monthLabel: monthLabel,
    currency: currency,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    savings: savings,
    savingsPct: savingsPct,
    incomeDeltaStr: incomeDeltaStr,
    expenseDeltaStr: expenseDeltaStr,
    savingsDeltaStr: savingsDeltaStr,
    categoryRows: categoryRows,
    budgetRows: budgetRows,
    top5: top5,
    pmRows: pmRows,
    hasPieImage: hasPieImage,
    hasDailyBarImage: hasDailyBarImage,
    forPdf: false,
  });

  // Build CSV & PDF attachments
  const csvContent = buildTransactionsCsv(monthTxs);
  const csvBlob = Utilities.newBlob(
    csvContent,
    'text/csv',
    'transactions-' + monthKey + '.csv'
  );

  const pdfHtml = buildReportHtml({
    subject: subject,
    monthLabel: monthLabel,
    currency: currency,
    totalIncome: totalIncome,
    totalExpense: totalExpense,
    savings: savings,
    savingsPct: savingsPct,
    incomeDeltaStr: incomeDeltaStr,
    expenseDeltaStr: expenseDeltaStr,
    savingsDeltaStr: savingsDeltaStr,
    categoryRows: categoryRows,
    budgetRows: budgetRows,
    top5: top5,
    pmRows: pmRows,
    hasPieImage: false,
    hasDailyBarImage: false,
    forPdf: true,
  });
  const pdfBlob = Utilities.newBlob(pdfHtml, 'text/html', 'report-' + monthKey + '.html')
    .getAs('application/pdf')
    .setName('money-report-' + monthKey + '.pdf');

  MailApp.sendEmail({
    to: reportEmail,
    subject: subject,
    htmlBody: htmlBody,
    inlineImages: inlineImages,
    attachments: [csvBlob, pdfBlob],
  });

  return {
    sentTo: reportEmail,
    subject: subject,
    entryCount: monthTxs.length,
  };
}

function buildReportHtml(data) {
  const c = data.currency;
  const catRowsHtml = data.categoryRows
    .map(function (r) {
      return (
        '<tr>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(r.category) + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + formatMoney(r.amount, c) + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + r.pct.toFixed(1) + '%</td>' +
        '</tr>'
      );
    })
    .join('');

  const budgetRowsHtml = data.budgetRows
    .map(function (b) {
      return (
        '<tr>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(b.category) + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' +
        formatMoney(b.spent, c) + ' / ' + formatMoney(b.limit, c) +
        '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;color:' + b.color + ';">' +
        escapeHtml(b.status) +
        '</td>' +
        '</tr>'
      );
    })
    .join('');

  const top5Html = data.top5
    .map(function (tx) {
      return (
        '<tr>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-family:monospace;">' + escapeHtml(tx.date) + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">' +
        escapeHtml(tx.category + (tx.note ? ' · ' + tx.note : '')) +
        '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;font-weight:bold;">' +
        formatMoney(tx.amount, c) +
        '</td>' +
        '</tr>'
      );
    })
    .join('');

  const pmHtml = data.pmRows
    .map(function (pm) {
      return (
        '<tr>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">' + escapeHtml(pm.method) + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' + pm.count + '</td>' +
        '<td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;font-family:monospace;">' +
        formatMoney(pm.amount, c) + ' (' + pm.pct.toFixed(0) + '%)' +
        '</td>' +
        '</tr>'
      );
    })
    .join('');

  return (
    '<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;padding:16px 8px;">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">' +
    '<tr><td style="background:#111111;color:#ffffff;padding:22px 24px;">' +
    '<div style="font-size:12px;color:#d4d4d4;">Spendly · Monthly summary</div>' +
    '<div style="font-size:22px;font-weight:bold;margin-top:4px;">' + escapeHtml(data.subject) + '</div>' +
    '</td></tr>' +
    '<tr><td style="padding:20px 24px;">' +

    // Summary Cards Table (2x2 for iPhone Gmail legibility)
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;">' +
    '<tr>' +
    '<td width="50%" style="padding:4px;"><div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;">' +
    '<div style="font-size:11px;color:#64748b;">Total Income</div>' +
    '<div style="font-size:18px;font-weight:bold;font-family:monospace;color:#16a34a;margin-top:4px;">' + formatMoney(data.totalIncome, c) + '</div>' +
    '<div style="font-size:11px;margin-top:4px;">' + data.incomeDeltaStr + '</div>' +
    '</div></td>' +
    '<td width="50%" style="padding:4px;"><div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;">' +
    '<div style="font-size:11px;color:#64748b;">Total Expense</div>' +
    '<div style="font-size:18px;font-weight:bold;font-family:monospace;color:#0f172a;margin-top:4px;">' + formatMoney(data.totalExpense, c) + '</div>' +
    '<div style="font-size:11px;margin-top:4px;">' + data.expenseDeltaStr + '</div>' +
    '</div></td>' +
    '</tr>' +
    '<tr>' +
    '<td width="50%" style="padding:4px;"><div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;">' +
    '<div style="font-size:11px;color:#64748b;">Net Savings</div>' +
    '<div style="font-size:18px;font-weight:bold;font-family:monospace;color:#111111;margin-top:4px;">' + formatMoney(data.savings, c) + '</div>' +
    '<div style="font-size:11px;margin-top:4px;">' + data.savingsDeltaStr + '</div>' +
    '</div></td>' +
    '<td width="50%" style="padding:4px;"><div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px;">' +
    '<div style="font-size:11px;color:#64748b;">Savings %</div>' +
    '<div style="font-size:18px;font-weight:bold;font-family:monospace;color:#0f172a;margin-top:4px;">' + data.savingsPct.toFixed(1) + '%</div>' +
    '<div style="font-size:11px;color:#64748b;margin-top:4px;">' + escapeHtml(data.monthLabel) + '</div>' +
    '</div></td>' +
    '</tr>' +
    '</table>' +

    // Spending by Category
    '<h3 style="font-size:15px;margin:20px 0 8px 0;color:#0f172a;">Spending by Category</h3>' +
    (data.hasPieImage
      ? '<div style="text-align:center;margin:8px 0 14px 0;"><img src="cid:categoryPie" alt="Category Pie Chart" style="max-width:100%;height:auto;border:1px solid #e2e8f0;border-radius:8px;" /></div>'
      : '') +
    '<table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border:1px solid #e2e8f0;border-collapse:collapse;">' +
    '<thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Category</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Amount</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Share</th></tr></thead>' +
    '<tbody>' + catRowsHtml + '</tbody></table>' +

    // Daily Spending Chart
    (data.hasDailyBarImage
      ? '<h3 style="font-size:15px;margin:22px 0 8px 0;color:#0f172a;">Daily Spending</h3>' +
        '<div style="text-align:center;margin:8px 0 14px 0;"><img src="cid:dailyBar" alt="Daily Spending Bar Chart" style="max-width:100%;height:auto;border:1px solid #e2e8f0;border-radius:8px;" /></div>'
      : '') +

    // Budget Status
    '<h3 style="font-size:15px;margin:22px 0 8px 0;color:#0f172a;">Budget Status per Category</h3>' +
    '<table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border:1px solid #e2e8f0;border-collapse:collapse;">' +
    '<thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Category</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Spent / Limit</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Status</th></tr></thead>' +
    '<tbody>' + budgetRowsHtml + '</tbody></table>' +

    // Top 5 Biggest Expenses
    '<h3 style="font-size:15px;margin:22px 0 8px 0;color:#0f172a;">Top 5 Biggest Expenses</h3>' +
    '<table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border:1px solid #e2e8f0;border-collapse:collapse;">' +
    '<thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Date</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Category · Note</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Amount</th></tr></thead>' +
    '<tbody>' + top5Html + '</tbody></table>' +

    // Payment Method Breakdown
    '<h3 style="font-size:15px;margin:22px 0 8px 0;color:#0f172a;">Payment Method Breakdown</h3>' +
    '<table width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;border:1px solid #e2e8f0;border-collapse:collapse;">' +
    '<thead><tr style="background:#f8fafc;color:#475569;text-align:left;"><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;">Method</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Count</th><th style="padding:8px 10px;border-bottom:1px solid #e2e8f0;text-align:right;">Total</th></tr></thead>' +
    '<tbody>' + pmHtml + '</tbody></table>' +

    '<p style="margin:22px 0 0 0;font-size:12px;color:#64748b;">Attached: monthly transactions CSV &amp; PDF statement.</p>' +
    '</td></tr></table></td></tr></table></body></html>'
  );
}

/* ============================================================================
 * Spreadsheet Read / Sync Helpers
 * ========================================================================== */

function readAllTransactions() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSACTIONS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 9).getValues();
  return values
    .filter(function (row) { return Boolean(row[0]); })
    .map(function (row) {
      let dateStr = row[1];
      if (dateStr instanceof Date) {
        dateStr = Utilities.formatDate(dateStr, TIMEZONE_COLOMBO, 'yyyy-MM-dd');
      } else {
        dateStr = String(dateStr).slice(0, 10);
      }
      return {
        id: String(row[0]),
        date: dateStr,
        type: String(row[2]),
        amount: Number(row[3]) || 0,
        category: String(row[4]),
        paymentMethod: String(row[5]),
        note: String(row[6] || ''),
        createdAt: String(row[7] || ''),
        updatedAt: String(row[8] || ''),
        syncStatus: 'synced',
      };
    });
}

function readAllBudgets() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_BUDGETS);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
  return values
    .filter(function (row) { return Boolean(row[0]); })
    .map(function (row) {
      return {
        category: String(row[0]),
        monthlyLimit: Number(row[1]) || 0,
        updatedAt: String(row[2] || ''),
      };
    });
}

function readSettingsMap() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SETTINGS);
  if (!sheet || sheet.getLastRow() < 2) return {};
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  const map = {};
  values.forEach(function (row) {
    if (row[0]) map[String(row[0]).trim()] = row[1];
  });
  return map;
}

function upsertSetting(key, value) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_SETTINGS);
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      if (String(keys[i][0]).trim() === key) {
        sheet.getRange(i + 2, 2).setValue(value);
        return;
      }
    }
  }
  sheet.appendRow([key, value]);
}

function applySyncMutations(mutations, budgets, incomingSettings) {
  const txSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_TRANSACTIONS);
  const acknowledgedIds = [];
  const deletedIds = [];

  const existing = readAllTransactions();
  const rowMap = {};
  existing.forEach(function (item, idx) {
    rowMap[item.id] = idx + 2;
  });

  // Process deletes first (descending row index to preserve offsets)
  const deleteRows = [];
  mutations.forEach(function (m) {
    if (m.syncStatus === 'deleted') {
      deletedIds.push(m.id);
      if (rowMap[m.id]) deleteRows.push(rowMap[m.id]);
    }
  });
  deleteRows.sort(function (a, b) { return b - a; }).forEach(function (rowIndex) {
    txSheet.deleteRow(rowIndex);
  });

  // Re-index after deletes and apply upserts
  const afterDelete = readAllTransactions();
  const freshRowMap = {};
  afterDelete.forEach(function (item, idx) {
    freshRowMap[item.id] = idx + 2;
  });

  mutations.forEach(function (m) {
    if (m.syncStatus !== 'deleted') {
      const rowValues = [
        m.id,
        m.date,
        m.type,
        Number(m.amount) || 0,
        m.category,
        m.paymentMethod,
        m.note || '',
        m.createdAt || new Date().toISOString(),
        m.updatedAt || new Date().toISOString(),
      ];
      if (freshRowMap[m.id]) {
        txSheet.getRange(freshRowMap[m.id], 1, 1, 9).setValues([rowValues]);
      } else {
        txSheet.appendRow(rowValues);
      }
      acknowledgedIds.push(m.id);
    }
  });

  if (budgets && budgets.length > 0) {
    const bSheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_BUDGETS);
    if (bSheet.getLastRow() > 1) {
      bSheet.getRange(2, 1, bSheet.getLastRow() - 1, 3).clearContent();
    }
    const rows = budgets.map(function (b) {
      return [b.category, Number(b.monthlyLimit) || 0, b.updatedAt || new Date().toISOString()];
    });
    if (rows.length > 0) {
      bSheet.getRange(2, 1, rows.length, 3).setValues(rows);
    }
  }

  if (incomingSettings) {
    if (incomingSettings.report_email) {
      upsertSetting('report_email', String(incomingSettings.report_email).trim());
    }
    if (incomingSettings.currency) {
      upsertSetting('currency', String(incomingSettings.currency).trim());
    }
  }

  return { acknowledgedIds: acknowledgedIds, deletedIds: deletedIds };
}

/* ============================================================================
 * Utilities
 * ========================================================================== */

function formatMoney(amount, currency) {
  const num = Number(amount) || 0;
  const formatted = num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  if (currency === 'USD') return '$' + formatted;
  if (currency === 'EUR') return '€' + formatted;
  if (currency === 'GBP') return '£' + formatted;
  return 'Rs. ' + formatted;
}

function formatDeltaHtml(current, previous, invertGood) {
  if (previous === 0) {
    return '<span style="color:#64748b;">No prior month data</span>';
  }
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const arrow = pct >= 0 ? '↑' : '↓';
  const good = invertGood ? pct <= 0 : pct >= 0;
  const color = good ? '#16a34a' : '#dc2626';
  return (
    '<span style="color:' + color + ';font-weight:bold;">' +
    arrow + ' ' + Math.abs(pct).toFixed(1) + '% vs prev month</span>'
  );
}

function buildTransactionsCsv(txs) {
  const esc = function (v) {
    const s = String(v == null ? '' : v);
    if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const header = ['Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Note', 'ID'].join(',');
  const lines = txs.map(function (t) {
    return [t.date, t.type, t.category, Number(t.amount).toFixed(2), t.paymentMethod, t.note, t.id]
      .map(esc)
      .join(',');
  });
  return [header].concat(lines).join('\n');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
