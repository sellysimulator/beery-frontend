import type { ReactElement } from 'react'
import type { Role } from '../../types/game'
import { ROLE_LABEL } from '../lobby/roleCopy'
import ChainFlow from './ChainFlow'
import { DOWNSTREAM_LABEL, UPSTREAM_LABEL } from './roleLabels'

export interface RoleBannerProps {
  role: Role
  week: number
  durationWeeks: number
}

/**
 * The top region of the playing screen: who you are, where you sit in the
 * chain, who you buy from, who you sell to, and which week it is
 * (`beer-game-spec.md` section 9.1).
 *
 * There is no timer and there is nowhere for one to go: v1 is untimed
 * (**D6**), and a decision window closes when every role has submitted or the
 * host force-closes it.
 */
export function RoleBanner({ role, week, durationWeeks }: RoleBannerProps): ReactElement {
  const supplier = UPSTREAM_LABEL[role]
  const buyLine =
    supplier === null
      ? 'You brew your own supply — nobody upstream of you'
      : `You buy from ${supplier}`

  return (
    <header className="flex flex-col gap-4 rounded-lg border border-border bg-surface-raised px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm uppercase tracking-wide text-ink-muted">Your role</p>
          <h1 className="text-3xl font-semibold">{ROLE_LABEL[role]}</h1>
          <p className="text-lg text-ink-muted">
            {`${buyLine} · You sell to ${DOWNSTREAM_LABEL[role]}`}
          </p>
        </div>
        <p className="numeric text-figure text-brand-strong">
          {`Week ${week} of ${durationWeeks}`}
        </p>
      </div>

      <ChainFlow role={role} />
    </header>
  )
}

export default RoleBanner
