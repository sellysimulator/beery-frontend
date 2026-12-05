/**
 * The results screen's highlights (spec §9.8): three equal cards naming the
 * roles the server picked, by role and seat name, never an amount, a rank or
 * an emoji. A record with no highlights shows nothing.
 */
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

import ResultsHighlights from '../components/results/ResultsHighlights'
import type {
  ResultsHighlights as Highlights,
  ResultsView,
  RoleResultView,
} from '../components/charts/chartSetup'
import type { Role } from '../types/game'

function roleView(role: Role, display_name: string, peak_backlog: number): RoleResultView {
  return {
    role,
    display_name,
    is_bot: false,
    total_cost: 123.45,
    peak_inventory: 10,
    peak_backlog,
    weeks_in_backlog: 1,
    order_variance: 3,
    bullwhip_ratio: 1.5,
    fill_rate: 0.9,
    average_order: 4,
    orders: [4, 4],
  }
}

function makeView(highlights: Highlights | undefined, retailerBacklog = 4): ResultsView {
  return {
    room_code: 'BEERYX',
    weeks_played: 2,
    demand_series: [4, 4],
    chain_total_cost: 400,
    demand_variance: 0,
    currency_symbol: '$',
    per_role: [
      roleView('RETAILER', 'Ana', retailerBacklog),
      roleView('WHOLESALER', 'Beto', 7),
      roleView('DISTRIBUTOR', 'Distributor', 0),
      { ...roleView('FACTORY', 'Factory (bot)', 9), is_bot: true },
    ],
    highlights,
  }
}

function cardText(title: string): string {
  const heading = screen.getByRole('heading', { name: title })
  return heading.parentElement?.textContent ?? ''
}

describe('ResultsHighlights', () => {
  it('names the role for each measure, by seat name, with no amount', () => {
    render(
      <ResultsHighlights
        view={makeView({
          lowest_cost: ['WHOLESALER'],
          lowest_peak_backlog: ['RETAILER'],
          calmest_orders: ['FACTORY'],
        })}
      />,
    )
    expect(cardText('Lowest total cost')).toContain('Wholesaler (Beto)')
    expect(cardText('Lowest peak backlog')).toContain('Retailer (Ana)')
    expect(cardText('Lowest peak backlog')).toContain('smallest backlog')
    expect(cardText('Calmest orders')).toContain('Factory (bot)')
    expect(cardText('Calmest orders')).not.toContain('Factory (Factory')

    const section = screen.getByRole('region', { name: 'Highlights' })
    expect(section.textContent).not.toMatch(/\d/)
    expect(section.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(section.textContent).not.toMatch(/\b(win|winner|won|lead|first|rank)/i)
  })

  it('names every tie, and says when nobody in it ever had a backlog', () => {
    render(
      <ResultsHighlights
        view={makeView(
          {
            lowest_cost: ['RETAILER', 'FACTORY'],
            lowest_peak_backlog: ['RETAILER', 'DISTRIBUTOR'],
            calmest_orders: ['RETAILER', 'WHOLESALER', 'FACTORY'],
          },
          0,
        )}
      />,
    )
    expect(cardText('Lowest total cost')).toContain('Retailer (Ana) and Factory (bot)')
    // A seat named after its role is not named twice.
    expect(cardText('Lowest peak backlog')).toContain('Retailer (Ana) and Distributor')
    expect(cardText('Lowest peak backlog')).not.toContain('Distributor (Distributor)')
    expect(cardText('Lowest peak backlog')).toContain('Never left an order unfilled')
    expect(cardText('Calmest orders')).toContain('Retailer (Ana), Wholesaler (Beto) and Factory (bot)')
  })

  it('renders nothing for a record without highlights', () => {
    const { container } = render(<ResultsHighlights view={makeView(undefined)} />)
    expect(container).toBeEmptyDOMElement()
  })
})
