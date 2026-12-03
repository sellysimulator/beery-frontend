import type { ReactElement } from 'react'
import { useGameStore } from '../../store/gameStore'
import type { Role } from '../../types/game'
import { costLeaderMessage, roleWithName } from '../../utils/costLeader'
import { ROLE_LABEL } from '../lobby/roleCopy'

interface CostLeaderCardProps {
  /** `cost_leaders`: roles, several on a tie. */
  leaders: Role[] | null | undefined
  /** The viewer's role; null for the host. */
  me: Role | null
}

/**
 * Who has the lowest cost so far (spec §6.5, §8.6). Role and name only,
 * never an amount; nothing at all when the server sent no leader.
 */
export function CostLeaderCard({ leaders, me }: CostLeaderCardProps): ReactElement | null {
  const participants = useGameStore((state) => state.participants)
  const roleToAlias = useGameStore((state) => state.roleToAlias)
  const nameOf = (role: Role): string => {
    const alias = roleToAlias[role]
    const seat = alias ? participants.find((participant) => participant.alias === alias) : undefined
    return roleWithName(ROLE_LABEL[role], seat?.display_name)
  }
  const message = costLeaderMessage(leaders, nameOf, me)
  if (message === null) return null
  const leading = me !== null && (leaders ?? []).includes(me)

  return (
    <div
      role="status"
      aria-label="Lowest cost so far"
      className={`flex flex-col gap-1 rounded-lg border px-4 py-3 ${
        leading ? 'border-success bg-success-soft' : 'border-border bg-surface-raised'
      }`}
    >
      <h3 className="text-sm uppercase tracking-wide text-ink-muted">Lowest cost so far</h3>
      <p className={`text-base ${leading ? 'font-semibold' : ''}`}>{message}</p>
    </div>
  )
}

export default CostLeaderCard
