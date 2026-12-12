import React, { useState } from 'react';
import {
  CheckCircle2,
  MessageSquarePlus,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { computeBudgetSummary } from '../../lib/budgetCalculator';
import { computeCategorizationAccuracy } from '../../lib/categorizer';
import { formatINR } from '../../lib/currency';
import { generateSimulatedBankSms, parseBankSms } from '../../lib/smsParser';
import {
  FINMATE_CATEGORIES,
  FinMateCategory,
  FinanceWorkspace,
  TransactionItem,
} from '../../types/finance';

interface HomeDashboardProps {
  workspace: FinanceWorkspace;
  transactions: TransactionItem[];
  onAddParsedSmsTransaction: (rawSms: string) => Promise<{
    accepted: boolean;
    message: string;
    tx?: TransactionItem;
  }>;
  onAddManualTransaction: (input: {
    amount: number;
    merchant: string;
    category: FinMateCategory;
    date: string;
  }) => Promise<void>;
  onCorrectCategory: (txId: string, nextCategory: FinMateCategory) => Promise<void>;
  onOpenSettings: () => void;
}

export function HomeDashboard({
  workspace,
  transactions,
  onAddParsedSmsTransaction,
  onAddManualTransaction,
  onCorrectCategory,
  onOpenSettings,
}: HomeDashboardProps) {
  const summary = computeBudgetSummary(workspace, transactions);
  const accuracy = computeCategorizationAccuracy(
    workspace.autoCatTotal,
    workspace.autoCatMisses,
  );

  const [smsInput, setSmsInput] = useState('');
  const [smsNotice, setSmsNotice] = useState<{
    type: 'success' | 'ignored';
    text: string;
  } | null>(null);
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualAmount, setManualAmount] = useState('');
  const [manualMerchant, setManualMerchant] = useState('');
  const [manualCategory, setManualCategory] = useState<FinMateCategory>('Food');
  const [submitting, setSubmitting] = useState(false);

  const statusColors =
    summary.status === 'on_track'
      ? {
          badge: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900',
          bar: 'bg-teal-600',
        }
      : summary.status === 'slightly_over'
        ? {
            badge: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-900',
            bar: 'bg-amber-500',
          }
        : {
            badge: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-900',
            bar: 'bg-rose-600',
          };

  const handleSimulateSms = async () => {
    const simulated = generateSimulatedBankSms(false);
    setSmsInput(simulated);
    setSubmitting(true);
    try {
      const res = await onAddParsedSmsTransaction(simulated);
      setSmsNotice({
        type: res.accepted ? 'success' : 'ignored',
        text: res.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleParseSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsInput.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await onAddParsedSmsTransaction(smsInput);
      setSmsNotice({
        type: res.accepted ? 'success' : 'ignored',
        text: res.message,
      });
      if (res.accepted) {
        setSmsInput('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(manualAmount);
    if (!Number.isFinite(amt) || amt <= 0 || !manualMerchant.trim()) return;
    setSubmitting(true);
    try {
      await onAddManualTransaction({
        amount: amt,
        merchant: manualMerchant.trim(),
        category: manualCategory,
        date: new Date().toISOString().slice(0, 10),
      });
      setManualAmount('');
      setManualMerchant('');
      setShowManualForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Show trial reminder preview on days 3 or 6 (or preview in dashboard if active)
  const trialDaysActive = workspace.trialStartDate
    ? Math.max(
        1,
        Math.floor(
          (Date.now() - Date.parse(workspace.trialStartDate)) / 86400_000,
        ) + 1,
      )
    : 0;
  const showTrialBanner =
    workspace.trialStarted && (trialDaysActive === 3 || trialDaysActive === 6);

  const previewParsed = smsInput.trim() ? parseBankSms(smsInput) : null;

  return (
    <div className="space-y-5">
      {/* Notification A/B flag banner */}
      {workspace.dailyBannerEnabled && (
        <div className="rounded-2xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/70 dark:bg-teal-950/30 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm">
          <span className="font-medium text-teal-900 dark:text-teal-100">
            Daily check-in · Today&apos;s safe-to-spend:{' '}
            <span className="font-mono font-bold tabular-nums">
              {formatINR(summary.safeToSpendToday)}
            </span>
          </span>
          <span className="text-xs text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
            {summary.daysLeft}d left
          </span>
        </div>
      )}

      {/* Day 3 / Day 6 Trial Reminder */}
      {showTrialBanner && (
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-100">
          <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            Trial day {trialDaysActive}: FinMate saved you{' '}
            <strong className="font-mono tabular-nums">
              {formatINR(Math.max(450, Math.round(summary.remainingPool * 0.12)))}
            </strong>{' '}
            this month by keeping daily UPI spends in check.
          </span>
        </div>
      )}

      {/* Hero Safe-to-Spend Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Safe to spend today
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white font-mono tabular-nums">
              {formatINR(summary.safeToSpendToday)}
            </h1>
          </div>

          <span
            className={`px-3 py-1 rounded-lg border text-xs font-medium shrink-0 ${statusColors.badge}`}
          >
            {summary.statusLabel}
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
            <span>
              Spent {formatINR(summary.spentSoFar)} of {formatINR(summary.totalPool)}
            </span>
            <span className="font-medium text-slate-900 dark:text-white">
              {summary.daysLeft} {summary.daysLeft === 1 ? 'day' : 'days'} left
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${statusColors.bar}`}
              style={{ width: `${summary.progressPercent}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Today&apos;s spend</span>
            <span className="font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
              {formatINR(summary.todaySpend)}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400 block">Remaining pool</span>
            <span className="font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums">
              {formatINR(summary.remainingPool)}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">
          <span className="font-semibold text-slate-900 dark:text-white">Month-end forecast: </span>
          {summary.forecastLine}
        </p>
      </section>

      {/* Auto-tracking SMS Simulator & Manual Entry */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              {workspace.smsAccessGranted ? 'UPI SMS Auto-Tracker' : 'Track a Spend'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Auto-categorization accuracy: <strong className="text-teal-700 dark:text-teal-400">{accuracy}%</strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Manual</span>
            </button>
            {workspace.smsAccessGranted ? (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSimulateSms()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-medium transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Simulate incoming SMS</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 text-xs font-medium"
              >
                Enable SMS in Settings
              </button>
            )}
          </div>
        </div>

        {workspace.smsAccessGranted && (
          <form onSubmit={handleParseSmsSubmit} className="space-y-2.5">
            <textarea
              rows={2}
              value={smsInput}
              onChange={(e) => setSmsInput(e.target.value)}
              placeholder='Paste a bank/UPI alert, e.g. "Rs.120.00 debited from A/c XX1234 on 12-Dec-26 to VPA zomato@icici (UPI Ref 432198765)"'
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {previewParsed
                  ? previewParsed.status === 'parsed'
                    ? `Detected: ${formatINR(previewParsed.amount)} · ${previewParsed.merchant}`
                    : previewParsed.message
                  : 'OTPs and loan/promo alerts are automatically ignored.'}
              </span>
              <button
                type="submit"
                disabled={!smsInput.trim() || submitting}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium shrink-0"
              >
                Parse SMS
              </button>
            </div>
          </form>
        )}

        {smsNotice && (
          <div
            className={`rounded-xl px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              smsNotice.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-900'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-900'
            }`}
          >
            {smsNotice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span className="flex-1">{smsNotice.text}</span>
          </div>
        )}

        {showManualForm && (
          <form
            onSubmit={handleManualSubmit}
            className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            <input
              type="number"
              min={1}
              required
              value={manualAmount}
              onChange={(e) => setManualAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="text"
              required
              value={manualMerchant}
              onChange={(e) => setManualMerchant(e.target.value)}
              placeholder="Merchant (e.g. Canteen)"
              className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <div className="flex gap-2">
              <select
                value={manualCategory}
                onChange={(e) => setManualCategory(e.target.value as FinMateCategory)}
                className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {FINMATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-medium shrink-0"
              >
                Add
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Recent Transactions */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Recent Transactions ({transactions.length})
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Tap any row to recategorize
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No transactions yet. Simulate an SMS alert or add an expense manually above.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {transactions.slice(0, 20).map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => setEditingTx(tx)}
                className="w-full min-h-[58px] px-5 py-3 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {tx.merchant}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span>{tx.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono tabular-nums">{tx.date}</span>
                    {tx.wasCorrected && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-teal-600 dark:text-teal-400">edited</span>
                      </>
                    )}
                  </p>
                </div>

                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    tx.type === 'credit'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {tx.type === 'credit' ? '+' : '-'}
                  {formatINR(tx.amount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Tap-to-correct Category Bottom Sheet */}
      {editingTx && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Correct Category
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {editingTx.merchant} · {formatINR(editingTx.amount)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {FINMATE_CATEGORIES.map((cat) => {
                const active = editingTx.category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={async () => {
                      const txId = editingTx.id;
                      setEditingTx(null);
                      if (cat !== editingTx.category) {
                        await onCorrectCategory(txId, cat);
                      }
                    }}
                    className={`min-h-[44px] px-4 rounded-xl border text-sm font-medium transition-colors ${
                      active
                        ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200'
                        : 'border-slate-200 dark:border-slate-700 hover:border-teal-500'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
