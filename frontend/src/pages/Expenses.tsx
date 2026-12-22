import { useState, useEffect, useMemo, FormEvent } from 'react';
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Search,
  Trash2,
  Edit2,
  Calendar,
  Tag,
  AlertCircle,
  Receipt,
  X,
  Check,
  ChevronDown,
  ArrowUpDown
} from 'lucide-react';
import Modal from '../components/Modal';
import { getExpenses, createExpense, updateExpense, deleteExpense } from '../api/expenses';
import { Expense } from '../types';
import { formatINR, formatDate, currentMonth } from '../utils/format';
import { format, parse, addMonths, subMonths } from 'date-fns';
import clsx from 'clsx';

const CATEGORIES = [
  'Food & Dining', 'Transportation', 'Shopping', 'Entertainment',
  'Healthcare', 'Utilities', 'Rent', 'Education', 'Travel',
  'Personal Care', 'Investments', 'Other'
];

const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-200/50',
  'Transportation': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border-blue-200/50',
  'Shopping': 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400 border-pink-200/50',
  'Entertainment': 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border-purple-200/50',
  'Healthcare': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-200/50',
  'Utilities': 'bg-gray-100 text-gray-700 dark:bg-gray-700/30 dark:text-gray-400 border-gray-200/50',
  'Rent': 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 border-teal-200/50',
  'Education': 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 border-indigo-200/50',
  'Travel': 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 border-cyan-200/50',
  'Personal Care': 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-400 border-fuchsia-200/50',
  'Investments': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-200/50',
  'Other': 'bg-slate-100 text-slate-700 dark:bg-slate-700/30 dark:text-slate-400 border-slate-200/50',
};

const ORDER_TAG_PREFIX = 'order:';

function parseOrderTag(tags?: string[]): { key: string; name: string } | null {
  if (!tags) return null;
  const raw = tags.find((t) => t.startsWith(ORDER_TAG_PREFIX));
  if (!raw) return null;
  const body = raw.slice(ORDER_TAG_PREFIX.length);
  const hashIdx = body.lastIndexOf('#');
  const name = hashIdx > 0 ? body.slice(0, hashIdx) : body;
  return { key: raw, name: name || 'Order' };
}

function visibleTags(tags?: string[]): string[] {
  if (!tags) return [];
  return tags.filter((t) => !t.startsWith(ORDER_TAG_PREFIX) && t !== 'split-order');
}

