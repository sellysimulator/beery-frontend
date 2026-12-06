/**
 * The one Chart.js registration, and the bullwhip chart's pure builder.
 *
 * `registerCharts()` runs once, when this module loads: a chart pulls it in
 * with a side-effect import. The builder is apart from any component because
 * a Chart.js canvas is opaque to jsdom, so the configuration the
 * chart is handed has to be assertable without a canvas. `buildBullwhipConfig`
 * returns **exactly** what `BullwhipChart` renders — the component adds
 * nothing to it — which is what lets the chart's tests be
 * checked against an object instead of against a mocked library.
 *
 * `ResultsView` lives here rather than beside the page because the
 * signature of the builder names it, and because every results component
 * reads that one view model and nothing else.
 */
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  LogarithmicScale,
  PointElement,
  Tooltip,
  type ChartConfiguration,
  type ChartDataset,
} from 'chart.js'
import { ROLE_ORDER, type Role } from '../../types/game'
import { ROLE_LABEL } from '../lobby/roleCopy'
import { AXIS_COLOUR, DEMAND_COLOUR, GRID_COLOUR, roleStyle, withAlpha } from './chartTheme'
import { crosshairSync } from './plugins/crosshairSync'

/** Read before anything changes it: `registerCharts` rebuilds from this. */
const CHARTJS_ANIMATION = ChartJS.defaults.animation

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

/**
 * Registers only the elements, scales and plugins the game's charts use, and
 * sets the global defaults. Safe to call again.
 */
export function registerCharts(): void {
  ChartJS.register(
    CategoryScale,
    LinearScale,
    LogarithmicScale,
    PointElement,
    LineElement,
    BarElement,
    Filler,
    Tooltip,
    Legend,
    crosshairSync,
  )
  // The legend is DOM (`Legend.tsx`), so the canvas draws none.
  ChartJS.defaults.plugins.legend.display = false
  // A point's hit area is at least 24 px across, whatever its drawn radius.
  ChartJS.defaults.elements.point.hitRadius = 12
  // Every key of Chart.js's own animation stays: an object without `type`
  // leaves colour animations with no interpolator. No chart sets its own
  // duration, which would animate under reduced motion too.
  ChartJS.defaults.animation =
    prefersReducedMotion() || !CHARTJS_ANIMATION ? false : { ...CHARTJS_ANIMATION, duration: 300 }
}

registerCharts()

/* ─── The one view model ─── */

/**
 * One role's figures, as the screen reads them.
 *
 * `inventory`, `backlog` and `cumulative_cost` are the per-week series that
 * only the persisted payload carries, so they are optional here. An absent
 * series is **not rendered** — never zeroed, never re-derived from `orders`,
 * which would put a figure on the screen that the server never sent.
 */
export interface RoleResultView {
  role: Role
  display_name: string
  is_bot: boolean
  total_cost: number
  peak_inventory: number
  peak_backlog: number
  weeks_in_backlog: number
  order_variance: number
  /** `null` when Var(customer demand) == 0 — exactly `CONSTANT` (**D12**). */
  bullwhip_ratio: number | null
  /** `null` when total obligation == 0 (**D12**). */
  fill_rate: number | null
  average_order: number
  orders: number[]
  /** URL path only. */
  inventory?: number[]
  /** URL path only. */
  backlog?: number[]
  /** URL path only. */
  cumulative_cost?: number[]
}

/**
 * What every component on the results screen reads, whichever path filled it.
 *
 * The two entry paths do not deliver the same fields, so both are
 * normalised into this before anything renders. The optional tail is the
 * session-facts block: present on the URL path, absent on the live one.
 */
