/**
 * Integer-paise monetary arithmetic helpers (P3.5 / F02 / R5-02).
 * Converts INR rupees -> integer paise (1 INR = 100 paise) using symmetric
 * half-away-from-zero rounding with binary-float epsilon protection so
 * sums/differences never introduce -0.01 or floating-point residue.
 */

export function toPaise(amount: number | null | undefined): number {
  if (amount == null || !Number.isFinite(amount)) return 0;
  const scaled = Math.abs(amount) * 100;
  const paise = Math.round(scaled + 1e-9);
  if (paise === 0) return 0;
  return amount < 0 ? -paise : paise;
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise) || paise === 0) return 0;
  return Math.round(paise) / 100;
}

export function roundMoney(amount: number | null | undefined): number {
  return fromPaise(toPaise(amount));
}

export function sumPaise(values: ReadonlyArray<number | null | undefined>): number {
  let total = 0;
  for (const v of values) {
    total += toPaise(v);
  }
  return total;
}

export function subPaise(a: number | null | undefined, b: number | null | undefined): number {
  return toPaise(a) - toPaise(b);
}

export function addMoney(a: number | null | undefined, b: number | null | undefined): number {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subMoney(a: number | null | undefined, b: number | null | undefined): number {
  return fromPaise(toPaise(a) - toPaise(b));
}
