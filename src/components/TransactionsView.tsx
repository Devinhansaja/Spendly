import React, { useMemo, useRef, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { exportTransactionsCSV, formatCurrency, getMonthKey } from '../lib/analytics';
import { PAYMENT_METHODS, Transaction, TransactionType } from '../types/finance';

interface TransactionsViewProps {
  transactions: Transaction[];
  selectedMonthKey: string;
  currency: string;
  onAddNew: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
  onImport: (file: File) => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  selectedMonthKey,
  currency,
  onAddNew,
  onEdit,
  onDelete,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [scopeAllMonths, setScopeAllMonths] = useState(false);

  const monthScoped = useMemo(() => {
    if (scopeAllMonths) return transactions;
    return transactions.filter((t) => getMonthKey(t.date) === selectedMonthKey);
  }, [transactions, selectedMonthKey, scopeAllMonths]);

  const availableCategories = useMemo(() => {
    return Array.from(new Set(monthScoped.map((t) => t.category))).sort();
  }, [monthScoped]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthScoped.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (paymentFilter !== 'all' && t.paymentMethod !== paymentFilter) return false;
      if (q) {
        const hay = `${t.note} ${t.category} ${t.paymentMethod} ${t.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthScoped, typeFilter, categoryFilter, paymentFilter, search]);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-800">
            {(['all', 'expense', 'income'] as const).map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                  typeFilter === val
                    ? 'bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 shadow-sm'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-200'
                }`}
              >
                {val === 'all' ? 'All Entries' : val === 'expense' ? 'Expenses' : 'Income'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setScopeAllMonths((prev) => !prev)}
              className={`px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
                scopeAllMonths
                  ? 'border-red-700 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                  : 'border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800'
              }`}
            >
              {scopeAllMonths ? 'Showing All Months' : 'Selected Month Only'}
            </button>
            <button
              type="button"
              onClick={() => exportTransactionsCSV(filtered, scopeAllMonths ? 'all' : selectedMonthKey)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 dark:border-neutral-700 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import CSV</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              aria-label="Import CSV file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImport(file);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search note, category, or date..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value="all">All Categories</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="Filter by payment method"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-white/5 text-sm text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-600"
            >
              <option value="all">All Payment Methods</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] p-10 text-center">
          <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
            No matching transactions found
          </p>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
            Adjust your filters or record a new entry offline or online.
          </p>
          <button
            type="button"
            onClick={onAddNew}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 transition-colors min-h-[44px]"
          >
            <Plus className="w-4 h-4" />
            <span>Log First Entry</span>
          </button>
        </div>
      ) : (
        <div className="rounded-3xl border border-neutral-200/70 dark:border-white/5 bg-white dark:bg-white/[0.04] overflow-hidden">
          {/* Desktop Data Grid */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Note</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-4">Sync</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800 text-sm">
                {filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-neutral-50/80 dark:hover:bg-neutral-800/50 transition-colors">
                    <td className="py-2.5 px-4 tabular-nums text-xs text-neutral-600 dark:text-neutral-300 whitespace-nowrap">
                      {tx.date}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-neutral-100 whitespace-nowrap">
                      {tx.category}
                    </td>
                    <td className="py-2.5 px-4 text-neutral-600 dark:text-neutral-300 max-w-xs truncate">
                      {tx.note || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                      {tx.paymentMethod}
                    </td>
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          tx.syncStatus === 'synced'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {tx.syncStatus === 'synced' ? 'Synced' : 'Queued'}
                      </span>
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right tabular-nums font-medium whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-neutral-900 dark:text-neutral-100'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatCurrency(tx.amount, currency)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          className="p-2 rounded-xl text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          aria-label={`Edit ${tx.category} entry`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(tx.id)}
                          className="p-2 rounded-xl text-neutral-500 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                          aria-label={`Delete ${tx.category} entry`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Touch List */}
          <ul className="md:hidden divide-y divide-neutral-100 dark:divide-neutral-800">
            {filtered.map((tx) => (
              <li key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 min-h-[60px]">
                <button
                  type="button"
                  onClick={() => onEdit(tx)}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100 truncate">
                    {tx.note || tx.category}
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate mt-0.5">
                    {tx.category} · {tx.paymentMethod} · {tx.date}
                    {tx.syncStatus !== 'synced' ? ' · Queued' : ''}
                  </p>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`tabular-nums tabular-nums text-sm font-semibold ${
                      tx.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-neutral-900 dark:text-neutral-100'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatCurrency(tx.amount, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDelete(tx.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-neutral-400 hover:text-red-600"
                    aria-label={`Delete ${tx.category}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
