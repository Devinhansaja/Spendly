import React, { useEffect, useRef, useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import {
  CATEGORY_EMOJI,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  PAYMENT_METHODS,
  PaymentMethod,
  Transaction,
  TransactionType,
} from '../types/finance';

interface TransactionModalProps {
  isOpen: boolean;
  editingTransaction: Transaction | null;
  defaultPaymentMethod: PaymentMethod;
  currencySymbol: string;
  onClose: () => void;
  onDelete?: (id: string) => Promise<void>;
  onSave: (payload: {
    id?: string;
    date: string;
    type: TransactionType;
    amount: number;
    category: string;
    paymentMethod: PaymentMethod;
    note: string;
  }) => Promise<void>;
}

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const TransactionModal: React.FC<TransactionModalProps> = ({
  isOpen,
  editingTransaction,
  defaultPaymentMethod,
  currencySymbol,
  onClose,
  onDelete,
  onSave,
}) => {
  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Food');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(defaultPaymentMethod);
  const [date, setDate] = useState(todayLocal);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTransaction) {
      setType(editingTransaction.type);
      setAmount(String(editingTransaction.amount));
      setCategory(editingTransaction.category);
      setPaymentMethod(editingTransaction.paymentMethod);
      setDate(editingTransaction.date);
      setNote(editingTransaction.note);
    } else {
      setType('expense');
      setAmount('');
      setCategory('Food');
      setPaymentMethod(defaultPaymentMethod);
      setDate(todayLocal());
      setNote('');
    }
    setError('');
    const t = setTimeout(() => amountRef.current?.focus(), 150);
    return () => clearTimeout(t);
  }, [isOpen, editingTransaction, defaultPaymentMethod]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const categories: readonly string[] = type === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const isExpense = type === 'expense';

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const list: readonly string[] = nextType === 'expense' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
    if (!list.includes(category)) setCategory(list[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount.replace(/,/g, ''));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter an amount greater than zero.');
      amountRef.current?.focus();
      return;
    }
    if (!date) {
      setError('Pick a date.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSave({
        id: editingTransaction?.id,
        date,
        type,
        amount: Math.round(numericAmount * 100) / 100,
        category,
        paymentMethod,
        note,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const chip = (active: boolean) =>
    `min-h-[44px] rounded-2xl text-sm font-medium transition-all active:scale-95 ${
      active
        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 shadow-md'
        : 'bg-neutral-100 text-neutral-700 dark:bg-white/5 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-white/10'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-neutral-950/60 backdrop-blur-sm sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-white dark:bg-neutral-900 border border-neutral-200/70 dark:border-white/10 shadow-2xl animate-sheet-up pb-safe">
        <div className="sm:hidden w-10 h-1.5 bg-neutral-300 dark:bg-neutral-700 rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 pt-3 sm:pt-5">
          <h2 id="tx-modal-title" className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {editingTransaction ? 'Edit entry' : 'New entry'}
          </h2>
          <div className="flex items-center gap-1">
            {editingTransaction && onDelete && (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(editingTransaction.id);
                  onClose();
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                aria-label="Delete entry"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-white/5"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="px-5 pb-5 space-y-5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-neutral-100 dark:bg-white/5">
            {(['expense', 'income'] as TransactionType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleTypeChange(t)}
                className={`min-h-[44px] rounded-xl text-sm font-semibold capitalize transition-all ${
                  type === t
                    ? t === 'expense'
                      ? 'bg-white dark:bg-neutral-800 text-rose-600 dark:text-rose-400 shadow-sm'
                      : 'bg-white dark:bg-neutral-800 text-emerald-600 dark:text-emerald-400 shadow-sm'
                    : 'text-neutral-500 dark:text-neutral-400'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Big amount */}
          <label className="block text-center" htmlFor="tx-amount">
            <span className="sr-only">Amount</span>
            <div className="flex items-baseline justify-center gap-2">
              <span className="text-2xl font-semibold text-neutral-400 dark:text-neutral-500">{currencySymbol}</span>
              <input
                ref={amountRef}
                id="tx-amount"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^0-9.,]/g, ''))}
                className={`min-w-[1.5ch] max-w-[10ch] bg-transparent text-left font-bold tracking-tight tabular-nums outline-none placeholder:text-neutral-300 dark:placeholder:text-neutral-700 ${
                  isExpense ? 'text-neutral-900 dark:text-white' : 'text-emerald-600 dark:text-emerald-400'
                }`}
                style={{ fontSize: '3rem', width: `${Math.max(1, amount.length) + 0.6}ch` }}
              />
            </div>
          </label>

          {/* Category grid */}
          <fieldset>
            <legend className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">Category</legend>
            <div className="grid grid-cols-3 gap-2">
              {categories.map((c) => {
                const active = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    aria-pressed={active}
                    className={`flex flex-col items-center justify-center gap-1 py-3 rounded-2xl border text-xs font-medium transition-all active:scale-95 ${
                      active
                        ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                        : 'border-neutral-200 dark:border-white/10 text-neutral-600 dark:text-neutral-300'
                    }`}
                  >
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {CATEGORY_EMOJI[c] ?? '•'}
                    </span>
                    <span className="truncate max-w-full px-1">{c}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Payment method */}
          <fieldset>
            <legend className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">Paid with</legend>
            <div className="grid grid-cols-2 gap-2">
              {PAYMENT_METHODS.map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMethod(pm)}
                  aria-pressed={paymentMethod === pm}
                  className={chip(paymentMethod === pm)}
                >
                  {pm}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-2">
              <label htmlFor="tx-date" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border-0 bg-neutral-100 dark:bg-white/5 px-3 text-base text-neutral-900 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
            <div className="col-span-3">
              <label htmlFor="tx-note" className="block text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-1.5">
                Note (optional)
              </label>
              <input
                id="tx-note"
                type="text"
                maxLength={120}
                placeholder="e.g. Keells, PickMe"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border-0 bg-neutral-100 dark:bg-white/5 px-3.5 text-base text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>

          {error && (
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[56px] rounded-2xl bg-red-600 hover:bg-red-700 text-base font-semibold text-white shadow-lg shadow-red-600/30 hover:brightness-110 active:scale-[0.98] disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2"
          >
            <Check className="w-5 h-5" />
            {submitting ? 'Saving…' : editingTransaction ? 'Save changes' : 'Save'}
          </button>
        </form>
      </div>
    </div>
  );
};
