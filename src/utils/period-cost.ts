/** Gross changes at the monthly rate, projected over the selected window. No intermediate rounding. */
export function periodCost(share: number, pods: number, rate: number | null, days: number): number | null {
  if (!rate || rate < 0) return null;
  if (!pods) return 0;
  return share > 0 ? (pods * share * rate * days) / 30 : null;
}
