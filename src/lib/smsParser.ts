/**
 * Reusable Indian bank / UPI SMS alert parser & simulator.
 * Ignores OTPs and promotional messages by design.
 */

export type SmsParseOutcome =
  | {
      status: 'parsed';
      amount: number;
      type: 'debit' | 'credit';
      merchant: string;
      vpa: string;
      date: string; // YYYY-MM-DD
      upiRef: string;
    }
  | {
      status: 'ignored';
      reason: 'otp' | 'promo' | 'unrecognized';
      message: string;
    };

const OTP_REGEX =
  /\b(otp|one[\s-]?time[\s-]?password|verification\s+code|login\s+code|mpin|cvv|do\s+not\s+share)\b/i;

const PROMO_REGEX =
  /\b(pre-?approved\s+loan|personal\s+loan|instant\s+loan|apply\s+now|cashback\s+up\s*to|flat\s+\d+%\s+off|win\s+upto|special\s+offer|credit\s+card\s+limit|exclusive\s+deal|click\s+here)\b/i;

const AMOUNT_REGEX =
  /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i;

const DEBIT_REGEX = /\b(debited|spent|paid|sent|withdrawn|dr\.?)\b/i;
const CREDIT_REGEX = /\b(credited|received|deposited|refund|cr\.?)\b/i;

