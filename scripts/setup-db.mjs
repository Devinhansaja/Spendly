// Creates Spendly's tables in the Neon (Vercel Postgres) database. Safe to run more than once.
// Usage: node --env-file=.env.local scripts/setup-db.mjs
import { neon } from '@neondatabase/serverless';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is missing. Run `vercel env pull .env.local` first.');
  process.exit(1);
}

const sql = neon(url);

await sql`
  CREATE TABLE IF NOT EXISTS transactions (
    id             text PRIMARY KEY,
    date           text NOT NULL,
    type           text NOT NULL CHECK (type IN ('income', 'expense')),
    amount         numeric(14, 2) NOT NULL,
    category       text NOT NULL,
    payment_method text NOT NULL DEFAULT 'Cash',
    note           text NOT NULL DEFAULT '',
    created_at     text NOT NULL,
    updated_at     text NOT NULL,
    deleted        boolean NOT NULL DEFAULT false
  )`;

await sql`
  CREATE TABLE IF NOT EXISTS budgets (
    category      text PRIMARY KEY,
    monthly_limit numeric(14, 2) NOT NULL,
    updated_at    text NOT NULL
  )`;

const [{ count }] = await sql`SELECT count(*)::int AS count FROM transactions`;
console.log(`Tables ready. Transactions stored: ${count}`);
