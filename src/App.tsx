import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlaskConical,
  Home,
  Loader2,
  LogOut,
  Moon,
  PieChart as PieChartIcon,
  Settings as SettingsIcon,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useTheme } from './hooks/useTheme';
import { logPilotEvent } from './lib/analyticsLogger';
import { computeBudgetSummary } from './lib/budgetCalculator';
import {
  autoCategorizeMerchant,
  computeCategorizationAccuracy,
} from './lib/categorizer';
import { parseBankSms } from './lib/smsParser';
import {
  addUserTransaction,
  deleteAllUserData,
  loadUserFinanceState,
  resetUserDemoData,
  saveWorkspaceState,
  updateTransactionCategory,
} from './lib/finmateStore';
import {
  FinMateCategory,
  FinanceWorkspace,
  SmsDeclineReason,
  TransactionItem,
} from './types/finance';
import { AnalyticsLab } from './components/analytics-lab/AnalyticsLab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FounderDashboard } from './components/finmate/FounderDashboard';
import { GoalAndPremiumView } from './components/finmate/GoalAndPremiumView';
import { HomeDashboard } from './components/finmate/HomeDashboard';
import { InsightsView } from './components/finmate/InsightsView';
import { OnboardingFlow } from './components/finmate/OnboardingFlow';
import { SettingsView } from './components/finmate/SettingsView';
import { LoginScreen } from './components/LoginScreen';

type MainTab = 'home' | 'insights' | 'goal' | 'analytics_lab' | 'settings';

const ADMIN_EMAIL = 'sgoyal12102002@gmail.com';

const BOTTOM_TABS: Array<{
  id: MainTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'insights', label: 'Insights', icon: PieChartIcon },
  { id: 'goal', label: 'Goal', icon: Target },
  { id: 'analytics_lab', label: 'Analytics Lab', icon: FlaskConical },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

