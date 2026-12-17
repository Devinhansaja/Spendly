export type TransactionType = 'income' | 'expense';

export type SyncStatus = 'synced' | 'pending' | 'deleted';

export type PaymentMethod = string;

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  type: TransactionType;
  amount: number;
  category: string;
  paymentMethod: PaymentMethod;
  note: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: SyncStatus;
}

export interface Budget {
  category: string;
  monthlyLimit: number;
  updatedAt: string;
}

export interface AppSettings {
  appsScriptUrl: string;
  /** Secret key shared with the Apps Script backend (Script Properties → API_KEY). */
  apiKey: string;
  reportEmail: string;
  /** EmailJS (https://www.emailjs.com) — used to send the monthly report from the app. */
  emailjsServiceId: string;
  emailjsTemplateId: string;
  emailjsPublicKey: string;
  /** Last month (YYYY-MM) whose report was emailed automatically. */
  lastReportMonth: string | null;
  currency: string;
  defaultPaymentMethod: PaymentMethod;
  lastSyncAt: string | null;
  theme: ThemeMode;
}

export type BudgetHealth = 'OK' | 'Near limit' | 'Over limit';

export interface CategorySummary {
  category: string;
  amount: number;
  percentage: number;
  color: string;
}

export interface BudgetStatusItem {
  category: string;
  spent: number;
  limit: number;
  percentage: number;
  status: BudgetHealth;
}

export interface PaymentBreakdownItem {
  method: PaymentMethod;
  amount: number;
  count: number;
  percentage: number;
}

export interface MonthlySummary {
  monthKey: string; // YYYY-MM
  monthLabel: string; // e.g. December 2026
  totalIncome: number;
  totalExpense: number;
  savings: number;
  savingsRate: number;
  entryCount: number;
  prevMonthLabel: string;
  incomeChangePct: number | null;
  expenseChangePct: number | null;
  savingsChangePct: number | null;
  categoryBreakdown: CategorySummary[];
  dailyExpenses: { day: number; label: string; amount: number }[];
  dailyIncomeVsExpense: { day: number; label: string; income: number; expense: number }[];
  budgetStatuses: BudgetStatusItem[];
  top5Expenses: Transaction[];
  paymentBreakdown: PaymentBreakdownItem[];
}

export interface SixMonthTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  savings: number;
}

export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'Bills',
  'Shopping',
  'Health',
  'Entertainment',
  'Education',
  'Family',
  'Other',
] as const;

export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Gift', 'Other Income'] as const;

export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Card', 'Bank Transfer', 'eZ Cash / Online'];

export const CATEGORY_EMOJI: Record<string, string> = {
  Food: '🍛',
  Transport: '🚌',
  Bills: '🧾',
  Shopping: '🛍️',
  Health: '💊',
  Entertainment: '🎬',
  Education: '📚',
  Family: '👨‍👩‍👧',
  Other: '📦',
  Salary: '💼',
  Freelance: '💻',
  Gift: '🎁',
  'Other Income': '💰',
};

export const CATEGORY_COLORS: Record<string, string> = {
  Food: '#F97316',
  Transport: '#3B82F6',
  Bills: '#64748B',
  Shopping: '#A855F7',
  Health: '#EF4444',
  Entertainment: '#EC4899',
  Education: '#14B8A6',
  Family: '#EAB308',
  Other: '#94A3B8',
  Salary: '#10B981',
  Freelance: '#06B6D4',
  Gift: '#F43F5E',
  'Other Income': '#84CC16',
};

export const CURRENCY_OPTIONS = [
  { code: 'LKR', symbol: 'Rs.', label: 'Sri Lankan Rupee (LKR)' },
  { code: 'USD', symbol: '$', label: 'US Dollar (USD)' },
  { code: 'EUR', symbol: '€', label: 'Euro (EUR)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (GBP)' },
] as const;
