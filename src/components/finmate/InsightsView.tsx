import { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { fetchAggregatedFinanceTip } from '../../lib/apiClient';
import {
  buildCategoryTotals,
  buildWeeklySpendSeries,
  computeBudgetSummary,
} from '../../lib/budgetCalculator';
import { formatINR } from '../../lib/currency';
import { FinanceWorkspace, TransactionItem } from '../../types/finance';

interface InsightsViewProps {
  workspace: FinanceWorkspace;
  transactions: TransactionItem[];
}

const CATEGORY_COLORS: Record<string, string> = {
  Food: '#0d9488',
  Travel: '#0284c7',
  Shopping: '#f59e0b',
  Academics: '#10b981',
  Others: '#64748b',
};

function buildRuleBasedFallbackTip(
  categoryTotals: Array<{ name: string; value: number }>,
  safeToSpendToday: number,
  daysLeft: number,
): string[] {
  const sorted = [...categoryTotals].sort((a, b) => b.value - a.value);
  const top = sorted[0];
  const tips: string[] = [];

  if (top && top.value > 0) {
    tips.push(
      `${top.name} is your largest spend category (${formatINR(top.value)}). Trimming just 10–15% there keeps your daily limit comfortable.`,
    );
  }
  tips.push(
    `Stick near ${formatINR(safeToSpendToday)}/day over the next ${daysLeft} days so you stay stress-free until your next allowance credit.`,
  );
  return tips;
}

export function InsightsView({ workspace, transactions }: InsightsViewProps) {
  const { getIdToken } = useAuth();
  const categoryData = buildCategoryTotals(transactions);
  const weeklyData = buildWeeklySpendSeries(transactions);
  const summary = computeBudgetSummary(workspace, transactions);

  const [tips, setTips] = useState<string[]>([]);
  const [tipSource, setTipSource] = useState<'gemini' | 'fallback'>('fallback');
  const [loadingTips, setLoadingTips] = useState(false);

  const loadTips = useCallback(async () => {
    const fallback = buildRuleBasedFallbackTip(
      categoryData,
      summary.safeToSpendToday,
      summary.daysLeft,
    );
    setLoadingTips(true);
    try {
      const token = await getIdToken();
      const aggregated = {
        totalPool: summary.totalPool,
        spentSoFar: summary.spentSoFar,
        safeToSpendToday: summary.safeToSpendToday,
        daysLeft: summary.daysLeft,
        paceStatus: summary.statusLabel,
        categoryTotals: categoryData,
      };
      const aiTips = await fetchAggregatedFinanceTip(aggregated, token);
      setTips(aiTips);
      setTipSource('gemini');
    } catch {
      setTips(fallback);
      setTipSource('fallback');
    } finally {
      setLoadingTips(false);
    }
  }, [
    categoryData,
    getIdToken,
    summary.daysLeft,
    summary.safeToSpendToday,
    summary.spentSoFar,
    summary.statusLabel,
    summary.totalPool,
  ]);

  useEffect(() => {
    void loadTips();
    // Load once when entering Insights or when transaction count changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions.length]);

  return (
    <div className="space-y-5">
      {/* Gemini Aggregated Tip Card */}
      <section className="rounded-2xl border border-teal-200 dark:border-teal-900/70 bg-teal-50/50 dark:bg-teal-950/30 p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Smart Spending Tips
            </h2>
          </div>
          <button
            type="button"
            disabled={loadingTips}
            onClick={() => void loadTips()}
            aria-label="Refresh tips"
            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60"
          >
            {loadingTips ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
          </button>
        </div>

        {loadingTips && tips.length === 0 ? (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Summarizing your category pace...
          </p>
        ) : (
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            {tips.map((tip, idx) => (
              <li key={idx}>{tip}</li>
            ))}
          </ul>
        )}

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          {tipSource === 'gemini'
            ? 'Generated from category totals and pace only (raw merchants are never shared).'
            : 'Computed locally from your spending pace.'}
        </p>
      </section>

      {/* Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Spending by Category
          </h3>

          {categoryData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-10 text-center">
              Add transactions to view your category split.
            </p>
          ) : (
            <>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={3}
                    >
                      {categoryData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={CATEGORY_COLORS[entry.name] || '#64748b'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => formatINR(Number(val ?? 0))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                {categoryData.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: CATEGORY_COLORS[c.name] || '#64748b' }}
                      />
                      {c.name}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(c.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Last 7 Days Spend
          </h3>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `₹${v}`}
                />
                <Tooltip
                  formatter={(val: unknown) => formatINR(Number(val ?? 0))}
                />
                <Bar dataKey="amount" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
