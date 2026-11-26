/**
 * Pure statistical & numerical helper functions.
 * No UI dependencies, deterministic, and edge-case safe.
 */

const Z_95 = 1.959963984540054;

/**
 * Wilson score confidence interval for a binomial proportion.
 */
export function wilsonConfidenceInterval(
  successes: number,
  trials: number,
  z: number = Z_95,
): [number, number] {
  if (trials <= 0) return [0, 1];
  const p = Math.max(0, Math.min(1, successes / trials));
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const halfWidth =
    (z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials)) / denom;
  return [
    Math.max(0, Number((center - halfWidth).toFixed(6))),
    Math.min(1, Number((center + halfWidth).toFixed(6))),
  ];
}

/**
 * Lanczos approximation for ln(Gamma(x)) for x > 0.
 */
function logGamma(x: number): number {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953,
  ];
  let y = x;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

/**
 * Series representation for regularized lower incomplete gamma P(a, x).
 */
function lowerGammaPSeries(a: number, x: number): number {
  const gln = logGamma(a);
  if (x <= 0) return 0;
  let ap = a;
  let sum = 1 / a;
  let del = sum;
  for (let n = 1; n <= 200; n++) {
    ap += 1;
    del *= x / ap;
    sum += del;
    if (Math.abs(del) < Math.abs(sum) * 1e-12) {
      return sum * Math.exp(-x + a * Math.log(x) - gln);
    }
  }
  return sum * Math.exp(-x + a * Math.log(x) - gln);
}

/**
 * Continued fraction representation for regularized upper incomplete gamma Q(a, x).
 */
function upperGammaQCF(a: number, x: number): number {
  const gln = logGamma(a);
  const fpmin = 1e-30;
  let b = x + 1 - a;
  let c = 1 / fpmin;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < fpmin) d = fpmin;
    c = b + an / c;
    if (Math.abs(c) < fpmin) c = fpmin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-12) break;
  }
  return Math.exp(-x + a * Math.log(x) - gln) * h;
}

/**
 * Upper tail chi-square p-value P(X >= chiSq | df).
 */
export function chiSquarePValue(chiSq: number, df: number): number {
  if (df <= 0 || !Number.isFinite(chiSq) || chiSq < 0) return 1;
  if (chiSq === 0) return 1;
  const a = df / 2;
  const x = chiSq / 2;
  const p = x < a + 1 ? 1 - lowerGammaPSeries(a, x) : upperGammaQCF(a, x);
  return Math.max(0, Math.min(1, p));
}

/**
 * Standard normal two-sided p-value approximation.
 */
export function normalTwoTailedPValue(z: number): number {
  const absZ = Math.abs(z);
  const t = 1 / (1 + 0.2316419 * absZ);
  const d = 0.3989422804014327 * Math.exp((-absZ * absZ) / 2);
  const prob =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.max(0, Math.min(1, 2 * prob));
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  let sq = 0;
  for (const v of values) {
    const diff = v - avg;
    sq += diff * diff;
  }
  return Math.sqrt(sq / (values.length - 1));
}
