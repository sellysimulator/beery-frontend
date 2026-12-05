import type { ReactElement } from 'react'
import type { ResultsView, RoleResultView } from '../charts/chartSetup'
import { ROLE_LABEL } from '../lobby/roleCopy'
import type { Role } from '../../types/game'
import { joinNames, roleWithName } from '../../utils/costLeader'

/** "Retailer (Ana)", "Factory (bot)": the in-game card's naming. */
function seatName(entry: RoleResultView | undefined, role: Role): string {
  return roleWithName(ROLE_LABEL[role], entry?.display_name, entry?.is_bot ?? false)
}

interface HighlightProps {
  title: string
  names: string
  explanation: string
}

function Highlight({ title, names, explanation }: HighlightProps): ReactElement {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface-raised px-5 py-4">
      <h3 className="text-sm uppercase tracking-wide text-ink-muted">{title}</h3>
      <p className="text-lg font-semibold">{names}</p>
      <p className="text-sm text-ink-muted">{explanation}</p>
    </div>
  )
}

/**
 * Three highlights side by side (spec §9.8): lowest total cost, lowest peak
 * backlog and calmest orders. Each names every role tied for it, by role and
 * seat name, never with an amount, a rank or an emoji, and all three look
 * the same: a low cost is one sign of a good game, not the winner.
 *
 * The server chooses the roles (`highlights`); nothing is compared here. The
 * page renders this only once the costs are revealed, and not at all for a
 * record that carries no highlights.
 */
export function ResultsHighlights({ view }: { view: ResultsView }): ReactElement | null {
  const highlights = view.highlights
  if (!highlights) return null

  const entryOf = (role: Role) => view.per_role.find((entry) => entry.role === role)
  const namesOf = (roles: Role[]) => joinNames(roles.map((role) => seatName(entryOf(role), role)))

  const backlogFree =
    highlights.lowest_peak_backlog.length > 0 &&
    entryOf(highlights.lowest_peak_backlog[0])?.peak_backlog === 0
  const backlogNames = namesOf(highlights.lowest_peak_backlog)

  return (
    <section data-print="omit" aria-labelledby="results-highlights" className="flex flex-col gap-3">
      <h2 id="results-highlights" className="text-2xl font-semibold">
        Highlights
      </h2>
      <p className="text-ink-muted">
        Three signs of a well-run chain. No single one of them decides who played best.
      </p>
      <div className="grid gap-4 md:grid-cols-3">
        <Highlight
          title="Lowest total cost"
          names={namesOf(highlights.lowest_cost)}
          explanation="Spent the least on holding stock, backlog and orders over the whole game."
        />
        <Highlight
          title="Lowest peak backlog"
          names={backlogNames}
          explanation={
            backlogFree
              ? 'Never left an order unfilled at the end of a week.'
              : 'Kept the smallest backlog of unfilled orders, even in its worst week.'
          }
        />
        <Highlight
          title="Calmest orders"
          names={namesOf(highlights.calmest_orders)}
          explanation="Ordered the most steadily from week to week: the least bullwhip."
        />
      </div>
    </section>
  )
}

export default ResultsHighlights
