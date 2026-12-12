import React, { useEffect, useState } from 'react';
import { Award, Check, Sparkles, Target } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { formatINR } from '../../lib/currency';
import { FinanceWorkspace } from '../../types/finance';

interface GoalAndPremiumViewProps {
  workspace: FinanceWorkspace;
  remainingPool: number;
  onUpdateGoal: (updates: Partial<FinanceWorkspace>, isGoalCreatedEvent?: boolean) => Promise<void>;
  onPaywallViewed: () => void;
  onStartTrial: () => Promise<void>;
}

export function GoalAndPremiumView({
  workspace,
  remainingPool,
  onUpdateGoal,
  onPaywallViewed,
  onStartTrial,
}: GoalAndPremiumViewProps) {
  const [editingGoal, setEditingGoal] = useState(false);
  const [nameInput, setNameInput] = useState(workspace.goalName);
  const [targetInput, setTargetInput] = useState(String(workspace.goalTarget || 4500));
  const [dateInput, setDateInput] = useState(workspace.goalTargetDate);
  const [customAdd, setCustomAdd] = useState('');
  const [milestoneBanner, setMilestoneBanner] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onPaywallViewed();
    // Log paywall impression once when Goal/Premium screen opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const target = Math.max(1, workspace.goalTarget || 1);
  const saved = Math.max(0, workspace.goalSaved || 0);
  const pct = Math.min(100, Math.round((saved / target) * 100));

  const weeksLeft = Math.max(
    1,
    Math.ceil(
      Math.max(1, Date.parse(workspace.goalTargetDate) - Date.now()) /
        (7 * 86400_000),
    ),
  );
  const suggestedWeekly = Math.max(0, Math.ceil((target - saved) / weeksLeft));

  const handleAddSavings = async (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0 || busy) return;
    setBusy(true);
    try {
      const prevPct = Math.round((saved / target) * 100);
      const nextSaved = saved + amount;
      const nextPct = Math.min(100, Math.round((nextSaved / target) * 100));
      await onUpdateGoal({ goalSaved: nextSaved });

      for (const milestone of [100, 75, 50, 25]) {
        if (prevPct < milestone && nextPct >= milestone) {
          setMilestoneBanner(milestone);
          break;
        }
      }
      setCustomAdd('');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveGoalDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || busy) return;
    setBusy(true);
    try {
      await onUpdateGoal(
        {
          goalName: nameInput.trim().slice(0, 80),
          goalTarget: Math.max(100, Number(targetInput) || 3000),
          goalTargetDate: dateInput,
        },
        true,
      );
      setEditingGoal(false);
    } finally {
      setBusy(false);
    }
  };

  const monthlyEstimatedSavings = Math.max(450, Math.round(remainingPool * 0.12));

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {milestoneBanner !== null && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 p-4 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <Award className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div>
                <p className="font-display text-sm font-bold text-emerald-900 dark:text-emerald-100">
                  {milestoneBanner}% Milestone Reached!
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-300">
                  Awesome consistency toward {workspace.goalName || 'your goal'}.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMilestoneBanner(null)}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-200 underline"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Savings Goal Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Your savings goal</p>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {workspace.goalName || 'Set your first goal'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEditingGoal((v) => !v)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
          >
            {editingGoal ? 'Cancel' : 'Edit goal'}
          </button>
        </div>

        {editingGoal ? (
          <form onSubmit={handleSaveGoalDetails} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Goal name</label>
              <input
                type="text"
                required
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g. Goa Trip or Headphones"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Target (₹)</label>
                <input
                  type="number"
                  min={100}
                  required
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">Target date</label>
                <input
                  type="date"
                  required
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium"
            >
              Save Goal
            </button>
          </form>
        ) : (
          <>
            <div className="space-y-2">
              <div className="flex items-baseline justify-between tabular-nums">
                <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
                  {formatINR(saved)}{' '}
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    of {formatINR(target)}
                  </span>
                </span>
                <span className="font-mono text-sm font-semibold text-teal-600 dark:text-teal-400">
                  {pct}%
                </span>
              </div>

              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-teal-600"
                  initial={{ width: 0 }}
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.35 }}
                />
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>Suggested weekly saving: {formatINR(suggestedWeekly)}/wk</span>
                <span>Target: {workspace.goalTargetDate}</span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Add to goal
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {[100, 250, 500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleAddSavings(amt)}
                    className="min-h-[42px] px-4 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-900 text-teal-800 dark:text-teal-200 font-mono text-xs font-semibold hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors"
                  >
                    +{formatINR(amt)}
                  </button>
                ))}
                <div className="flex items-center gap-2 flex-1 min-w-[150px]">
                  <input
                    type="number"
                    min={1}
                    value={customAdd}
                    onChange={(e) => setCustomAdd(e.target.value)}
                    placeholder="Custom ₹"
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    disabled={busy || !customAdd}
                    onClick={() => void handleAddSavings(Number(customAdd))}
                    className="min-h-[40px] px-3.5 rounded-xl bg-teal-600 text-white text-xs font-medium shrink-0 disabled:opacity-50"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </section>

      {/* FinMate Premium Teaser (No real payments) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              FinMate Premium
            </p>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {formatINR(workspace.priceBucket)}/month{' '}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                (or ₹799/year)
              </span>
            </h3>
          </div>
          <Sparkles className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0" />
        </div>

        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
          <li className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Custom category budgets &amp; semester rollover tracking</span>
          </li>
          <li className="flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
            <span>Unlimited goal milestones &amp; CSV statement exports</span>
          </li>
        </ul>

        {workspace.trialStarted ? (
          <div className="rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-3.5 space-y-1 text-xs">
            <p className="font-semibold text-teal-900 dark:text-teal-100">
              7-day free trial active (no payment collected)
            </p>
            <p className="text-teal-700 dark:text-teal-300">
              Day 3 &amp; Day 6 check-in preview: &quot;FinMate saved you {formatINR(monthlyEstimatedSavings)} this month.&quot;
            </p>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onStartTrial()}
            className="w-full min-h-[46px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
          >
            Start 7-day free trial
          </button>
        )}
      </section>
    </div>
  );
}