export interface ResultsView {
  room_code: string
  weeks_played: number
  demand_series: number[]
  chain_total_cost: number
  demand_variance: number
  currency_symbol: string
  /** In `ROLE_ORDER`. */
  per_role: RoleResultView[]
  /** URL path only. */
  duration_weeks?: number
  /** URL path only. */
  ended_early?: boolean
  /** URL path only. */
  preset_name?: string | null
  /** URL path only. */
  started_at?: string
  /** URL path only. */
  finished_at?: string
  /** The game's permanent id: its results URL and its export (D22). */
  public_id?: string
  /** URL path only; absent from a record served before it existed. */
  highlights?: ResultsHighlights
}

/**
 * The results screen's highlights (spec §9.8): for each measure, every role
 * tied for the best figure, in `ROLE_ORDER`. The server picks them.
 */
export interface ResultsHighlights {
  lowest_cost: Role[]
  lowest_peak_backlog: Role[]
  calmest_orders: Role[]
}

/* ─── The persisted payload, and its normaliser ─── */

/**
 * One role's entry in `GET /games/id/{public_id}/results` and
 * `GET /users/me/games/{id}` — the two routes that return the identical
 * payload.
 */
export interface RoleResult {
  role: Role
  display_name: string
  is_bot: boolean
  total_cost: number
  peak_inventory: number
  peak_backlog: number
  weeks_in_backlog: number
  order_variance: number
  bullwhip_ratio: number | null
  fill_rate: number | null
  average_order: number
  orders: number[]
  inventory: number[]
  backlog: number[]
  cumulative_cost: number[]
}

export interface ResultsResponse {
  /** Permanent id for `/results/:publicId` (D22); a room code is recycled. */
  public_id: string
  room_code: string
  weeks_played: number
  duration_weeks: number
  ended_early: boolean
  currency_symbol: string
  /** ISO 8601 in UTC with a `Z` suffix; `new Date()` reads it as UTC. */
  started_at: string
  /** ISO 8601 in UTC with a `Z` suffix. */
  finished_at: string
  demand_series: number[]
  chain_total_cost: number
  demand_variance: number
  per_role: RoleResult[]
  preset_name: string | null
  /** Optional: a backend that predates it sends none. */
  highlights?: ResultsHighlights
}

/**
 * The persisted path's normaliser. Everything the screen can show is in the
 * payload, so the per-week series and the session facts are both present.
 *
 * It lives here beside `ResultsView` rather than in `ResultsPage.tsx` because
 * the profile's match detail renders the same payload through the same
 * components, and a second mapping of one contract drifts from the first the
 * moment either changes.
 */
export function resultsViewFromResponse(payload: ResultsResponse): ResultsView {
  const perRole: RoleResultView[] = ROLE_ORDER.flatMap((role) => {
    const entry = payload.per_role.find((candidate) => candidate.role === role)
    if (!entry) return []
    return [
      {
        role,
        display_name: entry.display_name,
        is_bot: entry.is_bot,
        total_cost: entry.total_cost,
        peak_inventory: entry.peak_inventory,
        peak_backlog: entry.peak_backlog,
        weeks_in_backlog: entry.weeks_in_backlog,
        order_variance: entry.order_variance,
        bullwhip_ratio: entry.bullwhip_ratio,
        fill_rate: entry.fill_rate,
        average_order: entry.average_order,
        orders: entry.orders,
        inventory: entry.inventory,
        backlog: entry.backlog,
        cumulative_cost: entry.cumulative_cost,
      },
    ]
  })

  return {
    room_code: payload.room_code,
    weeks_played: payload.weeks_played,
    demand_series: payload.demand_series,
    chain_total_cost: payload.chain_total_cost,
    demand_variance: payload.demand_variance,
    currency_symbol: payload.currency_symbol,
    per_role: perRole,
    duration_weeks: payload.duration_weeks,
    ended_early: payload.ended_early,
    preset_name: payload.preset_name,
    started_at: payload.started_at,
    finished_at: payload.finished_at,
    public_id: payload.public_id,
    highlights: payload.highlights,
  }
}

/* ─── Series styling ─── */

/*
 * Colour is never the only channel. Each order series also carries its own
 * dash pattern and its own legend point style (`roleStyle`), so the chart
 * survives a projector, a photocopy and colour-blindness. The hues themselves
 * live in `chartTheme.ts`, where a test keeps them in step with `index.css`.
 */

