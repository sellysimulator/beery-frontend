/* `formatMoney` is the results screen's one money rule and three of its
   components need the identical one. Two copies of a money formatter is how
   two parts of one screen start disagreeing. */

/**
 * The only money rule on this screen: the server's figure, the configured
 * symbol, two decimals. A negative figure reads `-$5.00`, not `$-5.00`.
 *
 * Nothing here multiplies, adds or derives (section 3.2).
 */
export function formatMoney(symbol: string, value: number): string {
  const magnitude = Math.abs(value).toFixed(2)
  return value < 0 ? `-${symbol}${magnitude}` : `${symbol}${magnitude}`
}
