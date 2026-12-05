/**
 * The lowest-cost card's text (spec §6.5, §8.6).
 *
 * The server decides which roles have the lowest cost so far and sends them
 * (`cost_leaders`, several on a tie, in chain order); this only turns them
 * into words. Names only, never amounts.
 */
import type { Role } from '../types/game'

/** The host's footnote: what "lowest cost" is measured on. */
export const COST_LEADER_BASIS = 'Lowest cost is based on total cost since the start of the game.'

/**
 * The players' footnote: cost alone is not the aim, so the card never reads
 * as a lead to chase by ordering short or hoarding.
 */
export const COST_LEADER_REMINDER =
  'Remember to also keep your backlog low and to avoid ordering substantially more than your demand requires.'

/** "A", "A and B", "A, B and C". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * A seat as the lowest-cost card and the results highlights name it:
 * "Wholesaler (Ana)", or just "Wholesaler" when the seat has no name of its
 * own. A bot says so: "Factory (bot)" for a seat a bot filled (the server
 * names it "Factory (bot)", never repeated), "Retailer (Ana, bot)" for a
 * seat swapped to a bot, which keeps its player's name.
 */
export function roleWithName(
  roleLabel: string,
  displayName: string | null | undefined,
  isBot = false,
): string {
  let name = (displayName ?? '').trim().replace(/\s*\(bot\)$/i, '').trim()
  if (name.toLowerCase() === roleLabel.toLowerCase()) name = ''
  if (isBot) return name ? `${roleLabel} (${name}, bot)` : `${roleLabel} (bot)`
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
      ? 'You have the lowest cost'
      : `${joinNames(['You', ...others])} have the lowest cost`
  }
  return others.length === 1
    ? `${others[0]} has the lowest cost`
    : `${joinNames(others)} have the lowest cost`
}