const VPA_REGEX =
  /(?:vpa|upi\s*id|to\s+vpa|from\s+vpa|to|at)\s*[:\-]?\s*([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+)/i;

const MERCHANT_FALLBACK_REGEX =
  /(?:to|at|towards|from|info[:\s]+)\s+([A-Za-z0-9 &._'-]{2,36}?)(?:\s+(?:on|via|ref|upi|\(upi|avl|bal|$))/i;

const UPI_REF_REGEX =
  /(?:upi\s*(?:ref|txn|id)?|ref(?:\s*no)?\.?)[\s:#-]*([0-9]{6,18})/i;

const DATE_REGEX =
  /\b(\d{1,2}[-/ ](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{1,2})[-/ ]\d{2,4}|\d{4}-\d{2}-\d{2})\b/i;

const MONTHS: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

function normalizeDateToIso(rawDate: string | undefined): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!rawDate) return today;
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  const parts = trimmed.split(/[-/ ]/);
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const monRaw = parts[1].toLowerCase();
    const month =
      monRaw in MONTHS
        ? MONTHS[monRaw]
        : Math.max(0, Math.min(11, parseInt(monRaw, 10) - 1));
    let year = parseInt(parts[2], 10);
    if (year < 100) year += 2000;
    if (
      Number.isFinite(day) &&
      Number.isFinite(month) &&
      Number.isFinite(year) &&
      day >= 1 &&
      day <= 31
    ) {
      const dt = new Date(Date.UTC(year, month, day));
      if (!Number.isNaN(dt.getTime())) {
        return dt.toISOString().slice(0, 10);
      }
    }
  }
  return today;
}

function cleanMerchantFromVpa(vpa: string): string {
  const handle = vpa.split('@')[0] || vpa;
  return handle
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

export function parseBankSms(rawSms: string): SmsParseOutcome {
  const text = rawSms.trim();
  if (!text) {
    return {
      status: 'ignored',
      reason: 'unrecognized',
      message: 'Empty SMS text.',
    };
  }

  if (OTP_REGEX.test(text)) {
    return {
      status: 'ignored',
      reason: 'otp',
      message: 'Ignored OTP / security alert for your privacy.',
    };
  }

  const isDebit = DEBIT_REGEX.test(text);
  const isCredit = CREDIT_REGEX.test(text);

  if (PROMO_REGEX.test(text) && !isDebit && !isCredit) {
    return {
      status: 'ignored',
      reason: 'promo',
      message: 'Ignored promotional message.',
    };
  }

  const amountMatch = text.match(AMOUNT_REGEX);
  if (!amountMatch || (!isDebit && !isCredit)) {
    return {
      status: 'ignored',
      reason: 'unrecognized',
      message: 'Not a recognized bank or UPI transaction alert.',
    };
  }

  const amount = Number(amountMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      status: 'ignored',
      reason: 'unrecognized',
      message: 'Could not extract a valid transaction amount.',
    };
  }

  const vpaMatch = text.match(VPA_REGEX);
  const vpa = vpaMatch ? vpaMatch[1].trim() : '';

  let merchant = '';
  if (vpa) {
    merchant = cleanMerchantFromVpa(vpa);
  } else {
    const mMatch = text.match(MERCHANT_FALLBACK_REGEX);
    merchant = mMatch ? mMatch[1].trim() : 'UPI Merchant';
  }
  if (!merchant) merchant = 'UPI Merchant';

  const refMatch = text.match(UPI_REF_REGEX);
  const upiRef = refMatch
    ? refMatch[1]
    : String(Math.floor(100000000 + Math.random() * 899999999));

  const dateMatch = text.match(DATE_REGEX);
  const date = normalizeDateToIso(dateMatch?.[1]);

  return {
    status: 'parsed',
    amount,
    type: isDebit ? 'debit' : 'credit',
    merchant: merchant.slice(0, 80),
    vpa: vpa.slice(0, 100),
    date,
    upiRef: upiRef.slice(0, 32),
  };
}

const SIMULATED_ALERTS: Array<{ bank: string; build: (dateStr: string, ref: string) => string }> = [
  {
    bank: 'HDFC',
    build: (d, ref) =>
      `Rs.145.00 debited from A/c XX1234 on ${d} to VPA zomato@icici (UPI Ref ${ref}). Not you? Call 18002586161`,
  },
  {
    bank: 'SBI',
    build: (d, ref) =>
      `Dear SBI User, your A/c X4891-debited by Rs 45.00 on ${d} transfer to dmrcmetro@sbi Ref No ${ref}.`,
  },
  {
    bank: 'ICICI',
    build: (d, ref) =>
      `ICICI Bank Acct XX902 debited for Rs 180.00 on ${d}; swiggy@axisbank credited. UPI:${ref}.`,
  },
  {
    bank: 'Axis',
    build: (d, ref) =>
      `INR 60.00 debited from Axis Bank A/c no. XX7712 on ${d} towards VPA hostelcanteen@okicici. UPI Ref: ${ref}`,
  },
  {
    bank: 'Kotak',
    build: (d, ref) =>
      `Sent Rs.320.00 from Kotak Bank AC X6104 to campusbooks@paytm on ${d}. UPI Ref ${ref}.`,
  },
  {
    bank: 'HDFC',
    build: (d, ref) =>
      `Rs.85.00 debited from A/c XX1234 on ${d} to VPA rapido@ybl (UPI Ref ${ref}).`,
  },
  {
    bank: 'ICICI',
    build: (d, ref) =>
      `ICICI Bank Acct XX902 debited for Rs 499.00 on ${d}; amazonpay@apl credited. UPI:${ref}.`,
  },
  {
    bank: 'SBI',
    build: (d, ref) =>
      `Dear SBI User, your A/c X4891-debited by Rs 240.00 on ${d} transfer to xeroxstationery@okhdfcbank Ref No ${ref}.`,
  },
  {
    bank: 'OTP',
    build: () =>
      `Your OTP is 482910 for UPI PIN reset on Google Pay. Do not share this one time password with anyone.`,
  },
  {
    bank: 'Promo',
    build: () =>
      `Congrats! Pre-approved loan up to Rs.50,000 with instant approval! Apply now for flat 20% off cashback.`,
  },
];

export function generateSimulatedBankSms(forceValidTransaction = false): string {
  const today = new Date();
  const dd = String(today.getDate()).padStart(2, '0');
  const monNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mon = monNames[today.getMonth()];
  const yy = String(today.getFullYear()).slice(-2);
  const dateStr = `${dd}-${mon}-${yy}`;
  const ref = String(Math.floor(400000000 + Math.random() * 599999999));

  const pool = forceValidTransaction
    ? SIMULATED_ALERTS.slice(0, 8)
    : SIMULATED_ALERTS;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return pick.build(dateStr, ref);
}
