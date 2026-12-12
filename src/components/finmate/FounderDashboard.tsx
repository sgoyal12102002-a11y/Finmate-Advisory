import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Download, Loader2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { exportPilotEventsCsv, fetchPilotEvents } from '../../lib/analyticsLogger';
import { computeCategorizationAccuracy } from '../../lib/categorizer';
import { FinanceWorkspace, PilotEvent } from '../../types/finance';

interface FounderDashboardProps {
  userId: string;
  isAdminUser: boolean;
  canSyncFirestore: boolean;
  workspace: FinanceWorkspace;
  onBack: () => void;
}

export function FounderDashboard({
  userId,
  isAdminUser,
  canSyncFirestore,
  workspace,
  onBack,
}: FounderDashboardProps) {
  const [events, setEvents] = useState<PilotEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const list = await fetchPilotEvents(userId, isAdminUser, canSyncFirestore);
        if (active) setEvents(list);
      } catch (err) {
        console.error('Failed to load pilot events:', err);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [userId, isAdminUser, canSyncFirestore]);

  const metrics = useMemo(() => {
    const users = new Set<string>();
    const activatedUsers = new Set<string>();
    const opensByUser = new Map<string, number>();

    const verAUsers = new Set<string>();
    const verAGranted = new Set<string>();
    const verBUsers = new Set<string>();
    const verBGranted = new Set<string>();

    const paywall99Users = new Set<string>();
    const trial99Users = new Set<string>();
    const paywall149Users = new Set<string>();
    const trial149Users = new Set<string>();

    const declineCounts = { privacy: 0, dont_trust: 0, dont_need: 0 };

    const weekAgoMs = Date.now() - 7 * 86400_000;

    for (const evt of events) {
      users.add(evt.userId);
      if (evt.eventType === 'first_transaction_tracked') {
        activatedUsers.add(evt.userId);
      }
      if (evt.eventType === 'app_open') {
        const ms = Date.parse(evt.timestampIso);
        if (Number.isNaN(ms) || ms >= weekAgoMs) {
          opensByUser.set(evt.userId, (opensByUser.get(evt.userId) ?? 0) + 1);
        }
      }
      if (evt.eventType === 'onboarding_version') {
        if (evt.onboardingVersion === 'A') verAUsers.add(evt.userId);
        if (evt.onboardingVersion === 'B') verBUsers.add(evt.userId);
      }
      if (evt.eventType === 'sms_permission_granted') {
        if (evt.onboardingVersion === 'A') verAGranted.add(evt.userId);
        if (evt.onboardingVersion === 'B') verBGranted.add(evt.userId);
      }
      if (evt.eventType === 'sms_permission_declined') {
        if (evt.declineReason === 'privacy') declineCounts.privacy++;
        else if (evt.declineReason === 'dont_trust') declineCounts.dont_trust++;
        else if (evt.declineReason === 'dont_need') declineCounts.dont_need++;
      }
      if (evt.eventType === 'paywall_viewed') {
        if (evt.priceShown === 99) paywall99Users.add(evt.userId);
        if (evt.priceShown === 149) paywall149Users.add(evt.userId);
      }
      if (evt.eventType === 'trial_started') {
        if (evt.priceShown === 99) trial99Users.add(evt.userId);
        if (evt.priceShown === 149) trial149Users.add(evt.userId);
      }
    }

    const totalUsers = Math.max(1, users.size);
    const activationRate = Math.round((activatedUsers.size / totalUsers) * 100);
    const smsRateA =
      verAUsers.size > 0 ? Math.round((verAGranted.size / verAUsers.size) * 100) : 0;
    const smsRateB =
      verBUsers.size > 0 ? Math.round((verBGranted.size / verBUsers.size) * 100) : 0;

    let retained3Plus = 0;
    opensByUser.forEach((cnt) => {
      if (cnt >= 3) retained3Plus++;
    });
    const share3PlusOpens = Math.round((retained3Plus / totalUsers) * 100);

    const trialRate99 =
      paywall99Users.size > 0
        ? Math.round((trial99Users.size / paywall99Users.size) * 100)
        : 0;
    const trialRate149 =
      paywall149Users.size > 0
        ? Math.round((trial149Users.size / paywall149Users.size) * 100)
        : 0;

    const accuracy = computeCategorizationAccuracy(
      workspace.autoCatTotal,
      workspace.autoCatMisses,
    );

    const declineChart = [
      { reason: 'Privacy', count: declineCounts.privacy },
      { reason: "Don't trust", count: declineCounts.dont_trust },
      { reason: "Don't need", count: declineCounts.dont_need },
    ];

    return {
      totalUsers: users.size,
      totalEvents: events.length,
      activationRate,
      smsRateA,
      smsRateB,
      share3PlusOpens,
      trialRate99,
      trialRate149,
      accuracy,
      declineChart,
    };
  }, [events, workspace.autoCatMisses, workspace.autoCatTotal]);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to App</span>
          </button>
          <div>
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              FinMate Founder Pilot Dashboard
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {metrics.totalUsers} pilot {metrics.totalUsers === 1 ? 'user' : 'users'} · {metrics.totalEvents} logged events
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => exportPilotEventsCsv(events)}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading pilot telemetry...</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Activation rate (target 60%)
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.activationRate}%
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SMS grant rate (Ver A vs B)
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.smsRateA}% vs {metrics.smsRateB}%
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                3+ opens/week (target 40%)
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.share3PlusOpens}%
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Trial rate ₹99 vs ₹149 (target 10%)
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {metrics.trialRate99}% vs {metrics.trialRate149}%
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-categorization accuracy (target 90%+)
              </p>
              <p className="font-mono text-2xl font-bold tabular-nums text-teal-600 dark:text-teal-400">
                {metrics.accuracy}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                SMS Permission Decline Reasons
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.declineChart}>
                    <XAxis dataKey="reason" tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0d9488" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Recent Event Stream
              </h2>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {events.slice(-20).reverse().map((e) => (
                  <div key={e.id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {e.eventType}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {e.timestampIso.slice(0, 19).replace('T', ' ')}
                    </span>
                  </div>
                ))}
                {events.length === 0 && (
                  <p className="py-6 text-center text-slate-500">No events logged yet.</p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