/** The label each series carries in the legend and in the hidden table. */
export const DEMAND_SERIES_LABEL = 'True customer demand'

export function orderSeriesLabel(role: Role): string {
  return `${ROLE_LABEL[role]} orders`
}

/**
 * The dash a role's order line is drawn with, for the DOM legend's swatch.
 * The legend is the only legend, so it has to carry the second channel too:
 * a solid swatch would leave colour as the one thing telling roles apart.
 */
export function orderSeriesDash(role: Role): number[] {
  return roleStyle(role).dash
}

export interface BullwhipConfigOptions {
  /** The role drawn at full strength; the other role lines are faded. */
  emphasis?: Role | null
}

/**
 * The reveal, as a configuration object.
 *
 * The rules that make the chart teach the lesson rather than hide it:
 *   - five series on **one** Y axis. A secondary axis rescales the order
 *     curves next to demand and destroys the very comparison the screen
 *     exists for;
 *   - that axis begins at zero, because a truncated axis exaggerates the
 *     variation in demand and understates the contrast;
 *   - true customer demand is the **last** dataset, so Chart.js draws it on
 *     top of the four order curves, and it carries no dash;
 *   - Chart.js's own legend is off. The legend is real DOM in
 *     `BullwhipChart`, one switch per series — the single most
 *     useful control in the debrief, as it lets a host bring the chain in one
 *     stage at a time. A canvas legend as well would be a second, unreachable
 *     copy of it.
 *
 * Nothing here computes: every plotted number is a server field.
 */
export function buildBullwhipConfig(
  view: ResultsView,
  options: BullwhipConfigOptions = {},
): ChartConfiguration<'line'> {
  const emphasis = options.emphasis ?? null
  const weeks = view.weeks_played
  const labels = Array.from({ length: weeks }, (_, index) => String(index + 1))

  const orderDatasets: ChartDataset<'line'>[] = view.per_role.map((role) => {
    const style = roleStyle(role.role)
    // Emphasis only fades the other role lines; demand is never faded.
    const colour =
      emphasis === null || role.role === emphasis ? style.colour : withAlpha(style.colour, 0.35)
    return {
      label: orderSeriesLabel(role.role),
      data: role.orders.slice(0, weeks),
      borderColor: colour,
      backgroundColor: colour,
      borderDash: style.dash,
      borderWidth: 2,
      pointStyle: style.point,
      pointRadius: 0,
      pointHoverRadius: 5,
      tension: 0.15,
    }
  })

  // Last in the array, and therefore drawn on top. No `borderDash` key at all.
  const demandPoints = view.demand_series.slice(0, weeks)
  const demandDataset: ChartDataset<'line'> = {
    label: DEMAND_SERIES_LABEL,
    data: demandPoints,
    borderColor: DEMAND_COLOUR,
    backgroundColor: DEMAND_COLOUR,
    borderWidth: 4,
    pointStyle: 'circle',
    pointRadius: 0,
    pointHoverRadius: 5,
    tension: 0,
  }

  return {
    type: 'line',
    data: {
      labels,
      // A series the view no longer carries is not a flat line at the bottom
      // of the chart: it is gone. That is what makes the legend's demand
      // switch behave like the four role switches.
      datasets: demandPoints.length > 0 ? [...orderDatasets, demandDataset] : orderDatasets,
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: { enabled: true },
      },
      scales: {
        x: {
          axis: 'x',
          title: { display: true, text: 'Week', color: AXIS_COLOUR },
          ticks: { color: AXIS_COLOUR },
          grid: { color: GRID_COLOUR },
        },
        y: {
          axis: 'y',
          beginAtZero: true,
          title: { display: true, text: 'Units', color: AXIS_COLOUR },
          ticks: { color: AXIS_COLOUR },
          grid: { color: GRID_COLOUR },
        },
      },
    },
  }
}
