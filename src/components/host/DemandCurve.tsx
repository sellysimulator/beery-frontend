import type { ReactElement } from 'react'
import { ROLE_ORDER, type Role } from '../../types/game'
import { orderSeriesLabel } from '../charts/chartSetup'
import { Line } from 'react-chartjs-2'
import ErrorBoundary from '../shared/ErrorBoundary'
import { DEMAND_CURVE_LABEL, buildDemandCurveConfig, revealedDemand } from './demandCurveConfig'

export interface DemandCurveProps {
  /**
   * `host_state.demand_series` — the FULL series, future weeks included. Under
   * `presenting` only its revealed part is rendered (`revealedDemand`).
   */
  demandSeries: number[]
  /** 1-indexed, as every week is. */
  currentWeek: number
  /**
   * Projector styling: larger type, thicker rules — and only the
   * weeks the room has already seen, never the future of the series.
   */
  presenting?: boolean
  /**
   * `host_state.order_history`. Ignored when `presenting`: the order streams
   * are for the host's console and never reach the projector.
   */
  orderHistory?: Partial<Record<Role, number[]>> | null
}

/** The word a row of the hidden table carries when it is the open week. */
const CURRENT_WEEK_CELL = 'Current week'

/**
 * The same series, read out as a table.
 *
 * Visually hidden, and the only place the plotted numbers exist as text: a
 * canvas is opaque to a screen reader and to a test alike. One row per week of
 * whatever the chart plots — the **full** series on the console, the revealed
 * weeks on the projector — with the week number, the demand value and whether
 * that week is the current one. It is handed the series the chart was built
 * from, never a longer one: a hidden table is still in the projector's DOM.
 */
function DemandTable({
  demandSeries,
  currentWeek,
  orderHistory,
  revealedOnly,
}: {
  demandSeries: number[]
  currentWeek: number
  orderHistory: Partial<Record<Role, number[]>> | null
  revealedOnly: boolean
}): ReactElement {
  const overlaid = orderHistory ? ROLE_ORDER.filter((role) => orderHistory[role]) : []
  return (
    <table className="sr-only">
      <caption>
        {revealedOnly
          ? 'True customer demand for every week played so far'
          : 'True customer demand for every week of the game, including the weeks not yet played'}
      </caption>
      <thead>
        <tr>
          <th scope="col">Week</th>
          <th scope="col">{DEMAND_CURVE_LABEL}</th>
          {overlaid.map((role) => (
            <th key={role} scope="col">
              {orderSeriesLabel(role)}
            </th>
          ))}
          <th scope="col">Now</th>
        </tr>
      </thead>
      <tbody>
        {demandSeries.map((value, index) => {
          const week = index + 1
          const current = week === currentWeek
          return (
            // react-doctor-disable-next-line react-doctor/no-array-index-as-key -- the week number is the row's identity; the series never reorders or filters
            <tr key={week} data-week={week} data-current={current ? 'true' : 'false'}>
              <th scope="row">{week}</th>
              <td>{value}</td>
              {overlaid.map((role) => (
                <td key={role}>{orderHistory?.[role]?.[index] ?? ''}</td>
              ))}
              <td>{current ? CURRENT_WEEK_CELL : ''}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

/**
 * True customer demand across the whole game, with the current week marked
 * (spec §9.6).
 *
 * The host is the only person who gets the future of this series, which is why
 * `host_state` is never broadcast to a room — and it is the host's cue for when
 * the step is about to land, which is the difference between running a session
 * and watching one.
 *
 * Under `presenting` the whole room is watching, so the curve and its table
 * stop at the current week (`revealedDemand`, the engine's own
 * `customer_demand_series` rule): a projector showing where the step lands
 * before it lands would hand every player the one thing the game hides from
 * them. That is the same reason the order overlay is dropped there.
 *
 * The configuration is `buildDemandCurveConfig(...)` and nothing else: this
 * component passes it straight through and adds nothing to it. The
 * canvas is wrapped in an error boundary because a chart that cannot get a
 * drawing context must not take the console down with it; the same figures are
 * in the table either way.
 */
export function DemandCurve({
  demandSeries,
  currentWeek,
  presenting = false,
  orderHistory = null,
}: DemandCurveProps): ReactElement {
  const overlay = presenting ? null : orderHistory
  const shown = presenting ? revealedDemand(demandSeries, currentWeek) : demandSeries
  const config = buildDemandCurveConfig(demandSeries, currentWeek, {
    orderHistory: overlay,
    revealedThroughWeek: presenting ? currentWeek : null,
  })

  return (
    <section
      aria-label="Customer demand"
      data-field="demand_series"
      className={
        presenting
          ? 'flex flex-col gap-3'
          : 'flex flex-col gap-2 rounded-lg border border-border bg-surface-raised px-5 py-4'
      }
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={presenting ? 'text-[2rem] font-bold' : 'text-xl font-semibold'}>
          Customer demand
        </h2>
        {presenting ? null : (
          <p className="text-sm text-ink-muted">
            The whole series, including the weeks still to come. Only you can see this.
          </p>
        )}
      </div>

      {demandSeries.length === 0 ? (
        <p className={presenting ? 'text-[2rem]' : 'text-ink-muted'}>
          The server has not sent a demand series for this room yet.
        </p>
      ) : (
        <ErrorBoundary
          fallback={
            <p className="text-sm text-ink-muted">
              The chart could not be drawn here. The same week-by-week figures are in the
              table that follows it.
            </p>
          }
        >
          <div className={presenting ? 'h-[32vh] w-full' : 'h-56'}>
            <Line data={config.data} options={config.options} plugins={config.plugins} />
          </div>
        </ErrorBoundary>
      )}

      <DemandTable
        demandSeries={shown}
        currentWeek={currentWeek}
        orderHistory={overlay}
        revealedOnly={presenting}
      />
    </section>
  )
}

export default DemandCurve
