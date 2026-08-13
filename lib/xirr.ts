// XIRR calculator — no external dependency.
//
// Given a set of dated cashflows (negative = money out, positive = money in),
// solves for the annualized rate `r` such that the net present value of all
// cashflows (discounted using Actual/365 day-counting from the first
// cashflow's date) is zero. Returns the rate as a percentage (e.g. 9.8 for
// 9.8%), or null if it can't be computed / doesn't converge.

export interface Cashflow {
  date: string; // ISO date string
  amount: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function daysBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / MS_PER_DAY;
}

/** Net present value of a set of cashflows given an annualized rate `r`,
 * discounted from t0 (the anchor date, typically the first cashflow date). */
export function npv(rate: number, cashflows: Cashflow[], t0: Date): number {
  return cashflows.reduce((sum, cf) => {
    const t = daysBetween(t0, new Date(cf.date)) / 365;
    return sum + cf.amount / Math.pow(1 + rate, t);
  }, 0);
}

/** Derivative of npv() with respect to rate — used by Newton-Raphson. */
function npvDerivative(rate: number, cashflows: Cashflow[], t0: Date): number {
  return cashflows.reduce((sum, cf) => {
    const t = daysBetween(t0, new Date(cf.date)) / 365;
    if (t === 0) return sum;
    return sum - (t * cf.amount) / Math.pow(1 + rate, t + 1);
  }, 0);
}

/**
 * Computes the annualized XIRR (%) for a list of dated cashflows using
 * Newton-Raphson, falling back to bisection if Newton-Raphson fails to
 * converge. Returns null if there are fewer than 2 cashflows, no sign
 * change (can't have an IRR without both an inflow and an outflow), or if
 * neither method converges.
 */
export function xirr(cashflows: { date: string; amount: number }[]): number | null {
  if (!cashflows || cashflows.length < 2) return null;

  const hasPositive = cashflows.some((cf) => cf.amount > 0);
  const hasNegative = cashflows.some((cf) => cf.amount < 0);
  if (!hasPositive || !hasNegative) return null;

  const sorted = [...cashflows].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const t0 = new Date(sorted[0].date);

  // --- Newton-Raphson ---
  let rate = 0.1; // initial guess: 10%
  const maxIterations = 100;
  const tolerance = 1e-7;
  let converged = false;

  for (let i = 0; i < maxIterations; i++) {
    const value = npv(rate, sorted, t0);
    const deriv = npvDerivative(rate, sorted, t0);
    if (Math.abs(deriv) < 1e-12) break; // avoid divide-by-zero, fall through to bisection
    const nextRate = rate - value / deriv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.999999) {
      break; // diverged into an invalid rate, fall through to bisection
    }
    if (Math.abs(nextRate - rate) < tolerance) {
      rate = nextRate;
      converged = true;
      break;
    }
    rate = nextRate;
  }

  if (converged && Number.isFinite(rate)) {
    return rate * 100;
  }

  // --- Bisection fallback ---
  // Search for a bracket [lo, hi] where npv changes sign.
  let lo = -0.99;
  let hi = 10; // 1000% — generous upper bound
  let npvLo = npv(lo, sorted, t0);
  let npvHi = npv(hi, sorted, t0);

  if (npvLo === 0) return lo * 100;
  if (npvHi === 0) return hi * 100;
  if (Math.sign(npvLo) === Math.sign(npvHi)) {
    // Try to find a bracket by scanning a range of rates.
    let found = false;
    const steps = 200;
    let prevRate = lo;
    let prevValue = npvLo;
    for (let i = 1; i <= steps; i++) {
      const candidate = lo + ((hi - lo) * i) / steps;
      const value = npv(candidate, sorted, t0);
      if (Math.sign(value) !== Math.sign(prevValue)) {
        lo = prevRate;
        hi = candidate;
        npvLo = prevValue;
        npvHi = value;
        found = true;
        break;
      }
      prevRate = candidate;
      prevValue = value;
    }
    if (!found) return null;
  }

  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const value = npv(mid, sorted, t0);
    if (Math.abs(value) < 1e-6) {
      return mid * 100;
    }
    if (Math.sign(value) === Math.sign(npvLo)) {
      lo = mid;
      npvLo = value;
    } else {
      hi = mid;
      npvHi = value;
    }
  }

  return ((lo + hi) / 2) * 100;
}

// ---------------------------------------------------------------------------
// Sanity checks (run manually with `npx tsx lib/xirr.ts` or similar — not a
// test framework, just quick eyeballing):
//
// 1) Simple FD-like cashflow: invest 100000, get back 110000 after exactly
//    1 year -> expect ~10%.
//    xirr([{ date: '2025-01-01', amount: -100000 }, { date: '2026-01-01', amount: 110000 }])
//    => ~10.0 (accounting for the leap-year day count, ~9.97-10.0)
//
// 2) Two-year FD: invest 100000, get back 121000 after 2 years -> expect ~10%.
//    xirr([{ date: '2024-01-01', amount: -100000 }, { date: '2026-01-01', amount: 121000 }])
//    => ~10.0%
//
// 3) Bond with coupons: invest 500000 on day 0, receive 20000 coupon every
//    6 months for 2 years, then 500000 principal back at the end.
//    xirr([
//      { date: '2024-01-01', amount: -500000 },
//      { date: '2024-07-01', amount: 20000 },
//      { date: '2025-01-01', amount: 20000 },
//      { date: '2025-07-01', amount: 20000 },
//      { date: '2026-01-01', amount: 520000 },
//    ])
//    => ~8% (roughly the coupon rate, since principal is returned in full)
// ---------------------------------------------------------------------------
