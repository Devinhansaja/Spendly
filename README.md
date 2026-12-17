# Coffer — Offline-First Personal Money Tracker PWA

Coffer is an offline-first personal finance Progressive Web App built for iPhone (Safari "Add to Home Screen") and desktop browsers. Every transaction is saved immediately to **IndexedDB**, visualized locally with **Chart.js**, synced bidirectionally with **Google Sheets** via a **Google Apps Script** Web App, and summarized on the 1st of every month via an automated **Gmail** HTML + PDF + CSV report.

---

## Architecture Diagram

```mermaid
flowchart LR
    A[iPhone PWA / Safari Standalone] -->|Instant Local Write| B[(IndexedDB Store)]
    B -->|Online Batch Sync / POST| C[Google Apps Script Web App]
    D[Laptop Browser] -->|Read & Write| C
    C -->|Append / Update Rows| E[(Google Sheets: Transactions, Budgets, Settings)]
    C -->|1st of Month 08:00 Asia/Colombo| F[Apps Script Charts Service]
    F -->|Inline PNGs + CSV + PDF| G[MailApp / Gmail Report]
    G -->|Delivered to report_email| H[iPhone Gmail & Laptop Inbox]
```

---

## Offline Sync Data-Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    participant U as User (iPhone PWA)
    participant SW as Service Worker (Workbox)
    participant IDB as IndexedDB (coffer-finance-db)
    participant Sync as Sync Engine (src/lib/sync.ts)
    participant GAS as Apps Script (Code.gs)
    participant GS as Google Sheets

    U->>SW: Launch app (even in Airplane Mode)
    SW-->>U: Serve precached React + Chart.js bundle
    U->>IDB: Add / Edit / Delete transaction
    IDB-->>IDB: Persist record with syncStatus = "pending" or "deleted"
    IDB-->>U: Immediately re-render charts & budgets

    Note over U,Sync: Device regains network or user taps "Sync Now"
    Sync->>IDB: Query mutations where syncStatus != "synced"
    Sync->>GAS: POST { action: "sync", mutations, budgets, settings }
    GAS->>GS: Upsert / Delete rows by UUID in Transactions & Budgets
    GS-->>GAS: Return authoritative rows & serverTime
    GAS-->>Sync: JSON { ok: true, acknowledgedIds, deletedIds, transactions }
    Sync->>IDB: Purge deletedIds, mark acknowledgedIds = "synced", merge remote rows
    IDB-->>U: UI reflects synced state
```

---

## Features & Charts

- **5 Interactive Visualizations (Chart.js + Budget Bars)**:
  1. **Spending by Category** (Pie chart + percentage breakdown)
  2. **Daily Spending** (Bar chart across days of the selected month)
  3. **Income vs. Expense** (Cumulative monthly cashflow Line chart)
  4. **Budget Progress Bars** (Category limits with `OK`, `Near limit`, and `Over limit` statuses)
  5. **6-Month Cashflow Trend** (Income, Expense, and Net Savings grouped bar chart)
- **Automated Monthly Gmail Report (`apps-script/Code.gs`)**:
  - Scheduled via `setupTrigger()` for the **1st of every month at 8:00 AM (`Asia/Colombo`)** to report on the previous month.
  - Reads the destination email dynamically from the **Settings** sheet (`key: report_email`).
  - Subject: `💰 Money report – <Month YYYY>`.
  - Includes summary cards (Income, Expense, Savings, Savings %), month-over-month `↑/↓ %` comparisons, category table + native `Charts.newPieChart()` PNG (`cid:categoryPie`), daily spending `Charts.newColumnChart()` PNG (`cid:dailyBar`), budget status per category, top 5 biggest expenses, and payment method breakdown.
  - Attaches a **CSV** of the month's transactions and a **PDF** version of the report.
  - Falls back to a concise `"No entries recorded"` email if a month has zero entries.
  - Includes a **"Send test report now"** button in the app's **Settings** screen to trigger the current month's report immediately.

---

## Google Apps Script Setup & Gmail Authorization

1. Create a new **Google Sheet** in Google Drive.
2. Open **Extensions → Apps Script**.
3. Replace the default editor code with the contents of [`apps-script/Code.gs`](./apps-script/Code.gs) and save.
4. In the Apps Script toolbar, select **`setupSheets`** and click **Run** to create the `Transactions`, `Budgets`, and `Settings` tabs.
5. Open the **`Settings`** sheet and set the `report_email` row value to your destination email address.
6. In the Apps Script toolbar, select **`setupTrigger`** and click **Run** once.
   - **Authorizing Gmail permissions on first run**:
     1. A dialog titled *"Authorization required"* appears — click **Review permissions**.
     2. Choose your Google account.
     3. If you see *"Google hasn't verified this app"*, click **Advanced → Go to \<Project Name\> (unsafe)**.
     4. Click **Allow** to grant access to Google Sheets, `MailApp` (sending your monthly Gmail reports), and time-driven triggers.
7. Click **Deploy → New deployment → Select type: Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
   - Click **Deploy**, copy the Web App URL (`https://script.google.com/macros/s/.../exec`), and paste it into **Settings → Apps Script Web App URL** inside the Coffer PWA.

---

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. On iPhone Safari, tap **Share → Add to Home Screen** to install Coffer as a standalone offline PWA.
