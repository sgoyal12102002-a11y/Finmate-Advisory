/**
 * Formats an amount in Indian Rupees (INR) using the Indian numbering system
 * (e.g., ₹1,25,000 or ₹120.50).
 */
export function formatINR(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(abs);
  return safe < 0 ? `-₹${formatted}` : `₹${formatted}`;
}
