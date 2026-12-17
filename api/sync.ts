/**
 * Spendly sync API (Vercel Function + Neon Postgres).
 *
 * POST /api/sync   body: { transactions: Transaction[], budgets: Budget[] }
 *   Saves the changed entries (newest updatedAt wins), then returns every live entry and budget.
 * GET  /api/sync   checks the password only.
 *
 * Every request needs the header `x-spendly-password`, matching the APP_PASSWORD
 * environment variable on Vercel.
 */
import { neon } from '@neondatabase/serverless';
import { createHash, timingSafeEqual } from 'node:crypto';

const ALLOWED_ORIGINS = [
  'https://spendly-fawn-seven.vercel.app',
  'https://devinhansaja.github.io',
  'http://localhost:3000',
];

const MAX_ROWS = 5000;

interface TxIn {
  id: string;
  date: string;
  type: string;
  amount: number;
  category: string;
  paymentMethod: string;
  note: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: string;
}

interface BudgetIn {
  category: string;
  monthlyLimit: number;
  updatedAt: string;
}

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') || '';
  const headers: Record<string, string> = { Vary: 'Origin' };
  if (ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'content-type, x-spendly-password';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Max-Age'] = '86400';
  }
  return headers;
}

function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...corsHeaders(req) },
  });
}

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** Returns an error Response when the password is missing or wrong, otherwise null. */
async function checkPassword(req: Request): Promise<Response | null> {
  const expected = process.env.APP_PASSWORD;
  if (!expected) {
    return json(req, 503, { ok: false, error: 'Sync password is not set on the server yet.' });
  }
  const given = req.headers.get('x-spendly-password') || '';
  if (!timingSafeEqual(digest(given), digest(expected))) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return json(req, 401, { ok: false, error: 'Wrong sync password.' });
  }
  return null;
}

const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

function validTx(t: TxIn): boolean {
  return (
    isText(t.id, 100) &&
    t.id.length > 0 &&
    isText(t.date, 10) &&
    /^\d{4}-\d{2}-\d{2}$/.test(t.date) &&
    (t.type === 'income' || t.type === 'expense') &&
    typeof t.amount === 'number' &&
    Number.isFinite(t.amount) &&
    Math.abs(t.amount) < 1e12 &&
    isText(t.category, 60) &&
    isText(t.paymentMethod, 60) &&
    isText(t.note, 500) &&
    isText(t.createdAt, 40) &&
    isText(t.updatedAt, 40)
  );
}

function validBudget(b: BudgetIn): boolean {
  return (
    isText(b.category, 60) &&
    typeof b.monthlyLimit === 'number' &&
    Number.isFinite(b.monthlyLimit) &&
    b.monthlyLimit >= 0 &&
    b.monthlyLimit < 1e12 &&
    isText(b.updatedAt, 40)
  );
}

export function OPTIONS(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) });
}

export async function GET(req: Request): Promise<Response> {
  const denied = await checkPassword(req);
  if (denied) return denied;
  return json(req, 200, { ok: true, serverTime: new Date().toISOString() });
}

export async function POST(req: Request): Promise<Response> {
  const denied = await checkPassword(req);
  if (denied) return denied;

  let body: { transactions?: TxIn[]; budgets?: BudgetIn[] };
  try {
    body = await req.json();
  } catch {
    return json(req, 400, { ok: false, error: 'Invalid JSON.' });
  }

  const incoming = Array.isArray(body.transactions) ? body.transactions : [];
  const budgets = Array.isArray(body.budgets) ? body.budgets : [];
  if (incoming.length > MAX_ROWS || budgets.length > 200) {
    return json(req, 413, { ok: false, error: 'Too many rows in one sync.' });
  }
  const badTx = incoming.find((t) => !validTx(t));
  if (badTx) {
    return json(req, 400, { ok: false, error: `Invalid entry: ${String(badTx?.id).slice(0, 40)}` });
  }
  if (budgets.some((b) => !validBudget(b))) {
    return json(req, 400, { ok: false, error: 'Invalid budget.' });
  }

  const sql = neon(process.env.DATABASE_URL as string);

  const writes = [
    ...incoming.map(
      (t) => sql`
        INSERT INTO transactions
          (id, date, type, amount, category, payment_method, note, created_at, updated_at, deleted)
        VALUES
          (${t.id}, ${t.date}, ${t.type}, ${t.amount}, ${t.category}, ${t.paymentMethod}, ${t.note},
           ${t.createdAt}, ${t.updatedAt}, ${t.syncStatus === 'deleted'})
        ON CONFLICT (id) DO UPDATE SET
          date = EXCLUDED.date, type = EXCLUDED.type, amount = EXCLUDED.amount,
          category = EXCLUDED.category, payment_method = EXCLUDED.payment_method,
          note = EXCLUDED.note, updated_at = EXCLUDED.updated_at, deleted = EXCLUDED.deleted
        WHERE transactions.updated_at <= EXCLUDED.updated_at`
    ),
    ...budgets.map(
      (b) => sql`
        INSERT INTO budgets (category, monthly_limit, updated_at)
        VALUES (${b.category}, ${b.monthlyLimit}, ${b.updatedAt})
        ON CONFLICT (category) DO UPDATE SET
          monthly_limit = EXCLUDED.monthly_limit, updated_at = EXCLUDED.updated_at
        WHERE budgets.updated_at <= EXCLUDED.updated_at`
    ),
  ];
  if (writes.length) {
    await sql.transaction(writes);
  }

  const [txRows, budgetRows] = await sql.transaction([
    sql`SELECT id, date, type, amount, category, payment_method, note, created_at, updated_at
        FROM transactions WHERE NOT deleted`,
    sql`SELECT category, monthly_limit, updated_at FROM budgets`,
  ]);

  return json(req, 200, {
    ok: true,
    acknowledgedIds: incoming.filter((t) => t.syncStatus !== 'deleted').map((t) => t.id),
    deletedIds: incoming.filter((t) => t.syncStatus === 'deleted').map((t) => t.id),
    transactions: (txRows as Record<string, string>[]).map((r) => ({
      id: r.id,
      date: r.date,
      type: r.type,
      amount: Number(r.amount),
      category: r.category,
      paymentMethod: r.payment_method,
      note: r.note,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      syncStatus: 'synced',
    })),
    budgets: (budgetRows as Record<string, string>[]).map((r) => ({
      category: r.category,
      monthlyLimit: Number(r.monthly_limit),
      updatedAt: r.updated_at,
    })),
    serverTime: new Date().toISOString(),
  });
}
