// Values are already parsed as integer kopecks. Equal old amounts are valid only alongside a real discount.
export function validPriceOptions(priceKind, options) {
  if (priceKind === 'unspecified') return !options.length
  if (priceKind === 'alternatives') {
    if (options.length < 2) return false
  } else if (options.length !== 1) return false
  if (priceKind === 'range') {
    const { amount, amountMax, oldAmount } = options[0]
    return amountMax !== null && amountMax > amount && oldAmount === null
  }
  if (options.some(o => o.amountMax !== null || (o.oldAmount !== null && o.oldAmount < o.amount))) return false
  return options.every(o => o.oldAmount === null) || options.some(o => o.oldAmount !== null && o.oldAmount > o.amount)
}
