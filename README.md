# Spendly 💸

A personal money tracker that installs on your iPhone like a real app (PWA). Add an expense in a few taps, see where your money goes, and get a report by email when each month ends.

- **Offline first:** entries are saved on the device (IndexedDB) and sync when you're back online.
- **Phone and PC in sync:** entries are stored in a Postgres database on Vercel and show up on your other devices within about 10 seconds.
- **Monthly email:** an HTML report sent through EmailJS the first time you open the app after a month ends.
- **Charts:** spending by category, daily spending, income vs. expense, budget progress, and a 6-month trend.
- **Made for Sri Lanka:** LKR by default, plus Cash / Card / Bank Transfer / eZ Cash payment methods.
- **Sync password:** the API rejects any request without your password.
- **CSV export and import** from the History tab.

Live: https://spendly-fawn-seven.vercel.app

---

## Architecture

```mermaid
flowchart LR
    P[iPhone PWA] -->|save instantly| PI[(IndexedDB on phone)]
    L[PC browser] -->|save instantly| LI[(IndexedDB on PC)]
    PI <-->|sync every 10 s| API[Vercel Function<br/>/api/sync]
    LI <-->|sync every 10 s| API
    API --> DB[(Neon Postgres<br/>on Vercel)]
    P -->|month ends| E[EmailJS → Gmail report]
```

## How sync works

```mermaid
sequenceDiagram
    participant U as You (phone or PC)
    participant IDB as IndexedDB
    participant API as /api/sync
    participant DB as Postgres
    U->>IDB: Add / edit / delete (works offline)
    Note over U,IDB: Entry marked "pending"
    U->>API: POST pending changes + password
    API->>API: Check password
    API->>DB: Upsert rows (newest updatedAt wins)
    API-->>U: Every live entry and budget
    U->>IDB: Mark "synced", add new rows, remove rows deleted elsewhere
```

The app syncs when it opens, when it comes back to the screen, when the network returns, after every change, and every 10 seconds while visible.

---

## 1. Run it on your laptop

```bash
npm install
npm run dev
```

Open http://localhost:3000. The local app syncs through the live Vercel API.

## 2. Deploy to Vercel

1. `npx vercel --prod` (first time: it creates the `spendly` project).
2. **Database:** `npx vercel integration add neon` creates a Neon Postgres database and adds `DATABASE_URL` to the project.
3. **Tables:** `npx vercel env pull .env.local`, then `node --env-file=.env.local scripts/setup-db.mjs`.
4. **Password:** `npx vercel env add APP_PASSWORD production --sensitive`, then deploy again.
5. In Spendly, open **Settings → Sync between devices**, enter the password and tap **Connect**. Do the same on every device.

To change the password later: `npx vercel env rm APP_PASSWORD production`, add it again, redeploy, and enter the new one on each device.

The GitHub Pages build (`.github/workflows/deploy.yml`) still works too; it calls the Vercel API for sync.

## 3. Monthly email with EmailJS

The app sends the monthly report through [EmailJS](https://www.emailjs.com) (free plan: 200 emails/month).
EmailJS has no scheduler, so **the first time you open Spendly after a month ends, it emails that month's report**.

1. **Email Services → Add New Service → Gmail.** Connect your account and copy the Service ID.
2. **Email Templates → Create New Template:**
   - To Email: `{{to_email}}` · Subject: `{{subject}}` · From Name: `Spendly`
   - Content → **Edit Content → Code Editor**: paste `{{{report_html}}}` (three braces), then **Apply Changes**
   - Settings tab: tick **Do not save private data**, then **Save** and copy the Template ID
3. **Account → General:** copy the **Public key**.
4. In Spendly, open **Settings → Monthly email report**, fill in the three IDs and your email, then tap **Save & send test report**.

> If you see `Gmail_API: Invalid grant`, open **Email Services** in EmailJS, edit the Gmail service, click **Disconnect → Connect Account**, and allow access again.

## 4. Install on iPhone

1. Open https://spendly-fawn-seven.vercel.app in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open **Spendly** from the home screen, go to **Settings**, and enter your sync password.

---

## Project structure

```
api/sync.ts                Vercel Function: password check + sync with Postgres
scripts/setup-db.mjs       Creates the database tables
src/App.tsx                App shell, home dashboard, navigation, live sync
src/components/            Add entry sheet, history, budgets, charts, settings
src/lib/db.ts              IndexedDB storage
src/lib/sync.ts            Sync client
src/lib/csvImport.ts       CSV import
src/lib/emailReport.ts     Monthly report email (EmailJS)
src/lib/analytics.ts       Monthly summary and chart data
.github/workflows/         GitHub Pages deploy
```
