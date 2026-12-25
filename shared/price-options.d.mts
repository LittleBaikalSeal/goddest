export function validPriceOptions(
  priceKind: 'fixed' | 'from' | 'range' | 'alternatives' | 'unspecified',
  options: readonly { amount: number; oldAmount: number | null; amountMax: number | null }[],
): boolean
