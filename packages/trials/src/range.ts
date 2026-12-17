/** The sums behind the report: how many people, and how far the truth may lie from what they did. */

/** How far out of a bell curve a share `p` lies. Acklam's approximation, good to nine places. */
export function quantile(p: number): number {
  const [a, b, c, d] = [
    [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
    [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572, 1],
    [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416, 1],
  ] as const;
  const sum = (k: readonly number[], x: number) => k.reduce((n, v) => n * x + v, 0);
  const tail = (q: number) => sum(c, q) / sum(d, q);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 0.97575) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  return (q * sum(a, q * q)) / sum(b, q * q);
}

export interface Range {
  readonly value: number;
  readonly low: number;
  readonly high: number;
}

/**
 * Answers come in a few at a time, and someone looks after each. A common interval is right for one look; looked at a
 * hundred times it finds something in pure luck far more often than it says. This one holds for every look at once.
 *
 * It is the asymptotic confidence sequence of Waudby-Smith, Arbour, Sinha, Kennedy and Ramdas (2021), on Robbins' normal
 * mixture. It asks that people are independent and that there are many, not that their answers follow a bell curve: each
 * person's difference lies between -1 and 1. How well it holds at the size we ask for is measured by scripts/plan.mjs.
 */
export function rangeFor({ alpha, power, base, gain }: { readonly alpha: number; readonly power: number; readonly base: number; readonly gain: number }): { readonly needed: number; readonly range: (gaps: readonly number[]) => Range } {
  const reachOf = (n: number, tuned: number) => Math.sqrt(((2 * (n * tuned + 1)) / (n * n * tuned)) * Math.log(Math.sqrt(n * tuned + 1) / alpha));
  // Where it is narrowest is a choice, made once and for the number of people the plan asks for.
  const tunedFor = (n: number) => (-2 * Math.log(alpha) + Math.log(1 - 2 * Math.log(alpha))) / n;
  // How far one person's difference strays, if their two answers have nothing to do with each other. If they have, it is less.
  const spread = Math.sqrt(base * (1 - base) + (base + gain) * (1 - base - gain));
  let needed = 100;
  while (gain < spread * (reachOf(needed, tunedFor(needed)) + quantile(power) / Math.sqrt(needed))) needed++;
  const tuned = tunedFor(needed);
  return {
    needed,
    range(gaps) {
      const n = gaps.length;
      const value = gaps.reduce((a, b) => a + b, 0) / n;
      const reach = Math.sqrt(gaps.reduce((sum, g) => sum + (g - value) ** 2, 0) / (n - 1)) * reachOf(n, tuned);
      return { value, low: value - reach, high: value + reach };
    },
  };
}