export default function Expenses() {
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth());
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [isSplitMode, setIsSplitMode] = useState(false);
  const [splitOrderName, setSplitOrderName] = useState<string>('');
  const [splitOrderTotal, setSplitOrderTotal] = useState<string>('');
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const [splitItems, setSplitItems] = useState<
    Array<{ amount: string; category: string; reason: string }>
  >([
    { amount: '', category: CATEGORIES[0], reason: '' },
    { amount: '', category: 'Utilities', reason: '' },
  ]);

  // Form Fields
  const [formAmount, setFormAmount] = useState<string>('');
  const [formCategory, setFormCategory] = useState<string>(CATEGORIES[0]);
  const [formReason, setFormReason] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(() => format(new Date(), 'yyyy-MM-dd'));
  const [formTags, setFormTags] = useState<string>('');

  const fetchExpensesList = async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const res = await getExpenses({ month: selectedMonth });
      const list = Array.isArray(res.data) ? res.data : (res.data?.expenses || []);
      setExpenses(list);
    } catch (err: any) {
      setErrorMessage(err.response?.data?.detail || 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpensesList();
  }, [selectedMonth]);

  // Month navigation
  const currentDateObj = useMemo(() => {
    try {
      return parse(selectedMonth, 'yyyy-MM', new Date());
    } catch {
      return new Date();
    }
  }, [selectedMonth]);

  const handlePrevMonth = () => {
    const prev = subMonths(currentDateObj, 1);
    setSelectedMonth(format(prev, 'yyyy-MM'));
  };

  const handleNextMonth = () => {
    const next = addMonths(currentDateObj, 1);
    setSelectedMonth(format(next, 'yyyy-MM'));
  };

  // Open modal for new expense
  const handleOpenAdd = () => {
    setEditingExpense(null);
    setIsSplitMode(false);
    setSplitOrderName('');
    setSplitOrderTotal('');
    setSplitItems([
      { amount: '', category: CATEGORIES[0], reason: '' },
      { amount: '', category: 'Utilities', reason: '' },
    ]);
    setFormAmount('');
    setFormCategory(CATEGORIES[0]);
    setFormReason('');
    setFormDate(format(new Date(), 'yyyy-MM-dd'));
    setFormTags('');
    setIsModalOpen(true);
  };

  // Open modal for editing
  const handleOpenEdit = (expense: Expense) => {
    setEditingExpense(expense);
    setIsSplitMode(false);
    setFormAmount(expense.amount.toString());
    setFormCategory(expense.category);
    setFormReason(expense.reason);
    setFormDate(expense.date.substring(0, 10));
    setFormTags((expense.tags || []).join(', '));
    setIsModalOpen(true);
  };

  const splitSum = useMemo(
    () =>
      splitItems.reduce((acc, item) => {
        const val = parseFloat(item.amount);
        return acc + (isNaN(val) || val <= 0 ? 0 : val);
      }, 0),
    [splitItems]
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const tagsArray = formTags
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);

    if (!editingExpense && isSplitMode) {
      if (!splitOrderName.trim()) {
        alert('Please enter an Order Name (e.g., Amazon, Blinkit).');
        return;
      }
      const validRows = splitItems.map((it) => ({
        amount: parseFloat(it.amount),
        category: it.category,
        reason: it.reason.trim(),
      }));
      if (validRows.some((r) => isNaN(r.amount) || r.amount <= 0 || !r.reason)) {
        alert('Please enter a valid positive amount and description for each split item.');
        return;
      }
      const orderTotalNum = parseFloat(splitOrderTotal);
      if (
        splitOrderTotal.trim() &&
        !isNaN(orderTotalNum) &&
        Math.abs(orderTotalNum - splitSum) > 0.01
      ) {
        alert(
          `Split items total (${formatINR(splitSum)}) does not match Order Total (${formatINR(orderTotalNum)}).`
        );
        return;
      }

      const orderGroupTag = `${ORDER_TAG_PREFIX}${splitOrderName.trim()}#${Math.random()
        .toString(36)
        .slice(2, 7)}`;
      const finalTags = [...tagsArray.filter((t) => !t.startsWith(ORDER_TAG_PREFIX)), orderGroupTag];

      setSubmitting(true);
      try {
        await Promise.all(
          validRows.map((row) =>
            createExpense({
              amount: row.amount,
              category: row.category,
              reason: row.reason,
              date: formDate,
              tags: finalTags,
            })
          )
        );
        setIsModalOpen(false);
        fetchExpensesList();
      } catch (err: any) {
        alert(err.response?.data?.detail || 'Failed to save split expenses');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const amountNum = parseFloat(formAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      alert('Please enter a valid positive amount.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, {
          amount: amountNum,
          category: formCategory,
          reason: formReason,
          date: formDate,
          tags: tagsArray,
        });
      } else {
        await createExpense({
          amount: amountNum,
          category: formCategory,
          reason: formReason,
          date: formDate,
          tags: tagsArray,
        });
      }
      setIsModalOpen(false);
      fetchExpensesList();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to save expense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteExpense(id);
      setDeleteConfirmId(null);
      fetchExpensesList();
    } catch (err: any) {
      alert(err.response?.data?.detail || 'Failed to delete expense');
    }
  };

  // Filtering
  const filteredExpenses = useMemo(() => {
    const list = Array.isArray(expenses) ? expenses : [];
    return list.filter(exp => {
      const matchCat = selectedCategory === 'All' || exp.category === selectedCategory;
      const matchQuery = !searchQuery.trim() ||
        exp.reason.toLowerCase().includes(searchQuery.toLowerCase()) ||
        exp.tags?.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchCat && matchQuery;
    });
  }, [expenses, selectedCategory, searchQuery]);

  const totalSpent = useMemo(() => {
    return filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
  }, [filteredExpenses]);

  const displayRows = useMemo(() => {
    const shouldGroup = selectedCategory === 'All';

    type RowItem =
      | { kind: 'single'; expense: Expense }
      | {
          kind: 'order';
          key: string;
          name: string;
          date: string;
          total: number;
          items: Expense[];
          categories: string[];
        };

    let rows: RowItem[];

    if (!shouldGroup) {
      rows = filteredExpenses.map((exp) => ({ kind: 'single' as const, expense: exp }));
    } else {
      const grouped: RowItem[] = [];
      const orderIndex = new Map<string, number>();

      for (const exp of filteredExpenses) {
        const order = parseOrderTag(exp.tags);
        if (!order) {
          grouped.push({ kind: 'single', expense: exp });
          continue;
        }
        const existingIdx = orderIndex.get(order.key);
        if (existingIdx === undefined) {
          orderIndex.set(order.key, grouped.length);
          grouped.push({
            kind: 'order',
            key: order.key,
            name: order.name,
            date: exp.date,
            total: exp.amount,
            items: [exp],
            categories: [exp.category],
          });
        } else {
          const grp = grouped[existingIdx];
          if (grp.kind === 'order') {
            grp.total += exp.amount;
            grp.items.push(exp);
            if (!grp.categories.includes(exp.category)) {
              grp.categories.push(exp.category);
            }
          }
        }
      }

      rows = grouped.map((r) =>
        r.kind === 'order' && r.items.length === 1
          ? { kind: 'single' as const, expense: r.items[0] }
          : r
      );
    }

    const rowAmount = (r: RowItem) => (r.kind === 'order' ? r.total : r.expense.amount);
    const rowDate = (r: RowItem) => (r.kind === 'order' ? r.date : r.expense.date);

    return [...rows].sort((a, b) => {
      if (sortBy === 'amount_desc') return rowAmount(b) - rowAmount(a);
      if (sortBy === 'amount_asc') return rowAmount(a) - rowAmount(b);
      if (sortBy === 'date_asc') return rowDate(a).localeCompare(rowDate(b));
      return rowDate(b).localeCompare(rowDate(a));
    });
  }, [filteredExpenses, selectedCategory, sortBy]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-100">Expenses</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">Log, categorize, and control your spending</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="btn-primary inline-flex items-center justify-center gap-2"
        >
          <Plus size={18} />
          <span>Add Expense</span>
        </button>
      </div>

      {/* Month Navigator & Summary Row */}
      <div className="glass-card p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Month Selector */}
        <div className="flex items-center gap-2 bg-white/70 dark:bg-slate-700/60 p-1.5 rounded-xl border border-white/50 dark:border-slate-600/50 shadow-sm">
          <button
            onClick={handlePrevMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-600 transition-colors"
            title="Previous Month"
          >
            <ChevronLeft size={18} className="text-gray-600 dark:text-gray-300" />
          </button>
          <div className="px-3 flex items-center gap-2">
            <Calendar size={16} className="text-indigo-500" />
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 min-w-[120px] text-center">
              {format(currentDateObj, 'MMMM yyyy')}
            </span>
          </div>
          <button
            onClick={handleNextMonth}
            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-600 transition-colors"
            title="Next Month"
          >
            <ChevronRight size={18} className="text-gray-600 dark:text-gray-300" />
          </button>
        </div>

        {/* Stats Pill */}
        <div className="flex items-center gap-6 text-sm">
          <div>
            <span className="text-gray-400 text-xs block uppercase tracking-wider">Total Spent</span>
            <span className="text-xl font-bold text-rose-600 dark:text-rose-400">{formatINR(totalSpent)}</span>
          </div>
          <div className="h-8 w-px bg-gray-200 dark:bg-slate-700" />
          <div>
            <span className="text-gray-400 text-xs block uppercase tracking-wider">Transactions</span>
            <span className="text-xl font-bold text-gray-800 dark:text-gray-100">{filteredExpenses.length}</span>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="space-y-3">
        {/* Search & Sort Pills */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1 min-w-0">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search expenses by reason, order, or tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input-field pl-10"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-xl glass-card self-start sm:self-auto shrink-0 overflow-x-auto max-w-full">
            <ArrowUpDown size={13} className="text-indigo-500 ml-2 mr-1 shrink-0" />
            {(
              [
                { id: 'date_desc', label: 'Newest' },
                { id: 'date_asc', label: 'Oldest' },
                { id: 'amount_desc', label: '₹ High' },
                { id: 'amount_asc', label: '₹ Low' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSortBy(opt.id)}
                className={clsx(
                  'px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all',
                  sortBy === opt.id
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 no-scrollbar">
          <button
            onClick={() => setSelectedCategory('All')}
            className={clsx(
              'px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all duration-200 border',
              selectedCategory === 'All'
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20'
                : 'glass-card text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-700'
            )}
          >
            All Categories
          </button>
          {CATEGORIES.map(category => (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={clsx(
                'px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all duration-200 border',
                selectedCategory === category
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-md shadow-indigo-500/20'
                  : 'glass-card text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-700'
              )}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Error alert */}
      {errorMessage && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 flex items-center gap-3 text-rose-600 dark:text-rose-400 text-sm">
          <AlertCircle size={18} />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Expense List */}
      <div className="glass-card overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500" />
            <p className="text-xs text-gray-400">Loading expenses...</p>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-slate-800 flex items-center justify-center text-indigo-500 mb-3">
              <Receipt size={24} />
            </div>
            <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200">No expenses found</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-sm">
              {searchQuery || selectedCategory !== 'All'
                ? 'Try adjusting your filters or search keywords.'
                : 'No expenses logged for this month. Click "Add Expense" to get started.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100/80 dark:divide-slate-700/50">
            {displayRows.map((row) => {
              if (row.kind === 'order') {
                const isExpanded = Boolean(expandedOrders[row.key]);
                return (
                  <div key={row.key} className="transition-colors">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOrders((prev) => ({ ...prev, [row.key]: !isExpanded }))
                      }
                      className="w-full text-left p-4 sm:px-6 hover:bg-white/40 dark:hover:bg-slate-700/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="mt-0.5 p-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 shrink-0">
                          {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                              {row.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300">
                              {row.items.length} items
                            </span>
                            {row.categories.map((cat) => (
                              <span
                                key={cat}
                                className={clsx(
                                  'px-2 py-0.5 rounded-md text-[11px] font-medium border',
                                  CATEGORY_COLORS[cat] || CATEGORY_COLORS['Other']
                                )}
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                          <p className="text-xs text-gray-400 mt-1">{formatDate(row.date)}</p>
                        </div>
                      </div>
                      <span className="text-lg font-bold text-rose-600 dark:text-rose-400 shrink-0 self-end sm:self-center">
                        -{formatINR(row.total)}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="bg-slate-50/70 dark:bg-slate-800/40 divide-y divide-gray-100/70 dark:divide-slate-700/40 border-t border-gray-100 dark:border-slate-700/50">
                        {row.items.map((expense) => {
                          const badgeClass = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Other'];
                          const isDeleting = deleteConfirmId === expense.id;
                          return (
                            <div
                              key={expense.id}
                              className="py-3 px-6 sm:pl-14 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className={clsx(
                                    'px-2 py-0.5 rounded-lg text-[11px] font-medium border shrink-0',
                                    badgeClass
                                  )}
                                >
                                  {expense.category}
                                </span>
                                <span className="text-sm text-gray-700 dark:text-gray-200 truncate">
                                  {expense.reason}
                                </span>
                              </div>
                              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                <span className="text-sm font-semibold text-rose-600 dark:text-rose-400">
                                  -{formatINR(expense.amount)}
                                </span>
                                {isDeleting ? (
                                  <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900">
                                    <button
                                      onClick={() => handleDelete(expense.id)}
                                      className="p-1 rounded-lg bg-rose-500 text-white hover:bg-rose-600"
                                      title="Confirm Delete"
                                    >
                                      <Check size={13} />
                                    </button>
                                    <button
                                      onClick={() => setDeleteConfirmId(null)}
                                      className="p-1 rounded-lg bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-gray-300"
                                      title="Cancel"
                                    >
                                      <X size={13} />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleOpenEdit(expense)}
                                      className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600"
                                      title="Edit Item"
                                    >
                                      <Edit2 size={14} />
                                    </button>
                                    <button
                                      onClick={() => setDeleteConfirmId(expense.id)}
                                      className="p-1.5 rounded-lg text-gray-400 hover:text-rose-600"
                                      title="Delete Item"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const expense = row.expense;
              const badgeClass = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS['Other'];
              const isDeleting = deleteConfirmId === expense.id;
              const orderMeta = parseOrderTag(expense.tags);
              const cleanTags = visibleTags(expense.tags);

              return (
                <div
                  key={expense.id}
                  className="p-4 sm:px-6 hover:bg-white/40 dark:hover:bg-slate-700/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  {/* Left: Info */}
                  <div className="flex items-start gap-3 sm:gap-4 min-w-0">
                    <span className={clsx('px-2.5 py-1 rounded-lg text-xs font-medium border flex-shrink-0 mt-0.5', badgeClass)}>
                      {expense.category}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 break-words">
                          {expense.reason || 'Expense'}
                        </p>
                        {orderMeta && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300">
                            {orderMeta.name}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-gray-400">
                        <span>{formatDate(expense.date)}</span>
                        {cleanTags.length > 0 && (
                          <>
                            <span>•</span>
                            <div className="flex items-center gap-1">
                              <Tag size={12} />
                              <span>{cleanTags.join(', ')}</span>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Amount & Actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-4 flex-shrink-0">
                    <span className="text-lg font-bold text-rose-600 dark:text-rose-400">
                      -{formatINR(expense.amount)}
                    </span>

                    {/* Action buttons or Inline Delete Confirm */}
                    {isDeleting ? (
                      <div className="flex items-center gap-2 bg-rose-50 dark:bg-rose-950/40 p-1 rounded-xl border border-rose-200 dark:border-rose-900 animate-fade-in">
                        <span className="text-xs text-rose-600 dark:text-rose-400 font-medium px-2">Delete?</span>
                        <button
                          onClick={() => handleDelete(expense.id)}
                          className="p-1 rounded-lg bg-rose-500 text-white hover:bg-rose-600 transition-colors"
                          title="Confirm Delete"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(null)}
                          className="p-1 rounded-lg bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-gray-300 hover:bg-gray-300 transition-colors"
                          title="Cancel"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleOpenEdit(expense)}
                          className="p-2 rounded-xl text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-700/50 transition-colors"
                          title="Edit Expense"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          onClick={() => setDeleteConfirmId(expense.id)}
                          className="p-2 rounded-xl text-gray-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-700/50 transition-colors"
                          title="Delete Expense"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingExpense ? 'Edit Expense' : isSplitMode ? 'Split Order Expense' : 'Add New Expense'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {!editingExpense && (
            <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60">
              <button
                type="button"
                onClick={() => setIsSplitMode(false)}
                className={clsx(
                  'flex-1 py-1.5 text-xs font-medium rounded-lg transition-all',
                  !isSplitMode
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400'
                )}
              >
                Single Expense
              </button>
              <button
                type="button"
                onClick={() => setIsSplitMode(true)}
                className={clsx(
                  'flex-1 py-1.5 text-xs font-medium rounded-lg transition-all',
                  isSplitMode
                    ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-gray-500 dark:text-gray-400'
                )}
              >
                Split Order (Multi-Category)
              </button>
            </div>
          )}

          {!editingExpense && isSplitMode ? (
            <div className="space-y-3">
              <div>
                <label className="label">Order Name / Merchant *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Amazon, Blinkit, Zepto"
                  value={splitOrderName}
                  onChange={(e) => setSplitOrderName(e.target.value)}
                  className="input-field"
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="label">Order Total (Optional ₹)</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    placeholder="e.g. 1800"
                    value={splitOrderTotal}
                    onChange={(e) => setSplitOrderTotal(e.target.value)}
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="label">Date *</label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="input-field"
                  />
                </div>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {splitItems.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                        Item #{idx + 1}
                      </span>
                      {splitItems.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSplitItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-gray-400 hover:text-rose-500"
                          title="Remove item"
                        >
                          <X size={14} />
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        placeholder="Amount (₹)"
                        value={item.amount}
                        onChange={(e) =>
                          setSplitItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, amount: e.target.value } : row
                            )
                          )
                        }
                        className="input-field text-sm"
                      />
                      <select
                        value={item.category}
                        onChange={(e) =>
                          setSplitItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, category: e.target.value } : row
                            )
                          )
                        }
                        className="input-field text-sm"
                      >
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      required
                      placeholder="Item description (e.g., Trimmer, USB-C Charger)"
                      value={item.reason}
                      onChange={(e) =>
                        setSplitItems((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, reason: e.target.value } : row
                          )
                        )
                      }
                      className="input-field text-sm"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSplitItems((prev) => [
                        ...prev,
                        { amount: '', category: CATEGORIES[0], reason: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-medium hover:underline"
                  >
                    <Plus size={14} /> Add Another Item
                  </button>
                  {splitOrderTotal.trim() &&
                    !isNaN(parseFloat(splitOrderTotal)) &&
                    parseFloat(splitOrderTotal) - splitSum > 0.005 && (
                      <button
                        type="button"
                        onClick={() => {
                          const diff = parseFloat(splitOrderTotal) - splitSum;
                          const amtStr = Number(diff.toFixed(2)).toString();
                          setSplitItems((prev) => {
                            const emptyIdx = prev.findIndex(
                              (r) => !r.amount.trim() && !r.reason.trim()
                            );
                            const taxRow = {
                              amount: amtStr,
                              category: 'Other',
                              reason: 'Tax & Fees',
                            };
                            if (emptyIdx !== -1) {
                              return prev.map((r, i) => (i === emptyIdx ? taxRow : r));
                            }
                            return [...prev, taxRow];
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50 font-medium hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
                      >
                        <Plus size={12} /> Tax / Fees (
                        {formatINR(parseFloat(splitOrderTotal) - splitSum)})
                      </button>
                    )}
                </div>
                <span className="font-medium text-gray-600 dark:text-gray-300">
                  Split sum: {formatINR(splitSum)}
                  {splitOrderTotal.trim() && !isNaN(parseFloat(splitOrderTotal)) && (
                    <span
                      className={clsx(
                        'ml-1.5',
                        Math.abs(parseFloat(splitOrderTotal) - splitSum) <= 0.01
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      )}
                    >
                      (Diff: {formatINR(parseFloat(splitOrderTotal) - splitSum)})
                    </span>
                  )}
                </span>
              </div>

              <div>
                <label className="label">Order / Shared Tag (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. amazon-order, blinkit"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  className="input-field"
                />
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="label">Amount (₹) *</label>
                <input
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="e.g. 450"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="input-field"
                  autoFocus
                />
              </div>

              <div>
                <label className="label">Category *</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="input-field"
                >
                  {CATEGORIES.map(cat => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Reason / Description *</label>
                <textarea
                  required
                  rows={3}
                  placeholder="Why did you spend this? (e.g., Grocery shopping at Supermarket)"
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="input-field resize-none"
                />
              </div>

              <div>
                <label className="label">Date *</label>
                <input
                  type="date"
                  required
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="input-field"
                />
              </div>

              <div>
                <label className="label">Tags (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. essential, family, dinner (comma separated)"
                  value={formTags}
                  onChange={(e) => setFormTags(e.target.value)}
                  className="input-field"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-3 pt-3">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="btn-secondary text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary text-sm"
            >
              {submitting
                ? 'Saving...'
                : editingExpense
                ? 'Update Expense'
                : isSplitMode
                ? `Add ${splitItems.length} Split Expenses`
                : 'Add Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