function AuthenticatedFinMate() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const uid = user!.uid;
  const canSyncFirestore = Boolean(user?.emailVerified && user?.email);
  const isAdminUser =
    Boolean(user?.emailVerified) &&
    user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [showFounder, setShowFounder] = useState<boolean>(
    () => typeof window !== 'undefined' && window.location.pathname === '/founder',
  );
  const [loadingState, setLoadingState] = useState(true);
  const [workspace, setWorkspace] = useState<FinanceWorkspace | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [labResetNonce, setLabResetNonce] = useState(0);

  const paywallLoggedRef = useRef(false);
  const longPressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoadingState(true);
      try {
        const loaded = await loadUserFinanceState(uid, canSyncFirestore);
        if (!active) return;
        setWorkspace(loaded.workspace);
        setTransactions(loaded.transactions);

        // Log app open and onboarding/sign-up events for new users
        void logPilotEvent({
          userId: uid,
          canSyncFirestore,
          eventType: 'app_open',
        });

        if (loaded.isNewUser) {
          void logPilotEvent({
            userId: uid,
            canSyncFirestore,
            eventType: 'sign_up',
          });
          void logPilotEvent({
            userId: uid,
            canSyncFirestore,
            eventType: 'onboarding_version',
            onboardingVersion: loaded.workspace.onboardingVersion,
          });
        }
      } catch (err) {
        console.error('Failed to load FinMate workspace from Firestore, falling back to local state:', err);
        try {
          const localLoaded = await loadUserFinanceState(uid, false);
          if (!active) return;
          setWorkspace(localLoaded.workspace);
          setTransactions(localLoaded.transactions);
        } catch (localErr) {
          console.error('Failed to load local FinMate workspace:', localErr);
        }
      } finally {
        if (active) setLoadingState(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [uid, canSyncFirestore]);

  const handleLogout = useCallback(async () => {
    await logout(() => {
      setWorkspace(null);
      setTransactions([]);
      setLabResetNonce((n) => n + 1);
      setActiveTab('home');
      setShowFounder(false);
      paywallLoggedRef.current = false;
      if (typeof window !== 'undefined' && window.location.pathname === '/founder') {
        window.history.replaceState({}, '', '/');
      }
    });
  }, [logout]);

  const handleCompleteOnboarding = async (
    updates: Partial<FinanceWorkspace>,
    smsGranted: boolean,
    declineReason: SmsDeclineReason = '',
  ) => {
    if (!workspace) return;
    const nextWs: FinanceWorkspace = { ...workspace, ...updates, onboarded: true };
    setWorkspace(nextWs);
    await saveWorkspaceState(uid, nextWs, canSyncFirestore);

    if (smsGranted) {
      void logPilotEvent({
        userId: uid,
        canSyncFirestore,
        eventType: 'sms_permission_granted',
        onboardingVersion: nextWs.onboardingVersion,
      });
    } else {
      void logPilotEvent({
        userId: uid,
        canSyncFirestore,
        eventType: 'sms_permission_declined',
        onboardingVersion: nextWs.onboardingVersion,
        declineReason,
      });
    }
  };

  const handleAddParsedSmsTransaction = async (rawSms: string) => {
    if (!workspace) {
      return { accepted: false, message: 'Workspace is still loading.' };
    }

    const parsed = parseBankSms(rawSms);
    if (parsed.status === 'ignored') {
      return { accepted: false, message: parsed.message };
    }

    const category = autoCategorizeMerchant(parsed.merchant, parsed.vpa);
    const txId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newTx: TransactionItem = {
      id: txId,
      uid,
      amount: parsed.amount,
      type: parsed.type,
      merchant: parsed.merchant,
      vpa: parsed.vpa,
      upiRef: parsed.upiRef,
      category,
      date: parsed.date,
      source: 'sms',
      rawAlert: rawSms.slice(0, 400),
      wasCorrected: false,
    };

    const hadTrackedBefore = transactions.some((t) => t.source !== 'demo');
    const nextTxs = [newTx, ...transactions];
    const nextWs: FinanceWorkspace = {
      ...workspace,
      autoCatTotal: workspace.autoCatTotal + 1,
    };

    setTransactions(nextTxs);
    setWorkspace(nextWs);

    await addUserTransaction(uid, newTx, nextTxs, nextWs, canSyncFirestore);
    await saveWorkspaceState(uid, nextWs, canSyncFirestore);

    if (!hadTrackedBefore) {
      void logPilotEvent({
        userId: uid,
        canSyncFirestore,
        eventType: 'first_transaction_tracked',
      });
    }

    return {
      accepted: true,
      tx: newTx,
      message: `Tracked ₹${parsed.amount.toLocaleString('en-IN')} at ${parsed.merchant} → ${category}.`,
    };
  };

  const handleAddManualTransaction = async (input: {
    amount: number;
    merchant: string;
    category: FinMateCategory;
    date: string;
  }) => {
    if (!workspace) return;
    const txId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const newTx: TransactionItem = {
      id: txId,
      uid,
      amount: input.amount,
      type: 'debit',
      merchant: input.merchant.slice(0, 120),
      vpa: '',
      upiRef: String(Math.floor(100000000 + Math.random() * 899999999)),
      category: input.category,
      date: input.date,
      source: 'manual',
      wasCorrected: false,
    };

    const hadTrackedBefore = transactions.some((t) => t.source !== 'demo');
    const nextTxs = [newTx, ...transactions];
    setTransactions(nextTxs);
    await addUserTransaction(uid, newTx, nextTxs, workspace, canSyncFirestore);

    if (!hadTrackedBefore) {
      void logPilotEvent({
        userId: uid,
        canSyncFirestore,
        eventType: 'first_transaction_tracked',
      });
    }
  };

  const handleCorrectCategory = async (
    txId: string,
    nextCategory: FinMateCategory,
  ) => {
    if (!workspace) return;
    const targetTx = transactions.find((t) => t.id === txId);
    if (!targetTx || targetTx.category === nextCategory) return;

    const nextTxs = transactions.map((t) =>
      t.id === txId ? { ...t, category: nextCategory, wasCorrected: true } : t,
    );
    // Increment miss counter only on first correction for a given transaction
    const nextMisses = targetTx.wasCorrected
      ? workspace.autoCatMisses
      : workspace.autoCatMisses + 1;
    const nextTotal = Math.max(workspace.autoCatTotal, nextTxs.length);
    const nextWs: FinanceWorkspace = {
      ...workspace,
      autoCatTotal: nextTotal,
      autoCatMisses: nextMisses,
    };

    setTransactions(nextTxs);
    setWorkspace(nextWs);

    await updateTransactionCategory(
      uid,
      txId,
      nextCategory,
      nextTxs,
      nextWs,
      canSyncFirestore,
    );
    await saveWorkspaceState(uid, nextWs, canSyncFirestore);

    void logPilotEvent({
      userId: uid,
      canSyncFirestore,
      eventType: 'category_corrected',
      accuracyPercent: computeCategorizationAccuracy(nextTotal, nextMisses),
    });
  };

  const handleUpdateWorkspace = async (
    updates: Partial<FinanceWorkspace>,
    isGoalCreatedEvent = false,
  ) => {
    if (!workspace) return;
    const nextWs: FinanceWorkspace = { ...workspace, ...updates };
    setWorkspace(nextWs);
    await saveWorkspaceState(uid, nextWs, canSyncFirestore);

    if (isGoalCreatedEvent) {
      void logPilotEvent({
        userId: uid,
        canSyncFirestore,
        eventType: 'goal_created',
      });
    }
  };

  const handlePaywallViewed = useCallback(() => {
    if (!workspace || paywallLoggedRef.current) return;
    paywallLoggedRef.current = true;
    void logPilotEvent({
      userId: uid,
      canSyncFirestore,
      eventType: 'paywall_viewed',
      priceShown: workspace.priceBucket,
    });
  }, [workspace, uid, canSyncFirestore]);

  const handleStartTrial = async () => {
    if (!workspace || workspace.trialStarted) return;
    const nextWs: FinanceWorkspace = {
      ...workspace,
      trialStarted: true,
      trialStartDate: new Date().toISOString().slice(0, 10),
    };
    setWorkspace(nextWs);
    await saveWorkspaceState(uid, nextWs, canSyncFirestore);

    void logPilotEvent({
      userId: uid,
      canSyncFirestore,
      eventType: 'trial_started',
      priceShown: workspace.priceBucket,
    });
  };

  const handleResetDemo = async () => {
    if (!workspace) return;
    const fresh = await resetUserDemoData(uid, workspace, canSyncFirestore);
    setWorkspace(fresh.workspace);
    setTransactions(fresh.transactions);
    setActiveTab('home');
  };

  const handleDeleteAllData = async () => {
    const cleared = await deleteAllUserData(uid, canSyncFirestore);
    setWorkspace(cleared.workspace);
    setTransactions(cleared.transactions);
    setLabResetNonce((n) => n + 1);
    setActiveTab('home');
  };

  const startLogoLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      setShowFounder(true);
    }, 650);
  };

  const cancelLogoLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  if (loadingState || !workspace) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          <span>Loading your FinMate workspace...</span>
        </div>
      </div>
    );
  }

  if (showFounder) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-12">
        <FounderDashboard
          userId={uid}
          isAdminUser={isAdminUser}
          canSyncFirestore={canSyncFirestore}
          workspace={workspace}
          onBack={() => {
            setShowFounder(false);
            if (window.location.pathname === '/founder') {
              window.history.replaceState({}, '', '/');
            }
          }}
        />
      </div>
    );
  }

  const budgetSummary = computeBudgetSummary(workspace, transactions);
  const displayName = user?.displayName || user?.email?.split('@')[0] || 'Student';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      {/* Compact Part A Header (hidden inside Analytics Lab since Analytics Lab has its own full-width header) */}
      {activeTab !== 'analytics_lab' && (
        <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
          <div className="max-w-xl mx-auto h-full px-4 flex items-center justify-between gap-4">
            <button
              type="button"
              onPointerDown={startLogoLongPress}
              onPointerUp={cancelLogoLongPress}
              onPointerLeave={cancelLogoLongPress}
              onPointerCancel={cancelLogoLongPress}
              title="Long-press logo for Founder Dashboard"
              className="flex items-center gap-2.5 text-left select-none whitespace-nowrap shrink-0"
            >
              <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center">
                <Wallet className="w-4 h-4" />
              </div>
              <span className="font-display text-base font-bold tracking-tight">
                FinMate
              </span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                Hi, {displayName.split(' ')[0]}
              </span>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Logout"
                className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1">
        <ErrorBoundary>
          {activeTab === 'analytics_lab' ? (
            /* Full-width desktop layout for Part B Analytics Lab */
            <AnalyticsLab
              theme={theme}
              onToggleTheme={toggleTheme}
              onLogout={handleLogout}
              resetNonce={labResetNonce}
            />
          ) : !workspace.onboarded ? (
            <OnboardingFlow
              workspace={workspace}
              onComplete={handleCompleteOnboarding}
            />
          ) : (
            <div className="max-w-xl mx-auto px-4 py-5">
              {activeTab === 'home' && (
                <HomeDashboard
                  workspace={workspace}
                  transactions={transactions}
                  onAddParsedSmsTransaction={handleAddParsedSmsTransaction}
                  onAddManualTransaction={handleAddManualTransaction}
                  onCorrectCategory={handleCorrectCategory}
                  onOpenSettings={() => setActiveTab('settings')}
                />
              )}

              {activeTab === 'insights' && (
                <InsightsView workspace={workspace} transactions={transactions} />
              )}

              {activeTab === 'goal' && (
                <GoalAndPremiumView
                  workspace={workspace}
                  remainingPool={budgetSummary.remainingPool}
                  onUpdateGoal={handleUpdateWorkspace}
                  onPaywallViewed={handlePaywallViewed}
                  onStartTrial={handleStartTrial}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  userName={displayName}
                  userEmail={user?.email || ''}
                  photoURL={user?.photoURL}
                  workspace={workspace}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  onUpdateSettings={(u) => handleUpdateWorkspace(u, false)}
                  onResetDemo={handleResetDemo}
                  onDeleteAllData={handleDeleteAllData}
                  onOpenFounder={() => setShowFounder(true)}
                  onLogout={handleLogout}
                />
              )}
            </div>
          )}
        </ErrorBoundary>
      </main>

      {/* Fixed Bottom Tab Bar */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md pb-safe"
      >
        <div className="max-w-2xl mx-auto grid grid-cols-5 items-center h-16">
          {BOTTOM_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10px] sm:text-[11px] font-medium tracking-tight whitespace-nowrap">
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

function AuthGate() {
  const { user, authReady } = useAuth();
  const { theme, toggleTheme } = useTheme();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          <span>Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen theme={theme} onToggleTheme={toggleTheme} />;
  }

  return <AuthenticatedFinMate />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </ErrorBoundary>
  );
}
