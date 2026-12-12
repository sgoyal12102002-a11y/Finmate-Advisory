export type FinMateCategory =
  | 'Food'
  | 'Travel'
  | 'Shopping'
  | 'Academics'
  | 'Others';

export const FINMATE_CATEGORIES: FinMateCategory[] = [
  'Food',
  'Travel',
  'Shopping',
  'Academics',
  'Others',
];

export type OnboardingVersion = 'A' | 'B';
export type SmsDeclineReason = 'privacy' | 'dont_trust' | 'dont_need' | '';

export interface TransactionItem {
  id: string;
  uid: string;
  amount: number;
  type: 'debit' | 'credit';
  merchant: string;
  vpa: string;
  upiRef: string;
  category: FinMateCategory;
  date: string; // YYYY-MM-DD
  source: 'sms' | 'manual' | 'demo';
  rawAlert?: string;
  wasCorrected: boolean;
}

export interface FinanceWorkspace {
  uid: string;
  onboarded: boolean;
  onboardingVersion: OnboardingVersion;
  smsAccessGranted: boolean;
  smsDeclineReason: SmsDeclineReason;
  monthlyAllowance: number;
  allowanceCreditDay: number;
  fixedExpenses: number;
  otherIncome: number;
  incomeSources: string[];
  goalName: string;
  goalTarget: number;
  goalSaved: number;
  goalTargetDate: string;
  priceBucket: 99 | 149;
  trialStarted: boolean;
  trialStartDate: string;
  dailyBannerEnabled: boolean;
  dailyReminderEnabled: boolean;
  autoCatTotal: number;
  autoCatMisses: number;
}

export type PilotEventType =
  | 'sign_up'
  | 'onboarding_version'
  | 'sms_permission_granted'
  | 'sms_permission_declined'
  | 'first_transaction_tracked'
  | 'app_open'
  | 'category_corrected'
  | 'goal_created'
  | 'paywall_viewed'
  | 'trial_started';

export interface PilotEvent {
  id: string;
  userId: string;
  eventType: PilotEventType;
  onboardingVersion?: OnboardingVersion;
  declineReason?: SmsDeclineReason;
  priceShown?: 99 | 149;
  accuracyPercent?: number;
  timestampIso: string;
}

export interface BudgetSummary {
  totalPool: number;
  spentSoFar: number;
  remainingPool: number;
  daysLeft: number;
  safeToSpendToday: number;
  todaySpend: number;
  status: 'on_track' | 'slightly_over' | 'overspending';
  statusLabel: string;
  progressPercent: number;
  forecastLine: string;
}
