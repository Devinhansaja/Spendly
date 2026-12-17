import {
  AppSettings,
  Budget,
  PaymentMethod,
  Transaction,
} from '../types/finance';

const DB_NAME = 'coffer-finance-db';
const DB_VERSION = 1;

const STORE_TRANSACTIONS = 'transactions';
const STORE_BUDGETS = 'budgets';
const STORE_SETTINGS = 'settings';

const DEFAULT_SETTINGS: AppSettings = {
  appsScriptUrl: '',
  reportEmail: '',
  currency: 'USD',
  defaultPaymentMethod: 'Card',
  lastSyncAt: null,
  theme: 'light',
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORE_TRANSACTIONS, { keyPath: 'id' });
        txStore.createIndex('date', 'date', { unique: false });
        txStore.createIndex('type', 'type', { unique: false });
        txStore.createIndex('category', 'category', { unique: false });
        txStore.createIndex('syncStatus', 'syncStatus', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BUDGETS)) {
        db.createObjectStore(STORE_BUDGETS, { keyPath: 'category' });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txPromise<T>(
  db: IDBDatabase,
  storeNames: string | string[],
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => IDBRequest<T>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const req = run(tx);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildSeedData(): { transactions: Transaction[]; budgets: Budget[] } {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth(); // 0-indexed
  const curDay = Math.min(now.getDate(), 28);
  const timestamp = now.toISOString();

  const makeDate = (monthOffset: number, day: number) => {
    const d = new Date(curYear, curMonth + monthOffset, 1);
    const maxDays = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(day, maxDays);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(clampedDay)}`;
  };

  const transactions: Transaction[] = [];
  const pushTx = (
    id: string,
    date: string,
    type: 'income' | 'expense',
    amount: number,
    category: string,
    paymentMethod: PaymentMethod,
    note: string
  ) => {
    transactions.push({
      id,
      date,
      type,
      amount,
      category,
      paymentMethod,
      note,
      createdAt: timestamp,
      updatedAt: timestamp,
      syncStatus: 'pending',
    });
  };

  // Generate 6 months of realistic financial activity (offsets -5 to 0)
  const monthlyTemplates = [
    { offset: -5, salary: 4200, freelance: 450, groceries: 410, dining: 185, transport: 120, utilities: 165, shopping: 210, health: 65, ent: 90 },
    { offset: -4, salary: 4200, freelance: 680, groceries: 445, dining: 230, transport: 135, utilities: 172, shopping: 150, health: 40, ent: 115 },
    { offset: -3, salary: 4350, freelance: 320, groceries: 390, dining: 195, transport: 110, utilities: 160, shopping: 290, health: 120, ent: 75 },
    { offset: -2, salary: 4350, freelance: 890, groceries: 460, dining: 260, transport: 145, utilities: 178, shopping: 180, health: 55, ent: 130 },
    { offset: -1, salary: 4350, freelance: 520, groceries: 430, dining: 215, transport: 128, utilities: 170, shopping: 240, health: 85, ent: 105 },
  ];

  monthlyTemplates.forEach((m, idx) => {
    const p = `seed-${idx}`;
    pushTx(`${p}-sal`, makeDate(m.offset, 1), 'income', m.salary, 'Salary', 'Bank Transfer', 'Monthly payroll deposit');
    pushTx(`${p}-free`, makeDate(m.offset, 14), 'income', m.freelance, 'Freelance', 'Bank Transfer', 'Design & consulting retainer');
    pushTx(`${p}-rent`, makeDate(m.offset, 2), 'expense', 1450, 'Housing', 'Bank Transfer', 'Monthly apartment rent');
    pushTx(`${p}-groc1`, makeDate(m.offset, 5), 'expense', Math.round(m.groceries * 0.55), 'Groceries', 'Apple Pay', 'Weekly supermarket run');
    pushTx(`${p}-groc2`, makeDate(m.offset, 19), 'expense', Math.round(m.groceries * 0.45), 'Groceries', 'Card', 'Fresh produce & pantry');
    pushTx(`${p}-din1`, makeDate(m.offset, 8), 'expense', Math.round(m.dining * 0.5), 'Dining', 'Apple Pay', 'Weekend dinner out');
    pushTx(`${p}-din2`, makeDate(m.offset, 22), 'expense', Math.round(m.dining * 0.5), 'Dining', 'Cash', 'Coffee & lunches');
    pushTx(`${p}-tr`, makeDate(m.offset, 10), 'expense', m.transport, 'Transport', 'Card', 'Transit pass & rideshares');
    pushTx(`${p}-util`, makeDate(m.offset, 12), 'expense', m.utilities, 'Utilities', 'Bank Transfer', 'Electricity, fiber & mobile');
    pushTx(`${p}-shop`, makeDate(m.offset, 16), 'expense', m.shopping, 'Shopping', 'Card', 'Household & apparel');
    pushTx(`${p}-hlth`, makeDate(m.offset, 21), 'expense', m.health, 'Health', 'Card', 'Pharmacy & wellness');
    pushTx(`${p}-ent`, makeDate(m.offset, 25), 'expense', m.ent, 'Entertainment', 'Apple Pay', 'Streaming & cinema');
  });

  // Current month entries up to current day (with detailed daily spread)
  const capDay = (d: number) => Math.max(1, Math.min(d, curDay));
  pushTx('cur-sal', makeDate(0, 1), 'income', 4500, 'Salary', 'Bank Transfer', 'December payroll deposit');
  if (curDay >= 6) {
    pushTx('cur-free', makeDate(0, capDay(6)), 'income', 740, 'Freelance', 'Bank Transfer', 'Client product sprint');
  }
  pushTx('cur-rent', makeDate(0, 2), 'expense', 1450, 'Housing', 'Bank Transfer', 'Monthly apartment rent');
  pushTx('cur-groc1', makeDate(0, capDay(3)), 'expense', 142.5, 'Groceries', 'Apple Pay', 'Trader Joe’s weekly groceries');
  pushTx('cur-din1', makeDate(0, capDay(4)), 'expense', 48.2, 'Dining', 'Cash', 'Bistro lunch & espresso');
  pushTx('cur-util', makeDate(0, capDay(5)), 'expense', 176.4, 'Utilities', 'Bank Transfer', 'Power, water & fiber internet');
  pushTx('cur-tr1', makeDate(0, capDay(7)), 'expense', 64.0, 'Transport', 'Apple Pay', 'Metro pass & airport ride');
  pushTx('cur-groc2', makeDate(0, capDay(9)), 'expense', 168.9, 'Groceries', 'Card', 'Whole Foods market');
  pushTx('cur-hlth', makeDate(0, capDay(10)), 'expense', 95.0, 'Health', 'Card', 'Dental checkup & supplements');
  pushTx('cur-shop1', makeDate(0, capDay(11)), 'expense', 265.0, 'Shopping', 'Card', 'Winter jacket & desk lamp');
  pushTx('cur-din2', makeDate(0, capDay(12)), 'expense', 118.4, 'Dining', 'Apple Pay', 'Dinner with friends');
  pushTx('cur-ent1', makeDate(0, capDay(13)), 'expense', 54.99, 'Entertainment', 'Card', 'Concert tickets & streaming');
  pushTx('cur-groc3', makeDate(0, capDay(15)), 'expense', 132.15, 'Groceries', 'Apple Pay', 'Mid-month pantry restock');
  pushTx('cur-tr2', makeDate(0, capDay(16)), 'expense', 42.8, 'Transport', 'Cash', 'Fuel & parking');
  pushTx('cur-din3', makeDate(0, capDay(17)), 'expense', 78.6, 'Dining', 'Apple Pay', 'Ramen & bakery');

  const budgets: Budget[] = [
    { category: 'Housing', monthlyLimit: 1500, updatedAt: timestamp },
    { category: 'Groceries', monthlyLimit: 500, updatedAt: timestamp },
    { category: 'Dining', monthlyLimit: 240, updatedAt: timestamp },
    { category: 'Transport', monthlyLimit: 150, updatedAt: timestamp },
    { category: 'Utilities', monthlyLimit: 200, updatedAt: timestamp },
    { category: 'Health', monthlyLimit: 120, updatedAt: timestamp },
    { category: 'Shopping', monthlyLimit: 250, updatedAt: timestamp },
    { category: 'Entertainment', monthlyLimit: 120, updatedAt: timestamp },
  ];

  return { transactions, budgets };
}

export async function initializeDatabase(): Promise<void> {
  const db = await openDatabase();
  try {
    const initializedFlag = await txPromise<{ key: string; value: unknown } | undefined>(
      db,
      STORE_SETTINGS,
      'readonly',
      (tx) => tx.objectStore(STORE_SETTINGS).get('seedInitialized')
    );

    if (!initializedFlag) {
      const { transactions, budgets } = buildSeedData();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE_TRANSACTIONS, STORE_BUDGETS, STORE_SETTINGS], 'readwrite');
        const txStore = tx.objectStore(STORE_TRANSACTIONS);
        const budgetStore = tx.objectStore(STORE_BUDGETS);
        const settingsStore = tx.objectStore(STORE_SETTINGS);

        transactions.forEach((item) => txStore.put(item));
        budgets.forEach((b) => budgetStore.put(b));
        settingsStore.put({ key: 'appSettings', value: DEFAULT_SETTINGS });
        settingsStore.put({ key: 'seedInitialized', value: true });

        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } finally {
    db.close();
  }
}

export async function getAllTransactions(includeDeleted = false): Promise<Transaction[]> {
  const db = await openDatabase();
  try {
    const rows = await txPromise<Transaction[]>(
      db,
      STORE_TRANSACTIONS,
      'readonly',
      (tx) => tx.objectStore(STORE_TRANSACTIONS).getAll()
    );
    const filtered = includeDeleted ? rows : rows.filter((r) => r.syncStatus !== 'deleted');
    return filtered.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt.localeCompare(a.createdAt)));
  } finally {
    db.close();
  }
}

export async function upsertTransaction(
  input: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus'> & { id?: string }
): Promise<Transaction> {
  const db = await openDatabase();
  try {
    const now = new Date().toISOString();
    const existing = input.id
      ? await txPromise<Transaction | undefined>(db, STORE_TRANSACTIONS, 'readonly', (tx) =>
          tx.objectStore(STORE_TRANSACTIONS).get(input.id!)
        )
      : undefined;

    const record: Transaction = {
      id: input.id || crypto.randomUUID(),
      date: input.date,
      type: input.type,
      amount: Number(input.amount),
      category: input.category,
      paymentMethod: input.paymentMethod,
      note: input.note.trim(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      syncStatus: 'pending',
    };

    await txPromise(db, STORE_TRANSACTIONS, 'readwrite', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).put(record)
    );
    return record;
  } finally {
    db.close();
  }
}

export async function softDeleteTransaction(id: string): Promise<void> {
  const db = await openDatabase();
  try {
    const existing = await txPromise<Transaction | undefined>(db, STORE_TRANSACTIONS, 'readonly', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).get(id)
    );
    if (!existing) return;
    const updated: Transaction = {
      ...existing,
      syncStatus: 'deleted',
      updatedAt: new Date().toISOString(),
    };
    await txPromise(db, STORE_TRANSACTIONS, 'readwrite', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).put(updated)
    );
  } finally {
    db.close();
  }
}

export async function getAllBudgets(): Promise<Budget[]> {
  const db = await openDatabase();
  try {
    return await txPromise<Budget[]>(db, STORE_BUDGETS, 'readonly', (tx) =>
      tx.objectStore(STORE_BUDGETS).getAll()
    );
  } finally {
    db.close();
  }
}

export async function saveBudget(category: string, monthlyLimit: number): Promise<Budget> {
  const db = await openDatabase();
  try {
    const budget: Budget = {
      category,
      monthlyLimit: Math.max(0, Number(monthlyLimit)),
      updatedAt: new Date().toISOString(),
    };
    await txPromise(db, STORE_BUDGETS, 'readwrite', (tx) =>
      tx.objectStore(STORE_BUDGETS).put(budget)
    );
    return budget;
  } finally {
    db.close();
  }
}

export async function getSettings(): Promise<AppSettings> {
  const db = await openDatabase();
  try {
    const record = await txPromise<{ key: string; value: AppSettings } | undefined>(
      db,
      STORE_SETTINGS,
      'readonly',
      (tx) => tx.objectStore(STORE_SETTINGS).get('appSettings')
    );
    return { ...DEFAULT_SETTINGS, ...(record?.value || {}) };
  } finally {
    db.close();
  }
}

export async function saveSettings(partial: Partial<AppSettings>): Promise<AppSettings> {
  const current = await getSettings();
  const next: AppSettings = { ...current, ...partial };
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_SETTINGS, 'readwrite', (tx) =>
      tx.objectStore(STORE_SETTINGS).put({ key: 'appSettings', value: next })
    );
    return next;
  } finally {
    db.close();
  }
}

export async function reconcileSyncedState(
  acknowledgedIds: string[],
  deletedIds: string[],
  remoteTransactions: Transaction[],
  remoteBudgets?: Budget[]
): Promise<void> {
  const db = await openDatabase();
  try {
    const localRows = await txPromise<Transaction[]>(db, STORE_TRANSACTIONS, 'readonly', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).getAll()
    );

    const localMap = new Map<string, Transaction>(localRows.map((r) => [r.id, r]));

    // Purge confirmed deletes
    deletedIds.forEach((id) => localMap.delete(id));

    // Mark pushed mutations as synced
    acknowledgedIds.forEach((id) => {
      const existing = localMap.get(id);
      if (existing && existing.syncStatus === 'pending') {
        localMap.set(id, { ...existing, syncStatus: 'synced' });
      }
    });

    // Merge remote rows using latest updatedAt (unless local still pending)
    remoteTransactions.forEach((remote) => {
      const local = localMap.get(remote.id);
      if (!local) {
        localMap.set(remote.id, { ...remote, syncStatus: 'synced' });
      } else if (local.syncStatus === 'synced' && remote.updatedAt > local.updatedAt) {
        localMap.set(remote.id, { ...remote, syncStatus: 'synced' });
      }
    });

    await new Promise<void>((resolve, reject) => {
      const stores = remoteBudgets
        ? [STORE_TRANSACTIONS, STORE_BUDGETS]
        : [STORE_TRANSACTIONS];
      const tx = db.transaction(stores, 'readwrite');
      const txStore = tx.objectStore(STORE_TRANSACTIONS);
      txStore.clear();
      localMap.forEach((row) => txStore.put(row));

      if (remoteBudgets && remoteBudgets.length > 0) {
        const bStore = tx.objectStore(STORE_BUDGETS);
        remoteBudgets.forEach((b) => bStore.put(b));
      }

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function resetToSampleData(): Promise<void> {
  const { transactions, budgets } = buildSeedData();
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_TRANSACTIONS, STORE_BUDGETS], 'readwrite');
      const txStore = tx.objectStore(STORE_TRANSACTIONS);
      const bStore = tx.objectStore(STORE_BUDGETS);
      txStore.clear();
      bStore.clear();
      transactions.forEach((t) => txStore.put(t));
      budgets.forEach((b) => bStore.put(b));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearAllTransactions(): Promise<void> {
  const db = await openDatabase();
  try {
    await txPromise(db, STORE_TRANSACTIONS, 'readwrite', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).clear()
    );
  } finally {
    db.close();
  }
}
