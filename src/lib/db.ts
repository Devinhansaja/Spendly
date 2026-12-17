import {
  AppSettings,
  Budget,
  PaymentMethod,
  Transaction,
} from '../types/finance';

const DB_NAME = 'spendly-db';
const DB_VERSION = 1;

const STORE_TRANSACTIONS = 'transactions';
const STORE_BUDGETS = 'budgets';
const STORE_SETTINGS = 'settings';

const DEFAULT_SETTINGS: AppSettings = {
  syncPassword: '',
  reportEmail: '',
  emailjsServiceId: '',
  emailjsTemplateId: '',
  emailjsPublicKey: '',
  lastReportMonth: null,
  currency: 'LKR',
  defaultPaymentMethod: 'Cash',
  lastSyncAt: null,
  theme: 'system',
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

  // Demo data in LKR (only loaded when the user taps "Load demo data")
  const monthlyTemplates = [
    { offset: -5, salary: 185000, freelance: 25000, food: 42000, transport: 14000, bills: 18500, shopping: 16000, health: 4500, ent: 6000 },
    { offset: -4, salary: 185000, freelance: 40000, food: 45500, transport: 15500, bills: 19200, shopping: 9500, health: 2500, ent: 8500 },
    { offset: -3, salary: 195000, freelance: 18000, food: 39000, transport: 13200, bills: 17800, shopping: 24000, health: 9000, ent: 5000 },
    { offset: -2, salary: 195000, freelance: 52000, food: 47000, transport: 16800, bills: 20500, shopping: 12500, health: 3500, ent: 9500 },
    { offset: -1, salary: 195000, freelance: 30000, food: 44000, transport: 15000, bills: 19800, shopping: 18000, health: 6000, ent: 7500 },
  ];

  monthlyTemplates.forEach((m, idx) => {
    const p = `demo-${idx}`;
    pushTx(`${p}-sal`, makeDate(m.offset, 1), 'income', m.salary, 'Salary', 'Bank Transfer', 'Monthly salary');
    pushTx(`${p}-free`, makeDate(m.offset, 14), 'income', m.freelance, 'Freelance', 'Bank Transfer', 'Client project');
    pushTx(`${p}-fam`, makeDate(m.offset, 2), 'expense', 25000, 'Family', 'Cash', 'Home contribution');
    pushTx(`${p}-food1`, makeDate(m.offset, 5), 'expense', Math.round(m.food * 0.55), 'Food', 'Card', 'Keells groceries');
    pushTx(`${p}-food2`, makeDate(m.offset, 19), 'expense', Math.round(m.food * 0.45), 'Food', 'Cash', 'Lunch & kade');
    pushTx(`${p}-tr`, makeDate(m.offset, 10), 'expense', m.transport, 'Transport', 'eZ Cash / Online', 'PickMe & bus');
    pushTx(`${p}-bill`, makeDate(m.offset, 12), 'expense', m.bills, 'Bills', 'Bank Transfer', 'CEB, water, Dialog');
    pushTx(`${p}-shop`, makeDate(m.offset, 16), 'expense', m.shopping, 'Shopping', 'Card', 'Clothes & household');
    pushTx(`${p}-hlth`, makeDate(m.offset, 21), 'expense', m.health, 'Health', 'Cash', 'Pharmacy');
    pushTx(`${p}-ent`, makeDate(m.offset, 25), 'expense', m.ent, 'Entertainment', 'Card', 'Movie & Netflix');
  });

  const capDay = (d: number) => Math.max(1, Math.min(d, curDay));
  pushTx('demo-cur-sal', makeDate(0, 1), 'income', 195000, 'Salary', 'Bank Transfer', 'Monthly salary');
  pushTx('demo-cur-fam', makeDate(0, 2), 'expense', 25000, 'Family', 'Cash', 'Home contribution');
  pushTx('demo-cur-food1', makeDate(0, capDay(3)), 'expense', 12450, 'Food', 'Card', 'Keells groceries');
  pushTx('demo-cur-tr1', makeDate(0, capDay(4)), 'expense', 2350, 'Transport', 'eZ Cash / Online', 'PickMe ride');
  pushTx('demo-cur-bill', makeDate(0, capDay(5)), 'expense', 18900, 'Bills', 'Bank Transfer', 'CEB & Dialog fibre');
  pushTx('demo-cur-food2', makeDate(0, capDay(7)), 'expense', 1850, 'Food', 'Cash', 'Rice & curry lunch');
  pushTx('demo-cur-edu', makeDate(0, capDay(9)), 'expense', 8500, 'Education', 'Card', 'Online course');
  pushTx('demo-cur-shop', makeDate(0, capDay(11)), 'expense', 6990, 'Shopping', 'Card', 'Daraz order');
  pushTx('demo-cur-ent', makeDate(0, capDay(13)), 'expense', 2400, 'Entertainment', 'Card', 'Cinema');
  pushTx('demo-cur-food3', makeDate(0, capDay(15)), 'expense', 9800, 'Food', 'Card', 'Cargills groceries');

  const budgets: Budget[] = [
    { category: 'Food', monthlyLimit: 45000, updatedAt: timestamp },
    { category: 'Transport', monthlyLimit: 15000, updatedAt: timestamp },
    { category: 'Bills', monthlyLimit: 20000, updatedAt: timestamp },
    { category: 'Shopping', monthlyLimit: 15000, updatedAt: timestamp },
    { category: 'Health', monthlyLimit: 6000, updatedAt: timestamp },
    { category: 'Entertainment', monthlyLimit: 8000, updatedAt: timestamp },
    { category: 'Family', monthlyLimit: 25000, updatedAt: timestamp },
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
      // Fresh install: start with an empty ledger and default LKR settings.
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_SETTINGS, 'readwrite');
        const settingsStore = tx.objectStore(STORE_SETTINGS);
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
  remoteBudgets?: Budget[],
  options: { pruneMissing?: boolean } = {}
): Promise<void> {
  const db = await openDatabase();
  try {
    const localRows = await txPromise<Transaction[]>(db, STORE_TRANSACTIONS, 'readonly', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).getAll()
    );

    const localMap = new Map<string, Transaction>(localRows.map((r) => [r.id, r]));

    // Purge confirmed deletes
    deletedIds.forEach((id) => localMap.delete(id));

    const remoteMap = new Map<string, Transaction>(remoteTransactions.map((r) => [r.id, r]));

    // Mark pushed entries as synced, unless they were edited again while the sync was running
    acknowledgedIds.forEach((id) => {
      const existing = localMap.get(id);
      const remote = remoteMap.get(id);
      if (existing && existing.syncStatus === 'pending' && (!remote || remote.updatedAt >= existing.updatedAt)) {
        localMap.set(id, { ...existing, syncStatus: 'synced' });
      }
    });

    // The server sent every live entry: synced entries it no longer has were deleted on another device
    if (options.pruneMissing) {
      Array.from(localMap.values()).forEach((row) => {
        if (row.syncStatus === 'synced' && !remoteMap.has(row.id)) localMap.delete(row.id);
      });
    }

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

export async function loadDemoData(): Promise<void> {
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

/**
 * Adds imported entries. Entries whose id is already on this device are skipped,
 * so importing the same file twice does not create duplicates.
 */
export async function importTransactions(
  incoming: Transaction[]
): Promise<{ added: number; skipped: number }> {
  const db = await openDatabase();
  try {
    const existing = await txPromise<IDBValidKey[]>(db, STORE_TRANSACTIONS, 'readonly', (tx) =>
      tx.objectStore(STORE_TRANSACTIONS).getAllKeys()
    );
    const known = new Set(existing.map(String));
    const fresh = incoming.filter((t) => {
      if (known.has(t.id)) return false;
      known.add(t.id);
      return true;
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TRANSACTIONS, 'readwrite');
      const store = tx.objectStore(STORE_TRANSACTIONS);
      fresh.forEach((t) => store.put(t));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    return { added: fresh.length, skipped: incoming.length - fresh.length };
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
