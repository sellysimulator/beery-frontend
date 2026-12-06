/* `formatMoney` is the recap's own rendering rule and the decision panel, the
   host console and the 3D scene need the identical one: two copies of a money
   formatter is how two parts of one screen start disagreeing. */

/**
 * The only money rule on this screen: the server's figure, the configured
 * symbol, two decimals. A negative balance reads `-$5.00`, not `$-5.00`.
 *
 * Nothing here multiplies, adds or derives — every figure passed in traces to
 * a `your_state` field.
 */
export function formatMoney(symbol: string, value: number): string {
  const magnitude = Math.abs(value).toFixed(2)
  return value < 0 ? `-${symbol}${magnitude}` : `${symbol}${magnitude}`
}
