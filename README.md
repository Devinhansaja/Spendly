# Spendly 💸

A personal money tracker that installs on your iPhone like a real app (PWA). Add an expense in a few taps, see where your money goes, and get a report in Gmail on the 1st of every month.

- **Offline first:** entries are saved on the phone (IndexedDB) and sync when you're back online.
- **Google Sheets backup:** every entry is stored in your own Google Sheet through Google Apps Script.
- **Monthly email:** an HTML report with charts, plus CSV and PDF attachments, sent on the 1st at 8:00 AM (Asia/Colombo).
- **Charts:** spending by category, daily spending, income vs. expense, budget progress, and a 6-month trend.
- **Made for Sri Lanka:** LKR by default, plus Cash / Card / Bank Transfer / eZ Cash payment methods.
- **Secret key:** the Apps Script endpoint rejects any request that doesn't carry your key.

---

## Architecture

```mermaid
flowchart LR
    A[iPhone PWA] -->|save instantly| B[(IndexedDB on phone)]
    B -->|sync when online| C[Apps Script web app]
    L[Laptop browser] -->|same app| C
    C --> D[(Google Sheet)]
    C -->|1st of month, 8 AM| E[Gmail report<br/>charts + CSV + PDF]
```

## Offline sync

```mermaid
sequenceDiagram
    participant U as You (iPhone)
    participant IDB as IndexedDB
    participant GAS as Apps Script
    participant GS as Google Sheet
    U->>IDB: Add / edit / delete (works offline)
    Note over U,IDB: Entry marked "pending"
    U->>GAS: Online → POST {key, pending changes}
    GAS->>GAS: Check secret key
    GAS->>GS: Upsert / delete rows by id
    GAS-->>U: Latest rows from the sheet
    U->>IDB: Mark as "synced", merge new rows
```

---

## 1. Run it on your laptop

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## 2. Put it online (GitHub Pages, free)

1. Push to the `main` branch of this repo.
2. On GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The **Deploy to GitHub Pages** workflow builds and publishes the app to
   `https://<your-username>.github.io/Spendly/`.

## 3. Set up Google Sheets and the monthly email

1. Create a new **Google Sheet** (e.g. "Spendly data").
2. Open **Extensions → Apps Script**, delete the sample code, paste in [`apps-script/Code.gs`](./apps-script/Code.gs), and save.
3. In the function dropdown, choose **`setupApiKey`** and click **Run**.
   - The first time, Google asks for permission: **Review permissions → choose your account → Advanced → Go to project (unsafe) → Allow**. It's your own script, so this is safe.
   - Open **Execution log** and copy the secret key it prints.
4. Choose **`setupTrigger`** and click **Run**. This creates the sheets and schedules the email for the 1st of every month.
5. Click **Deploy → New deployment → ⚙️ → Web app**:
   - **Execute as:** Me
   - **Who has access:** Anyone *(the secret key keeps strangers out)*
   - Click **Deploy** and copy the URL that ends in `/exec`.
6. In Spendly, open **Settings** and paste in:
   - the **Apps Script URL**
   - the **Secret key**
   - your **report email**

   Then tap **Test connection**, followed by **Send test report now**.

> Changed `Code.gs` later? Use **Deploy → Manage deployments → ✏️ → Version: New version** so the URL stays the same.

## 3b. Monthly email with EmailJS

The app sends the monthly report itself through [EmailJS](https://www.emailjs.com) (free plan: 200 emails/month).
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

1. Open the GitHub Pages link in **Safari**.
2. Tap **Share → Add to Home Screen → Add**.
3. Open **Spendly** from the home screen. It runs full-screen and works offline.

---

## Project structure

```
apps-script/Code.gs        Google Apps Script backend + monthly Gmail report
src/App.tsx                App shell, home dashboard, navigation
src/components/            Add entry sheet, history, budgets, charts, settings
src/lib/db.ts              IndexedDB storage
src/lib/sync.ts            Sync with Apps Script
src/lib/analytics.ts       Monthly summary and chart data
.github/workflows/         GitHub Pages deploy
```
