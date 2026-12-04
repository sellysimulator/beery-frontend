/**
 * The lowest-cost card's text (spec §6.5, §8.6).
 *
 * The server decides which roles have the lowest cost so far and sends them
 * (`cost_leaders`, several on a tie, in chain order); this only turns them
 * into words. Names only, never amounts.
 */
import type { Role } from '../types/game'

/** The card's footnote: what "lowest cost" is measured on. */
export const COST_LEADER_BASIS = 'Lowest cost is based on total cost since the start of the game.'

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "Wholesaler (Ana)", or just "Wholesaler" when the seat has no name. */
export function roleWithName(roleLabel: string, displayName: string | null | undefined): string {
  const name = displayName?.trim()
  return name ? `${roleLabel} (${name})` : roleLabel
}

/**
 * What the card says, or null when there is no leader to show.
 *
 * `me` is the viewer's role, or null for the host, who holds no seat.
 */
export function costLeaderMessage(
  leaders: Role[] | null | undefined,
  nameOf: (role: Role) => string,
  me: Role | null,
): string | null {
  if (!leaders || leaders.length === 0) return null
  const others = leaders.filter((role) => role !== me).map(nameOf)
  if (me !== null && leaders.includes(me)) {
    return others.length === 0
      ? 'You have the lowest cost so far'
      : `You are tied for the lowest cost with ${joinNames(others)}`
  }
  return others.length === 1
    ? `Lowest cost so far: ${others[0]}`
    : `${joinNames(others)} are tied for the lowest cost`
}
