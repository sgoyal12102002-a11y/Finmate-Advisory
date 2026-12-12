import { FinanceWorkspace, TransactionItem } from '../types/finance';

function daysAgoIso(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400_000);
  return d.toISOString().slice(0, 10);
}

function futureDateIso(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 86400_000);
  return d.toISOString().slice(0, 10);
}

export function createDefaultWorkspace(uid: string): FinanceWorkspace {
  return {
    uid,
    onboarded: false,
    onboardingVersion: Math.random() < 0.5 ? 'A' : 'B',
    smsAccessGranted: false,
    smsDeclineReason: '',
    monthlyAllowance: 12000,
    allowanceCreditDay: 1,
    fixedExpenses: 3500,
    otherIncome: 1500,
    incomeSources: ['Parental allowance'],
    goalName: 'Noise-Cancelling Headphones',
    goalTarget: 4500,
    goalSaved: 1500,
    goalTargetDate: futureDateIso(45),
    priceBucket: Math.random() < 0.5 ? 99 : 149,
    trialStarted: false,
    trialStartDate: '',
    dailyBannerEnabled: Math.random() < 0.5,
    dailyReminderEnabled: true,
    autoCatTotal: 14,
    autoCatMisses: 1,
  };
}

export function createDemoTransactions(uid: string): TransactionItem[] {
  const entries: Array<Omit<TransactionItem, 'id' | 'uid' | 'wasCorrected' | 'source'>> = [
    {
      amount: 145,
      type: 'debit',
      merchant: 'Zomato Order',
      vpa: 'zomato@icici',
      upiRef: '432198701',
      category: 'Food',
      date: daysAgoIso(0),
      rawAlert: 'Rs.145.00 debited from A/c XX1234 to VPA zomato@icici',
    },
    {
      amount: 45,
      type: 'debit',
      merchant: 'Metro Smart Card',
      vpa: 'dmrcmetro@sbi',
      upiRef: '432198688',
      category: 'Travel',
      date: daysAgoIso(0),
      rawAlert: 'A/c X4891 debited by Rs 45.00 transfer to dmrcmetro@sbi',
    },
    {
      amount: 60,
      type: 'debit',
      merchant: 'Hostel Night Canteen',
      vpa: 'hostelcanteen@okicici',
      upiRef: '432198640',
      category: 'Food',
      date: daysAgoIso(1),
    },
    {
      amount: 240,
      type: 'debit',
      merchant: 'Campus Xerox & Print',
      vpa: 'xeroxstationery@okhdfcbank',
      upiRef: '432198612',
      category: 'Academics',
      date: daysAgoIso(1),
    },
    {
      amount: 85,
      type: 'debit',
      merchant: 'Rapido Bike Ride',
      vpa: 'rapido@ybl',
      upiRef: '432198590',
      category: 'Travel',
      date: daysAgoIso(2),
    },
    {
      amount: 320,
      type: 'debit',
      merchant: 'Swiggy Instamart',
      vpa: 'swiggy@axisbank',
      upiRef: '432198534',
      category: 'Food',
      date: daysAgoIso(3),
    },
    {
      amount: 499,
      type: 'debit',
      merchant: 'Amazon Basics Desk Lamp',
      vpa: 'amazonpay@apl',
      upiRef: '432198477',
      category: 'Shopping',
      date: daysAgoIso(4),
    },
    {
      amount: 450,
      type: 'debit',
      merchant: 'Udemy Python Bootcamp',
      vpa: 'udemy@okaxis',
      upiRef: '432198410',
      category: 'Academics',
      date: daysAgoIso(5),
    },
    {
      amount: 70,
      type: 'debit',
      merchant: 'Chai Point',
      vpa: 'chaipoint@paytm',
      upiRef: '432198389',
      category: 'Food',
      date: daysAgoIso(5),
    },
    {
      amount: 160,
      type: 'debit',
      merchant: 'Ola Auto',
      vpa: 'olacabs@icici',
      upiRef: '432198301',
      category: 'Travel',
      date: daysAgoIso(6),
    },
    {
      amount: 650,
      type: 'debit',
      merchant: 'Flipkart College Backpack',
      vpa: 'flipkart@axisbank',
      upiRef: '432198225',
      category: 'Shopping',
      date: daysAgoIso(8),
    },
    {
      amount: 380,
      type: 'debit',
      merchant: 'Mess Extra Coupon',
      vpa: 'pgmess@sbi',
      upiRef: '432198140',
      category: 'Food',
      date: daysAgoIso(10),
    },
    {
      amount: 299,
      type: 'debit',
      merchant: 'Jio Prepaid Recharge',
      vpa: 'jiorecharge@icici',
      upiRef: '432198090',
      category: 'Others',
      date: daysAgoIso(12),
    },
    {
      amount: 550,
      type: 'debit',
      merchant: 'Data Structures Textbook',
      vpa: 'campusbooks@paytm',
      upiRef: '432198015',
      category: 'Academics',
      date: daysAgoIso(15),
    },
  ];

  return entries.map((e, idx) => ({
    ...e,
    id: `demo_tx_${idx + 1}_${Date.now()}`,
    uid,
    source: 'demo',
    wasCorrected: false,
  }));
}
