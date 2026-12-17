export type TransactionType = 'income' | 'expense';

export type SyncStatus = 'synced' | 'pending' | 'deleted';

export type PaymentMethod = 'Card' | 'Cash' | 'Apple Pay' | 'Bank Transfer';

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
  reportEmail: string;
  currency: string;
  defaultPaymentMethod: PaymentMethod;
  lastSyncAt: string | null;
  theme: 'light' | 'dark';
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
  'Housing',
  'Groceries',
  'Dining',
  'Transport',
  'Utilities',
  'Health',
  'Shopping',
  'Entertainment',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Investments',
  'Other Income',
] as const;

export const PAYMENT_METHODS: PaymentMethod[] = [
  'Card',
  'Apple Pay',
  'Cash',
  'Bank Transfer',
];

export const CATEGORY_COLORS: Record<string, string> = {
  Housing: '#0F766E',
  Groceries: '#16A34A',
  Dining: '#D97706',
  Transport: '#2563EB',
  Utilities: '#64748B',
  Health: '#DC2626',
  Shopping: '#7C3AED',
  Entertainment: '#DB2777',
  Salary: '#059669',
  Freelance: '#0284C7',
  Investments: '#0D9488',
  'Other Income': '#475569',
};

export const CURRENCY_OPTIONS = [
  { code: 'LKR', symbol: 'Rs.', label: 'Sri Lankan Rupee (LKR)' },
  { code: 'USD', symbol: '$', label: 'US Dollar (USD)' },
  { code: 'EUR', symbol: '€', label: 'Euro (EUR)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (GBP)' },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar (SGD)' },
] as const;
