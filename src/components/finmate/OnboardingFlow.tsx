import { useState } from 'react';
import { ArrowRight, Check, Lock, MessageSquare, Shield, Wallet } from 'lucide-react';
import { formatINR } from '../../lib/currency';
import { FinanceWorkspace, SmsDeclineReason } from '../../types/finance';

interface OnboardingFlowProps {
  workspace: FinanceWorkspace;
  onComplete: (
    updated: Partial<FinanceWorkspace>,
    smsGranted: boolean,
    declineReason?: SmsDeclineReason,
  ) => Promise<void>;
}

const INCOME_OPTIONS = ['Parental allowance', 'Part-time work', 'Scholarship', 'Freelance'];

export function OnboardingFlow({ workspace, onComplete }: OnboardingFlowProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [allowance, setAllowance] = useState(String(workspace.monthlyAllowance || 12000));
  const [creditDay, setCreditDay] = useState(String(workspace.allowanceCreditDay || 1));
  const [fixedExpenses, setFixedExpenses] = useState(String(workspace.fixedExpenses || 3500));
  const [otherIncome, setOtherIncome] = useState(String(workspace.otherIncome || 0));
  const [incomeSources, setIncomeSources] = useState<string[]>(
    workspace.incomeSources.length > 0 ? workspace.incomeSources : ['Parental allowance'],
  );
  const [showDeclineReasons, setShowDeclineReasons] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggleSource = (src: string) => {
    setIncomeSources((prev) =>
      prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src].slice(0, 5),
    );
  };

  const finishOnboarding = async (
    smsGranted: boolean,
    declineReason: SmsDeclineReason = '',
  ) => {
    setSaving(true);
    try {
      await onComplete(
        {
          onboarded: true,
          smsAccessGranted: smsGranted,
          smsDeclineReason: declineReason,
          monthlyAllowance: Math.max(0, Number(allowance) || 10000),
          allowanceCreditDay: Math.max(1, Math.min(31, Math.round(Number(creditDay) || 1))),
          fixedExpenses: Math.max(0, Number(fixedExpenses) || 0),
          otherIncome: Math.max(0, Number(otherIncome) || 0),
          incomeSources,
        },
        smsGranted,
        declineReason,
      );
    } finally {
      setSaving(false);
    }
  };

  const safePoolPreview = Math.max(
    0,
    (Number(allowance) || 0) + (Number(otherIncome) || 0) - (Number(fixedExpenses) || 0),
  );

  return (
    <div className="max-w-lg mx-auto px-4 py-8">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>Step {step} of 3</span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-1.5 w-6 rounded-full ${
                  n <= step ? 'bg-teal-600' : 'bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-6">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400">
              <Wallet className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white [text-wrap:balance]">
                Never run out of money before month-end.
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                FinMate turns your UPI alerts into one calm daily number—so you always know what is safe to spend on food, travel, and campus life today.
              </p>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-teal-600 shrink-0" />
                <span>Zero spreadsheets or manual entry</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-teal-600 shrink-0" />
                <span>30-second daily check-in</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="w-4 h-4 text-teal-600 shrink-0" />
                <span>No loan offers or credit pitches, ever</span>
              </li>
            </ul>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium text-sm transition-colors"
            >
              <span>Set Up My Allowance</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Your monthly budget
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Takes 20 seconds. You can edit this anytime in Settings.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="ob-allowance" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Monthly allowance (₹)
                </label>
                <input
                  id="ob-allowance"
                  type="number"
                  min={0}
                  value={allowance}
                  onChange={(e) => setAllowance(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ob-day" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Credit day (1–31)
                </label>
                <input
                  id="ob-day"
                  type="number"
                  min={1}
                  max={31}
                  value={creditDay}
                  onChange={(e) => setCreditDay(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ob-fixed" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Fixed hostel / mess / rent (₹)
                </label>
                <input
                  id="ob-fixed"
                  type="number"
                  min={0}
                  value={fixedExpenses}
                  onChange={(e) => setFixedExpenses(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ob-other" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Other monthly income (₹)
                </label>
                <input
                  id="ob-other"
                  type="number"
                  min={0}
                  value={otherIncome}
                  onChange={(e) => setOtherIncome(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                Income sources (optional)
              </span>
              <div className="flex flex-wrap gap-2">
                {INCOME_OPTIONS.map((opt) => {
                  const selected = incomeSources.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleSource(opt)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-500 text-teal-800 dark:text-teal-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
              <span>Discretionary pool after fixed bills:</span>
              <span className="font-mono font-semibold text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                {formatINR(safePoolPreview)}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium text-sm transition-colors"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            {workspace.onboardingVersion === 'A' ? (
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <Lock className="w-5 h-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Zero-effort UPI tracking, privately
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  FinMate reads only bank/UPI transaction alerts. OTPs and personal messages are ignored.
                </p>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>No bank login or password ever requested</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span>OTPs and promotional messages are filtered out automatically</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-900 flex items-center justify-center text-teal-600 dark:text-teal-400">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Enable transaction alert tracking
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  FinMate reads only bank/UPI transaction alerts. OTPs and personal messages are ignored.
                </p>
              </div>
            )}

            {!showDeclineReasons ? (
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void finishOnboarding(true)}
                  className="w-full min-h-[46px] rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium text-sm transition-colors"
                >
                  {saving ? 'Finishing setup...' : 'Allow SMS Access'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowDeclineReasons(true)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-sm transition-colors"
                >
                  Enter manually instead
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Quick optional check—why skip SMS alerts?
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { id: 'privacy' as const, label: 'Privacy concern' },
                    { id: 'dont_trust' as const, label: "Don't trust SMS reading yet" },
                    { id: 'dont_need' as const, label: "Don't need it — I prefer manual entry" },
                  ].map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      disabled={saving}
                      onClick={() => void finishOnboarding(false, r.id)}
                      className="w-full min-h-[44px] px-4 text-left text-sm rounded-xl border border-slate-200 dark:border-slate-700 hover:border-teal-500 hover:bg-teal-50/40 dark:hover:bg-teal-950/30 transition-colors"
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
