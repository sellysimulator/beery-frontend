import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { CostLeaderCard } from '../components/game/CostLeaderCard';
import { useGameStore } from '../store/gameStore';
import type { Participant, Role } from '../types/game';
import {
  COST_LEADER_BASIS,
  COST_LEADER_REMINDER,
  costLeaderMessage,
  joinNames,
  roleWithName,
} from '../utils/costLeader';

/**
 * The lowest-cost card (spec §6.5, §8.6). The server decides which roles
 * have the lowest cost so far; the client only words them, role and name,
 * never an amount, and never with an emoji.
 */
const NAMES: Record<Role, string> = {
  RETAILER: 'Retailer (Ana)',
  WHOLESALER: 'Wholesaler (Luis)',
  DISTRIBUTOR: 'Distributor',
  FACTORY: 'Factory (Eva)',
};
const nameOf = (role: Role) => NAMES[role];

describe('costLeaderMessage', () => {
  it('tells the only leader they have the lowest cost', () => {
    expect(costLeaderMessage(['RETAILER'], nameOf, 'RETAILER')).toBe('You have the lowest cost');
  });

  it('tells a tied leader who shares it', () => {
    expect(costLeaderMessage(['RETAILER', 'FACTORY'], nameOf, 'RETAILER')).toBe(
      'You and Factory (Eva) have the lowest cost',
    );
    expect(costLeaderMessage(['RETAILER', 'WHOLESALER', 'FACTORY'], nameOf, 'WHOLESALER')).toBe(
      'You, Retailer (Ana) and Factory (Eva) have the lowest cost',
    );
  });

  it('names the leader to everyone else, and to the host', () => {
    expect(costLeaderMessage(['WHOLESALER'], nameOf, 'RETAILER')).toBe('Wholesaler (Luis) has the lowest cost');
    expect(costLeaderMessage(['DISTRIBUTOR'], nameOf, null)).toBe('Distributor has the lowest cost');
    expect(costLeaderMessage(['RETAILER', 'FACTORY'], nameOf, 'WHOLESALER')).toBe(
      'Retailer (Ana) and Factory (Eva) have the lowest cost',
    );
  });

  it('says nothing without a leader', () => {
    expect(costLeaderMessage(null, nameOf, 'RETAILER')).toBeNull();
    expect(costLeaderMessage(undefined, nameOf, null)).toBeNull();
    expect(costLeaderMessage([], nameOf, null)).toBeNull();
  });

  it('joins names and adds a seat name only when there is one', () => {
    expect(joinNames(['A', 'B', 'C'])).toBe('A, B and C');
    expect(roleWithName('Factory', 'Eva')).toBe('Factory (Eva)');
    expect(roleWithName('Factory', '  ')).toBe('Factory');
    expect(roleWithName('Factory', null)).toBe('Factory');
  });

  it('marks a bot, never naming the role twice', () => {
    expect(roleWithName('Factory', 'Factory (bot)', true)).toBe('Factory (bot)');
    expect(roleWithName('Factory', 'Factory', true)).toBe('Factory (bot)');
    expect(roleWithName('Retailer', 'Ana', true)).toBe('Retailer (Ana, bot)');
    expect(roleWithName('Factory', 'Factory', false)).toBe('Factory');
  });
});

function seat(alias: string, role: Role, display_name: string, is_bot = false): Participant {
  return { alias, role, display_name, is_bot, connected: true, is_host: false };
}

describe('CostLeaderCard', () => {
  beforeEach(() => {
    useGameStore.setState({
      participants: [seat('P1', 'RETAILER', 'Ana'), seat('P4', 'FACTORY', 'Robo', true)],
      roleToAlias: { RETAILER: 'P1', WHOLESALER: null, DISTRIBUTOR: null, FACTORY: 'P4' },
    });
  });

  it('names a seat by role and display name, a bot by its name', () => {
    render(<CostLeaderCard leaders={['RETAILER', 'FACTORY']} me={null} />);
    const card = screen.getByRole('status', { name: 'Lowest cost' });
    expect(card).toHaveTextContent('Retailer (Ana) and Factory (Robo, bot) have the lowest cost');
    expect(card.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(card.textContent).not.toMatch(/\d/);
  });

  it('has no heading, and reminds a player that cost is not the only aim', () => {
    render(<CostLeaderCard leaders={['RETAILER']} me="RETAILER" />);
    const card = screen.getByRole('status', { name: 'Lowest cost' });
    expect(card.querySelector('h3')).toBeNull();
    expect(card.firstElementChild).toHaveTextContent('You have the lowest cost');
    expect(card.lastElementChild).toHaveTextContent(COST_LEADER_REMINDER);
    expect(card.textContent).not.toMatch(/lead/i);
  });

  it('gives the host, who places no orders, the basis instead', () => {
    render(<CostLeaderCard leaders={['RETAILER']} me={null} />);
    const card = screen.getByRole('status', { name: 'Lowest cost' });
    expect(card.lastElementChild).toHaveTextContent(COST_LEADER_BASIS);
    expect(card.textContent).not.toContain(COST_LEADER_REMINDER);
  });

  it('renders nothing when the server sent no leader', () => {
    const { container } = render(<CostLeaderCard leaders={null} me="RETAILER" />);
    expect(container).toBeEmptyDOMElement();
  });
});
