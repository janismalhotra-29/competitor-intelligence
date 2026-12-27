export interface ExtractedPlan {
  name: string;
  price: string;
  period?: string | null;
  features?: string[] | null;
}

const MOST_PLANS = 5;

// Only amounts with a currency (such as $29, ₹999 or €49) and plans that are called free
const PRICE =
  /(?:(Free|Starter|Basic|Standard|Pro(?:fessional)?|Team|Business|Enterprise|Growth|Scale)\s*(?:Plan|Tier)?\s*(?:[:\-–]|is|at|for|from|starts at)?\s*)?(?:(\$|₹|€|£|Rs\.?)\s*(\d+(?:,\d{3})*(?:\.\d{2})?)|(Free\s+Plan|Free\s+Tier))\s*(?:\/|\s*per\s*)?(month|mo|year|yr|user|seat)?/gi;

function periodOf(unit?: string): string {
  if (!unit) return 'monthly';
  if (/^y/i.test(unit)) return 'yearly';
  return /user|seat/i.test(unit) ? 'per user/month' : 'monthly';
}

/** Finds prices without AI. Reports only what the text says, and each plan once. */
export function findPlansInText(text: string): ExtractedPlan[] {
  const plans = new Map<string, ExtractedPlan>();
  for (const [, knownName, currency, amount, freePlan, unit] of text.matchAll(PRICE)) {
    if (!amount && !freePlan) continue;
    const name = knownName?.trim() || (freePlan ? 'Free Tier' : 'Standard');
    const key = name.toLowerCase();
    if (!plans.has(key))
      plans.set(key, { name, price: freePlan ? '$0' : `${currency || '$'}${amount}`, period: periodOf(unit) });
  }
  return [...plans.values()].slice(0, MOST_PLANS);
}
