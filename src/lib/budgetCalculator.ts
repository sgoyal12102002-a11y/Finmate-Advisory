import {
  BudgetSummary,
  FINMATE_CATEGORIES,
  FinMateCategory,
  FinanceWorkspace,
  TransactionItem,
} from '../types/finance';

export function computeDaysUntilNextAllowance(
  creditDay: number,
  now: Date = new Date(),
): number {
  const todayDay = now.getDate();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInThisMonth = new Date(year, month + 1, 0).getDate();
  const safeCreditDay = Math.max(1, Math.min(31, creditDay));

  if (safeCreditDay > todayDay) {
    return Math.max(1, Math.min(daysInThisMonth, safeCreditDay) - todayDay);
  }
  // Next month
  const nextMonthDays = new Date(year, month + 2, 0).getDate();
  const targetNextDay = Math.min(nextMonthDays, safeCreditDay);
  return Math.max(1, daysInThisMonth - todayDay + targetNextDay);
}

export function computeBudgetSummary(
  workspace: FinanceWorkspace,
  transactions: TransactionItem[],
  now: Date = new Date(),
): BudgetSummary {
  const todayIso = now.toISOString().slice(0, 10);
  const totalPool = Math.max(
    0,
    workspace.monthlyAllowance + workspace.otherIncome - workspace.fixedExpenses,
  );

  let spentSoFar = 0;
  let todaySpend = 0;

  for (const tx of transactions) {
    if (tx.type === 'debit') {
      spentSoFar += tx.amount;
      if (tx.date === todayIso) {
        todaySpend += tx.amount;
      }
    }
  }

  const remainingPool = totalPool - spentSoFar;
  const daysLeft = computeDaysUntilNextAllowance(workspace.allowanceCreditDay, now);
  const safeToSpendToday = Math.max(0, Math.round(remainingPool / daysLeft));

  // Pace calculation
  const cycleDays = 30;
  const elapsedDays = Math.max(1, cycleDays - Math.min(cycleDays - 1, daysLeft));
  const avgDailySpend = spentSoFar / elapsedDays;
  const idealDailySpend = totalPool / cycleDays;
  const paceRatio = idealDailySpend > 0 ? avgDailySpend / idealDailySpend : 0;

  let status: BudgetSummary['status'] = 'on_track';
  let statusLabel = 'On track';
  if (remainingPool <= 0 || paceRatio > 1.25) {
    status = 'overspending';
    statusLabel = 'Overspending';
  } else if (paceRatio > 1.02) {
    status = 'slightly_over';
    statusLabel = 'Slightly over pace';
  }

  const progressPercent =
    totalPool > 0 ? Math.min(100, Math.round((spentSoFar / totalPool) * 100)) : 0;

  let forecastLine = 'Add a transaction to forecast your month-end runway.';
  if (spentSoFar > 0) {
    if (remainingPool <= 0) {
      forecastLine = `You've exceeded your discretionary pool by ₹${Math.abs(Math.round(remainingPool)).toLocaleString('en-IN')}.`;
    } else if (avgDailySpend <= 0 || avgDailySpend * daysLeft <= remainingPool) {
      const projectedLeftover = Math.max(0, Math.round(remainingPool - avgDailySpend * daysLeft));
      forecastLine = `At this pace you'll finish the cycle with ₹${projectedLeftover.toLocaleString('en-IN')} to spare.`;
    } else {
      const daysUntilEmpty = Math.max(1, Math.floor(remainingPool / avgDailySpend));
      const runOutDate = new Date(now.getTime() + daysUntilEmpty * 86400_000);
      const dayNum = runOutDate.getDate();
      const suffix =
        dayNum % 10 === 1 && dayNum !== 11
          ? 'st'
          : dayNum % 10 === 2 && dayNum !== 12
            ? 'nd'
            : dayNum % 10 === 3 && dayNum !== 13
              ? 'rd'
              : 'th';
      forecastLine = `At this pace you'll run out on the ${dayNum}${suffix}.`;
    }
  }

  return {
    totalPool,
    spentSoFar,
    remainingPool,
    daysLeft,
    safeToSpendToday,
    todaySpend,
    status,
    statusLabel,
    progressPercent,
    forecastLine,
  };
}

export function buildCategoryTotals(transactions: TransactionItem[]) {
  const map = new Map<FinMateCategory, number>();
  for (const cat of FINMATE_CATEGORIES) {
    map.set(cat, 0);
  }
  for (const tx of transactions) {
    if (tx.type === 'debit') {
      map.set(tx.category, (map.get(tx.category) ?? 0) + tx.amount);
    }
  }
  return FINMATE_CATEGORIES.map((name) => ({
    name,
    value: Math.round(map.get(name) ?? 0),
  })).filter((d) => d.value > 0);
}

export function buildWeeklySpendSeries(
  transactions: TransactionItem[],
  now: Date = new Date(),
) {
  const days: Array<{ date: string; label: string; amount: number }> = [];
  const labelNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const totalsByDate = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type === 'debit') {
      totalsByDate.set(tx.date, (totalsByDate.get(tx.date) ?? 0) + tx.amount);
    }
  }

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(now.getTime() - offset * 86400_000);
    const iso = d.toISOString().slice(0, 10);
    days.push({
      date: iso,
      label: offset === 0 ? 'Today' : labelNames[d.getDay()],
      amount: Math.round(totalsByDate.get(iso) ?? 0),
    });
  }

  return days;
}
