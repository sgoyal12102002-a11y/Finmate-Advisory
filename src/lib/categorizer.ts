import { FinMateCategory } from '../types/finance';

const CATEGORY_KEYWORDS: Record<Exclude<FinMateCategory, 'Others'>, string[]> = {
  Food: [
    'zomato',
    'swiggy',
    'dominos',
    'canteen',
    'mess',
    'chai',
    'cafe',
    'coffee',
    'bakery',
    'biryani',
    'kfc',
    'mcdonald',
    'blinkit',
    'zepto',
    'instamart',
    'juice',
    'tiffin',
    'dhaba',
    'snack',
    'tea',
  ],
  Travel: [
    'uber',
    'ola',
    'rapido',
    'irctc',
    'metro',
    'dmrc',
    'bmtc',
    'redbus',
    'bus',
    'auto',
    'rickshaw',
    'petrol',
    'fuel',
    'train',
    'cab',
  ],
  Shopping: [
    'amazon',
    'flipkart',
    'myntra',
    'ajio',
    'nykaa',
    'meesho',
    'zudio',
    'decathlon',
    'croma',
    'reliance',
    'mall',
    'store',
  ],
  Academics: [
    'book',
    'books',
    'stationery',
    'course',
    'udemy',
    'coursera',
    'xerox',
    'print',
    'library',
    'exam',
    'tuition',
    'notebook',
    'unacademy',
    'college',
    'campusbooks',
  ],
};

export function autoCategorizeMerchant(merchant: string, vpa = ''): FinMateCategory {
  const haystack = `${merchant} ${vpa}`.toLowerCase();

  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS) as Array<
    [Exclude<FinMateCategory, 'Others'>, string[]]
  >) {
    for (const kw of keywords) {
      if (haystack.includes(kw)) {
        return category;
      }
    }
  }

  return 'Others';
}

export function computeCategorizationAccuracy(total: number, misses: number): number {
  if (total <= 0) return 100;
  const correct = Math.max(0, total - misses);
  return Math.max(0, Math.min(100, Math.round((correct / total) * 100)));
}
