import React, { useState } from 'react';
import { BarChart2, LogOut, Moon, RotateCcw, Sun, Trash2 } from 'lucide-react';
import { ThemeMode } from '../../hooks/useTheme';
import { FinanceWorkspace } from '../../types/finance';

interface SettingsViewProps {
  userName: string;
  userEmail: string;
  photoURL?: string | null;
  workspace: FinanceWorkspace;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateSettings: (updates: Partial<FinanceWorkspace>) => Promise<void>;
  onResetDemo: () => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  onOpenFounder: () => void;
  onLogout: () => Promise<void>;
}

export function SettingsView({
  userName,
  userEmail,
  photoURL,
  workspace,
  theme,
  onToggleTheme,
  onUpdateSettings,
  onResetDemo,
  onDeleteAllData,
  onOpenFounder,
  onLogout,
}: SettingsViewProps) {
  const [allowance, setAllowance] = useState(String(workspace.monthlyAllowance));
  const [creditDay, setCreditDay] = useState(String(workspace.allowanceCreditDay));
  const [fixedExpenses, setFixedExpenses] = useState(String(workspace.fixedExpenses));
  const [otherIncome, setOtherIncome] = useState(String(workspace.otherIncome));
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const initials = userName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({
        monthlyAllowance: Math.max(0, Number(allowance) || 0),
        allowanceCreditDay: Math.max(1, Math.min(31, Math.round(Number(creditDay) || 1))),
        fixedExpenses: Math.max(0, Number(fixedExpenses) || 0),
        otherIncome: Math.max(0, Number(otherIncome) || 0),
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* User Profile & Logout */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {photoURL ? (
            <img
              src={photoURL}
              alt={userName}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-teal-600 text-white text-sm font-bold flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-slate-900 dark:text-white truncate">
              {userName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {userEmail}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void onLogout()}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Logout</span>
        </button>
      </section>

      {/* Budget & Dates */}
      <form
        onSubmit={handleSaveBudget}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Allowance &amp; Fixed Expenses
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Monthly allowance (₹)
            </label>
            <input
              type="number"
              min={0}
              value={allowance}
              onChange={(e) => setAllowance(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Credit day (1–31)
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={creditDay}
              onChange={(e) => setCreditDay(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Fixed rent / mess (₹)
            </label>
            <input
              type="number"
              min={0}
              value={fixedExpenses}
              onChange={(e) => setFixedExpenses(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Other income (₹)
            </label>
            <input
              type="number"
              min={0}
              value={otherIncome}
              onChange={(e) => setOtherIncome(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[44px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition-colors"
        >
          {savedToast ? 'Saved!' : saving ? 'Saving...' : 'Save Budget Settings'}
        </button>
      </form>

      {/* Preferences */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">Appearance</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {theme === 'dark' ? 'Dark mode enabled' : 'Light mode enabled'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              SMS Alert Auto-Tracker
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Reads bank/UPI transaction alerts only
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void onUpdateSettings({ smsAccessGranted: !workspace.smsAccessGranted })
            }
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium ${
              workspace.smsAccessGranted
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {workspace.smsAccessGranted ? 'Enabled' : 'Disabled'}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Daily check-in reminder
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              30-second evening prompt
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void onUpdateSettings({
                dailyReminderEnabled: !workspace.dailyReminderEnabled,
              })
            }
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium ${
              workspace.dailyReminderEnabled
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {workspace.dailyReminderEnabled ? 'On' : 'Off'}
          </button>
        </div>

        <div className="p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Daily Safe-to-Spend Banner (A/B Flag)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Shows Today&apos;s safe-to-spend banner on Home
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              void onUpdateSettings({
                dailyBannerEnabled: !workspace.dailyBannerEnabled,
              })
            }
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium ${
              workspace.dailyBannerEnabled
                ? 'bg-teal-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {workspace.dailyBannerEnabled ? 'Shown' : 'Hidden'}
          </button>
        </div>
      </section>

      {/* Data Controls & Founder Dashboard */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <button
          type="button"
          onClick={onOpenFounder}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <BarChart2 className="w-4 h-4 text-teal-600" />
          <span>Open Founder Pilot Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => void onResetDemo()}
          className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Demo Data</span>
        </button>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/70 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete My Data</span>
          </button>
        ) : (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3.5 space-y-2.5">
            <p className="text-xs text-rose-800 dark:text-rose-200">
              This removes all your saved transactions, budget settings, and pilot events.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  void onDeleteAllData();
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-medium"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </section>

      <p className="text-center text-xs text-slate-500 dark:text-slate-400 px-2">
        FinMate reads only transaction alerts. Your data stays private. No loan offers, ever.
      </p>
    </div>
  );
}
