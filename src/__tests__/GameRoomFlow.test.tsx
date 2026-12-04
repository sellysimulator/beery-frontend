/**
 * `GameRoomPlaying`, the whole playing screen (spec §9.1–§9.4).
 *
 * Covers: the role banner, no timer, the supply line before the decision, the
 * locked state and "Change my order", TOO_MANY_SUBMISSIONS, no other player's
 * order visible, the player's own history, the paused overlay, rebuilding from
 * a single `your_state`, and the 2D/3D board toggle.
 *
 * TOO_MANY_SUBMISSIONS goes through `useGameStore().lastError`, and the
 * history through the chart's visually hidden table.
 *
 * Harness notes:
 *  - `socket.io-client` is replaced by a recorder, so `src/api/socket.ts`,
 *    `src/api/socketHandlers.ts` and `src/api/games.ts` run as real,
 *    un-mocked code while nothing touches transport. Server -> client events
 *    are delivered by calling what was registered, exactly as the transport
 *    would; client -> server emits are asserted as wire payloads (spec §11.2).
 *  - The charting library is **not** mocked. The chart's visually hidden
 *    three-series table is the test surface for it, and the canvas is wrapped
 *    so a missing 2D context degrades to that table, so the history tests
 *    read the table.
 *  - Game state is driven through the store's frozen actions; the screen
 *    takes no props.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import type { ComponentType } from 'react';
import { render, act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import { useGameStore } from '../store/gameStore';
import { ROLE_ORDER } from '../types/game';
import type {
  GameConfig,
  PlayerView,
  Role,
  RoleConfig,
  WeekRecord,
  WeekSettlement,
} from '../types/game';
import GameRoom from '../pages/GameRoom';
import * as GameRoomPlayingModule from '../pages/GameRoomPlaying';
import { clearSessionToken, setDisplayName, setSessionToken } from '../utils/storage';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

type Listener = (...args: unknown[]) => void;

const rec = vi.hoisted(() => ({
  emits: [] as Array<{ event: string; payload: unknown }>,
  listeners: new Map<string, Listener[]>(),
}));

vi.mock('socket.io-client', () => {
  const add = (event: string, cb: Listener) => {
    rec.listeners.set(event, [...(rec.listeners.get(event) ?? []), cb]);
  };
  const socket: Record<string, unknown> = {
    id: 'test-sid',
    connected: true,
    on: (e: string, cb: Listener) => {
      add(e, cb);
      return socket;
    },
    once: (e: string, cb: Listener) => {
      add(e, cb);
      return socket;
    },
    off: (e: string, cb?: Listener) => {
      if (!cb) rec.listeners.delete(e);
      else rec.listeners.set(e, (rec.listeners.get(e) ?? []).filter((l) => l !== cb));
      return socket;
    },
    removeAllListeners: (e?: string) => {
      if (e) rec.listeners.delete(e);
      else rec.listeners.clear();
      return socket;
    },
    emit: (event: string, payload: unknown) => {
      rec.emits.push({ event, payload });
      return socket;
    },
    connect: () => socket,
    disconnect: () => socket,
    io: { engine: { transport: { name: 'websocket' } } },
  };
  const io = () => socket;
  return { io, default: io, Socket: class {}, Manager: class {} };
});


const firebaseStub = vi.hoisted(
  () =>
    (extra: Record<string, unknown> = {}) =>
      new Proxy(
        { ...extra },
        {
          get(target: Record<string, unknown>, prop: string | symbol) {
            if (prop in target) return target[prop as string];
            if (prop === '__esModule') return true;
            if (typeof prop !== 'string' || prop === 'then') return undefined;
            return vi.fn();
          },
        },
      ),
);

vi.mock('firebase/app', () =>
  firebaseStub({
    initializeApp: vi.fn(() => ({ name: 'test' })),
    getApps: vi.fn(() => []),
    getApp: vi.fn(() => ({ name: 'test' })),
  }),
);

vi.mock('firebase/auth', () =>
  firebaseStub({
    getAuth: vi.fn(() => ({ currentUser: null })),
    // firebase.ts uses initializeAuth, not getAuth, so that no popup/redirect
    // resolver is registered at start-up. Both are stubbed: the Proxy default
    // would hand back a vi.fn() returning undefined, and `auth` would then be
    // undefined for every consumer that reads `auth.currentUser`.
    initializeAuth: vi.fn(() => ({ currentUser: null })),
    // These are imported by name, and vitest validates named exports against
    // the object returned here before the Proxy's get trap ever runs, so each
    // one has to be present explicitly. Their values are never inspected:
    // firebase.ts only hands the persistences to initializeAuth, and
    // AuthContext passes the resolver straight to signInWithPopup.
    indexedDBLocalPersistence: {},
    browserLocalPersistence: {},
    browserPopupRedirectResolver: {},
    onAuthStateChanged: vi.fn(() => () => {}),
    GoogleAuthProvider: class {},
  }),
);

vi.mock('../api/health', () => ({ checkHealth: vi.fn(async () => true) }));

type Renderable = ComponentType<Record<string, never>>;

function componentFrom(mod: unknown, name: string): Renderable {
  const found = (mod as Record<string, unknown>)[name] ?? (mod as Record<string, unknown>).default;
  if (typeof found !== 'function') {
    throw new Error(`${name} must be exported from src/pages/${name}.tsx (19, "Implementation agent writes").`);
  }
  return found as Renderable;
}

const GameRoomPlaying = componentFrom(GameRoomPlayingModule, 'GameRoomPlaying');

const ROOM = 'ABC234';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

function roleConfig(): RoleConfig {
  return {
    initial_inventory: 12,
    initial_backlog: 0,
    shipping_delay_weeks: 2,
    information_delay_weeks: 2,
    initial_pipeline_quantity: 4,
    initial_order_in_pipeline: 4,
    holding_cost_per_unit_week: 0.5,
    backlog_cost_per_unit_week: 1,
    fixed_order_cost: 0,
    unit_purchase_cost: 0,
    starting_capital: 0,
  };
}

function gameConfig(): GameConfig {
  return {
    duration_weeks: 36,
    stage_count: 4,
    pause_on_disconnect: true,
    bot_fill_empty_roles: true,
    random_seed: 1,
    currency_symbol: '$',
    role_assignment_mode: 'HOST_ASSIGNS',
    preset_name: 'classic_mit',
    roles: {
      RETAILER: roleConfig(),
      WHOLESALER: roleConfig(),
      DISTRIBUTOR: roleConfig(),
      FACTORY: { ...roleConfig(), production_delay_weeks: 2, production_capacity_per_week: null },
    },
    demand: { kind: 'CONSTANT', value: 4 },
    visibility: {
      show_true_customer_demand_to_all: false,
      show_neighbour_inventory: false,
      show_all_inventories: false,
      show_supply_line_prominently: true,
      show_running_cost_to_players: true,
      show_leaderboard_during_game: false,
      show_cost_leader: true,
      max_order_quantity: null,
    },
    bot: { theta: 0.36, alpha: 0.26, beta: 0.34, target_stock_multiplier: 1 },
  };
}

function settlementFor(role: Role, week: number): WeekSettlement {
  return {
    role,
    week,
    opening_inventory: 12,
    opening_backlog: 0,
    arrived: 4,
    inventory_after_arrival: 16,
    incoming_order: 8,
    obligation: 8,
    shipped: 8,
    unfulfilled: 0,
    closing_inventory: 8,
    closing_backlog: 0,
    holding_cost: 4,
    backlog_cost: 0,
    carrying_cost: 4,
  };
}

/** Distinctive series, so a chart assertion cannot pass on a coincidence. */
const OWN_INVENTORY = [301, 302, 303, 304, 305, 306];
const OWN_BACKLOG = [401, 402, 403, 404, 405, 406];
const OWN_ORDERS = [501, 502, 503, 504, 505, 506];

function ownHistory(role: Role): WeekRecord[] {
  return OWN_INVENTORY.map((inventory, index) => ({
    role,
    week: index + 1,
    opening_inventory: 12,
    opening_backlog: 0,
    arrived: 4,
    incoming_order: 8,
    obligation: 8,
    shipped: 8,
    unfulfilled: 0,
    closing_inventory: inventory,
    closing_backlog: OWN_BACKLOG[index],
    supply_line_after: 10,
    orders_in_flight_after: 10,
    order: OWN_ORDERS[index],
    was_bot: false,
    was_forced: false,
    holding_cost: 4,
    backlog_cost: 0,
    fixed_order_cost: 0,
    purchase_cost: 0,
    total_week_cost: 4,
    cumulative_cost: 21.5,
    production_started: null,
    production_queued: null,
  }));
}

function viewFor(role: Role, over: Partial<PlayerView> = {}): PlayerView {
  const week = typeof over.week === 'number' ? over.week : 6;
  return {
    role,
    week,
    duration_weeks: 36,
    phase: 'DECISION',
    currency_symbol: '$',
    inventory: 27,
    backlog: 0,
    supply_line: 103,
    supply_line_slots: [41, 62],
    supply_line_slot_weeks: [1, 2],
    orders_in_flight: role === 'FACTORY' ? 0 : 40,
    orders_in_flight_slots: role === 'FACTORY' ? [] : [17, 23],
    orders_in_flight_slot_weeks: role === 'FACTORY' ? [] : [1, 2],
    incoming_order: 55,
    last_order: 31,
    settlement: settlementFor(role, week),
    has_submitted: false,
    awaiting_roles: [...ROLE_ORDER],
    own_history: ownHistory(role),
    min_order_quantity: 0,
    max_order_quantity: 500,
    show_supply_line_prominently: true,
    // The Factory's unstarted production, `null` for the others.
    production_queue: role === 'FACTORY' ? 34 : null,
    order_arrival_lead_weeks: 4,
    order_arrival_week: week + 4,
    holding_cost_per_unit_week: 0.5,
    backlog_cost_per_unit_week: 1,
    accumulated_cost: 21.5,
    week_holding_backlog_cost: 4,
    week_order_cost: null,
    ...over,
  };
}

let seq = 0;

function nextSeq(): number {
  seq += 1;
  return seq;
}

function startGame(week = 6): void {
  act(() => {
    const store = useGameStore.getState();
    store.setRoomCode(ROOM);
    store.applyGameStarted({
      seq: nextSeq(),
      week,
      duration_weeks: 36,
      role_to_alias: { RETAILER: 'P1', WHOLESALER: 'P2', DISTRIBUTOR: 'P3', FACTORY: 'P4' },
      bots: [],
      config_public: gameConfig(),
    });
  });
}

function deliverState(view: PlayerView): void {
  act(() => {
    useGameStore.getState().applyYourState({ seq: nextSeq(), ...view });
  });
}

function renderScreen() {
  return render(
    <MemoryRouter initialEntries={[`/game/${ROOM}`]}>
      <Routes>
        <Route path="/game/:roomCode" element={<GameRoomPlaying />} />
      </Routes>
    </MemoryRouter>,
  );
}

/** A started game showing `role`'s week-6 state. */
function renderPlaying(role: Role = 'RETAILER', over: Partial<PlayerView> = {}) {
  startGame(typeof over.week === 'number' ? over.week : 6);
  deliverState(viewFor(role, over));
  return renderScreen();
}

// ---------------------------------------------------------------------------
// DOM and wire helpers
// ---------------------------------------------------------------------------

function norm(text: string | null | undefined): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Rendered text with element boundaries preserved as spaces. `textContent`
 * glues adjacent elements together ("Incoming shipments" + "41" reads as
 * "shipments41"), which silently defeats every `\b`-anchored assertion.
 */
function textOf(node: Node | null | undefined): string {
  if (!node) return '';
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  while (walker.nextNode()) parts.push(walker.currentNode.nodeValue ?? '');
  return norm(parts.join(' '));
}

function bodyText(): string {
  return textOf(document.body);
}

function emitsOf(event: string): Array<Record<string, unknown>> {
  return rec.emits
    .filter((e) => e.event === event)
    .map((e) => (e.payload ?? {}) as Record<string, unknown>);
}

/** Deliver a server -> client event to whatever registered for it. */
function dispatch(event: string, payload?: unknown): void {
  const listeners = [...(rec.listeners.get(event) ?? [])];
  if (listeners.length === 0) {
    throw new Error(
      `Nothing is listening for "${event}". It is a server -> client event, and ` +
        'nothing on the playing screen or in the socket handlers registered for it.',
    );
  }
  act(() => {
    for (const cb of listeners) cb(payload);
  });
}

function smallestMatching(predicate: (text: string, el: HTMLElement) => boolean): HTMLElement | null {
  const matches = Array.from(document.body.querySelectorAll<HTMLElement>('*'))
    .filter((el) => predicate(textOf(el), el))
    .sort((a, b) => textOf(a).length - textOf(b).length);
  return matches[0] ?? null;
}

function blockMatching(re: RegExp, what: string): HTMLElement {
  const found = smallestMatching((text) => re.test(text));
  if (!found) throw new Error(`Nothing rendered "${what}" (${re}).`);
  return found;
}

function orderInput(): HTMLInputElement | null {
  const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input'));
  return inputs.find((i) => i.type === 'number') ?? inputs[0] ?? null;
}

function requireOrderInput(): HTMLInputElement {
  const input = orderInput();
  if (!input) throw new Error('The decision form requires one numeric input for the order quantity.');
  return input;
}

function controlMatching(re: RegExp, what: string): HTMLElement {
  const matches = Array.from(
    document.querySelectorAll<HTMLElement>('button, [role="button"], input, a[href]'),
  )
    .filter((el) => re.test(textOf(el)) || re.test(el.getAttribute('aria-label') ?? ''))
    .sort((a, b) => textOf(a).length - textOf(b).length);
  if (matches.length === 0) throw new Error(`No control for "${what}" (${re}).`);
  return matches[0];
}

function isDisabled(el: HTMLElement): boolean {
  return el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
}

function isNumericText(text: string): boolean {
  return /^-?\d+(?:\.\d+)?$/.test(text.replace(/[\s,]/g, ''));
}

/**
 * The history renders its series as tables, and those tables, not the
 * canvases, are the test surface for the charts.
 * They are the tables that are not the settlement recap. There are two (the
 * stock panel's and the orders panel's), so a "week" row is read across both.
 */
function historyTables(): HTMLElement[] {
  const tables = Array.from(document.querySelectorAll<HTMLElement>('table, [role="table"]')).filter(
    (t) => !/holding cost/i.test(textOf(t)),
  );
  if (tables.length === 0) {
    throw new Error(
      '\u00a72.6a requires the history to render its series as tables as well as canvases; ' +
        `no such table was rendered. The screen rendered: ${bodyText()}`,
    );
  }
  return tables;
}

/** One table's data rows: the ones whose every cell is a number. */
function tableRows(table: HTMLElement): number[][] {
  const rows = Array.from(table.querySelectorAll<HTMLElement>('tr, [role="row"]'));
  const data: number[][] = [];
  for (const row of rows) {
    const cells = Array.from(
      row.querySelectorAll<HTMLElement>('td, th, [role="cell"], [role="rowheader"]'),
    ).map((cell) => textOf(cell));
    if (cells.length > 0 && cells.every(isNumericText)) data.push(cells.map(Number));
  }
  return data;
}

/**
 * One row per closed week: the week, then every table's figures for it, in
 * the order the tables appear. Each table carries its own week column, which
 * is dropped after the first.
 */
function historyRows(): number[][] {
  const perTable = historyTables().map(tableRows);
  const weeks = perTable[0].length;
  const merged: number[][] = [];
  for (let index = 0; index < weeks; index += 1) {
    const row = [...perTable[0][index]];
    for (const rows of perTable.slice(1)) row.push(...rows[index].slice(1));
    merged.push(row);
  }
  return merged;
}

/** The series columns, with the week column dropped. */
function historySeries(): number[][] {
  const rows = historyRows();
  if (rows.length === 0) throw new Error('\u00a72.6a requires one table row per week played.');
  return rows[0].slice(1).map((_, index) => rows.map((row) => row[index + 1]));
}

/** The waiting tick-list: the tightest block that is about waiting and names every role. */
function tickList(): HTMLElement {
  const found = smallestMatching(
    (text) => /waiting/i.test(text) && ROLE_ORDER.every((r) => new RegExp(r, 'i').test(text)),
  );
  if (!found) {
    throw new Error(
      'The waiting state needs a live tick-list naming every role beside the waiting message; ' +
        `the screen rendered: ${bodyText()}`,
    );
  }
  return found;
}

function tickRow(role: Role): HTMLElement {
  const pattern = new RegExp(role, 'i');
  const list = tickList();
  const matches = Array.from(list.querySelectorAll<HTMLElement>('*'))
    .filter((el) => pattern.test(textOf(el)))
    .sort((a, b) => textOf(a).length - textOf(b).length);
  if (matches.length === 0) throw new Error(`The tick-list does not name ${role}.`);
  return matches[0];
}

/** A row's text with the role name removed, so two rows can be compared. */
function tickState(role: Role): string {
  return textOf(tickRow(role))
    .replace(new RegExp(role, 'gi'), '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

async function submitOrder(user: ReturnType<typeof userEvent.setup>, qty: string): Promise<void> {
  const input = requireOrderInput();
  await user.clear(input);
  await user.type(input, qty);
  await user.click(controlMatching(/confirm/i, 'Confirm'));
}

beforeAll(async () => {
  // The mocks above must be in place first, then the socket module builds the
  // client, then the handler module registers against it — `main.tsx`'s order.
  await import('../api/socket');
  await import('../api/socketHandlers');
});

beforeEach(() => {
  seq = 0;
  rec.emits.length = 0;
  act(() => {
    useGameStore.getState().reset();
    // The socket is up; the connection's own tests take it down.
    useGameStore.getState().setConnected(true);
  });
});

// ---------------------------------------------------------------------------
// The RoleBanner
// ---------------------------------------------------------------------------

describe('the banner names the role and both neighbours', () => {
  const chain: Array<[Role, RegExp, RegExp]> = [
    ['RETAILER', /buy[\s\S]{0,40}?wholesaler/i, /sell[\s\S]{0,40}?customer/i],
    ['WHOLESALER', /buy[\s\S]{0,40}?distributor/i, /sell[\s\S]{0,40}?retailer/i],
    ['DISTRIBUTOR', /buy[\s\S]{0,40}?factory/i, /sell[\s\S]{0,40}?wholesaler/i],
  ];

  it.each(chain)('%s buys from and sells to the right neighbours', (role, upstream, downstream) => {
    renderPlaying(role);

    const text = bodyText();
    expect(text).toMatch(new RegExp(role, 'i'));
    expect(text).toMatch(upstream);
    expect(text).toMatch(downstream);
  });

  it('the Factory produces rather than buying, and sells to the Distributor', () => {
    renderPlaying('FACTORY');

    const text = bodyText();
    expect(text).toMatch(/factory/i);
    expect(text).toMatch(/produc/i);
    expect(text).toMatch(/sell[\s\S]{0,40}?distributor/i);
    expect(text).not.toMatch(/buy[\s\S]{0,40}?(retailer|wholesaler|distributor)/i);
  });

  it('names the week and the duration', () => {
    renderPlaying('RETAILER');

    expect(bodyText()).toMatch(/week\s*6\s*of\s*36/i);
  });
});

// ---------------------------------------------------------------------------
// D6, no timer
// ---------------------------------------------------------------------------

describe('nothing on the screen is a timer (D6)', () => {
  it('renders no countdown, deadline or remaining-time text', () => {
    renderPlaying('RETAILER');

    const text = bodyText();
    expect(text).not.toMatch(/countdown/i);
    expect(text).not.toMatch(/\btimer\b/i);
    expect(text).not.toMatch(/time (remaining|left)/i);
    expect(text).not.toMatch(/seconds? (remaining|left)/i);
    expect(text).not.toMatch(/deadline/i);
  });

  it('exposes no element with the timer role', () => {
    renderPlaying('RETAILER');

    expect(document.querySelector('[role="timer"]')).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// The supply line comes first
// ---------------------------------------------------------------------------

describe('the supply line precedes the decision input', () => {
  it('puts the supply line above the order input in document order', () => {
    renderPlaying('RETAILER');

    const supplyLine = blockMatching(/incoming shipment/i, 'the supply line');
    const input = requireOrderInput();

    expect(supplyLine.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// The locked state
// ---------------------------------------------------------------------------

describe('after submitting, the locked state replaces the form', () => {
  async function submitAndLock() {
    const user = userEvent.setup();
    renderPlaying('RETAILER');
    await submitOrder(user, '7');
    // The server echoes the new truth: this role has submitted, and
    // the Distributor and the Factory have not.
    deliverState(
      viewFor('RETAILER', {
        has_submitted: true,
        awaiting_roles: ['DISTRIBUTOR', 'FACTORY'],
      }),
    );
    return user;
  }

  it('shows the submitted-and-waiting message', async () => {
    await submitAndLock();

    const text = bodyText();
    expect(text).toMatch(/order submitted/i);
    expect(text).toMatch(/waiting/i);
  });

  it('shows a tick-list naming all four roles', async () => {
    await submitAndLock();

    const list = textOf(tickList());
    for (const role of ROLE_ORDER) expect(list).toMatch(new RegExp(role, 'i'));
  });

  it('offers "Change my order" (spec §7 Phase B lets a player change until the window closes)', async () => {
    await submitAndLock();

    expect(controlMatching(/change my order/i, 'Change my order')).toBeTruthy();
  });

  it('each role carries a submitted-or-awaiting state of its own', async () => {
    await submitAndLock();

    // Two roles have submitted and two have not, so the two states must read
    // differently; the two roles sharing a state must read the same.
    expect(tickState('DISTRIBUTOR')).toBe(tickState('FACTORY'));
    expect(tickState('WHOLESALER')).not.toBe(tickState('DISTRIBUTOR'));
    expect(tickState('RETAILER')).not.toBe(tickState('DISTRIBUTOR'));
    for (const role of ROLE_ORDER) expect(tickState(role)).not.toBe('');
  });

  it('no row in the tick-list carries a quantity', async () => {
    await submitAndLock();

    // A standalone number token. An alias such as "P1" is a name, not a
    // quantity, and `\b\d+\b` does not match inside it.
    for (const role of ROLE_ORDER) {
      expect(textOf(tickRow(role))).not.toMatch(/\b\d+\b/);
    }
  });

  it('the whole tick-list carries no order quantity', async () => {
    await submitAndLock();

    // 7 is this player's own order; the list is names only, for
    // every role including the one reading it.
    expect(textOf(tickList())).not.toMatch(/\b7\b/);
  });
});

describe('"Change my order" reopens the form, pre-filled', () => {
  it('returns to the form with the submitted quantity already in it', async () => {
    const user = userEvent.setup();
    renderPlaying('RETAILER');
    await submitOrder(user, '7');
    deliverState(
      viewFor('RETAILER', { has_submitted: true, awaiting_roles: ['DISTRIBUTOR', 'FACTORY'] }),
    );

    await user.click(controlMatching(/change my order/i, 'Change my order'));

    expect(requireOrderInput().value).toBe('7');
  });

  it('emits submit_order again with the replacement quantity', async () => {
    const user = userEvent.setup();
    renderPlaying('RETAILER');
    await submitOrder(user, '7');
    deliverState(
      viewFor('RETAILER', { has_submitted: true, awaiting_roles: ['DISTRIBUTOR', 'FACTORY'] }),
    );

    await user.click(controlMatching(/change my order/i, 'Change my order'));
    await submitOrder(user, '9');

    expect(emitsOf('submit_order')).toEqual([
      { room_id: ROOM, week: 6, order: 7 },
      { room_id: ROOM, week: 6, order: 9 },
    ]);
  });
});

describe('TOO_MANY_SUBMISSIONS is explained, and the lock stays', () => {
  /**
   * The code reaches this screen through `useGameStore().lastError`. The
   * `error` event is still delivered over the recorded socket, because that
   * is the real route: the socket handler is what writes the
   * store, and driving the store's writer rather than the store keeps the
   * whole channel under test.
   */
  async function lockThenRefuse() {
    const user = userEvent.setup();
    renderPlaying('RETAILER');
    await submitOrder(user, '7');
    deliverState(
      viewFor('RETAILER', { has_submitted: true, awaiting_roles: ['DISTRIBUTOR', 'FACTORY'] }),
    );
    dispatch('error', {
      message: 'Too many submissions for this week.',
      code: 'TOO_MANY_SUBMISSIONS',
    });
  }

  it('reads the code from the store, registering no listener of its own', () => {
    // "This screen must not register its own `socket.on('error')`
    // listener" — StrictMode double-registers one and a reconnect leaves it
    // stale, which is why the store is the wire's single reader.
    const before = (rec.listeners.get('error') ?? []).length;

    renderPlaying('RETAILER');

    expect((rec.listeners.get('error') ?? []).length).toBe(before);
  });

  it('writes the refusal into the store’s lastError', async () => {
    await lockThenRefuse();

    expect(useGameStore.getState().lastError).toEqual({
      message: 'Too many submissions for this week.',
      code: 'TOO_MANY_SUBMISSIONS',
    });
  });

  it('renders the fixed message', async () => {
    await lockThenRefuse();

    expect(bodyText()).toMatch(
      /You['’]ve changed this order too many times\.?\s*Your last order stands\./i,
    );
  });

  it('leaves the locked state in place', async () => {
    await lockThenRefuse();

    expect(controlMatching(/change my order/i, 'Change my order')).toBeTruthy();
    expect(textOf(tickList())).toMatch(/waiting/i);
  });

  it('does not show that message for some other error code', async () => {
    // The control that keeps the assertion above honest: the copy belongs to
    // TOO_MANY_SUBMISSIONS, not to every `error` the server can send.
    const user = userEvent.setup();
    renderPlaying('RETAILER');
    await submitOrder(user, '7');
    deliverState(
      viewFor('RETAILER', { has_submitted: true, awaiting_roles: ['DISTRIBUTOR', 'FACTORY'] }),
    );

    dispatch('error', { message: 'That week is already closed.', code: 'STALE_WEEK' });

    expect(bodyText()).not.toMatch(/changed this order too many times/i);
  });
});

describe('no other player’s order is ever visible', () => {
  it('shows none of the other three quantities at any point in the week', async () => {
    const user = userEvent.setup();
    const others = ['313', '517', '719'];
    const seen: string[] = [];

    renderPlaying('RETAILER');
    seen.push(bodyText());

    await submitOrder(user, '7');
    seen.push(bodyText());

    deliverState(
      viewFor('RETAILER', { has_submitted: true, awaiting_roles: ['WHOLESALER', 'DISTRIBUTOR', 'FACTORY'] }),
    );
    seen.push(bodyText());

    // The other three submit. `order_submitted` is identity only (spec §11.2).
    const roles: Role[] = ['WHOLESALER', 'DISTRIBUTOR', 'FACTORY'];
    roles.forEach((role, index) => {
      act(() => {
        useGameStore.getState().applyOrderSubmitted({
          seq: nextSeq(),
          week: 6,
          role,
          display_name: `Player ${index + 2}`,
          is_bot: false,
        });
      });
      seen.push(bodyText());
    });

    act(() => {
      useGameStore
        .getState()
        .applyWeekClosed({ seq: nextSeq(), week: 6, next_week: 7, awaiting_roles: [...ROLE_ORDER] });
    });
    seen.push(bodyText());

    act(() => {
      useGameStore.getState().applyYourWeekClosed({
        seq: nextSeq(),
        week: 6,
        record: { ...ownHistory('RETAILER')[5], week: 6, order: 7 },
      });
    });
    seen.push(bodyText());

    deliverState(viewFor('RETAILER', { week: 7, settlement: settlementFor('RETAILER', 7) }));
    seen.push(bodyText());

    for (const snapshot of seen) {
      for (const quantity of others) expect(snapshot).not.toContain(quantity);
    }
  });
});

// ---------------------------------------------------------------------------
// The player's own history, and nobody else's
// ---------------------------------------------------------------------------

describe('the history exposes the player’s own figures, as tables', () => {
  // The fixture holds these two constant: `incoming_order` 8, `supply_line_after` 10.
  const OWN_INCOMING = OWN_INVENTORY.map(() => 8);
  const OWN_SUPPLY_LINE = OWN_INVENTORY.map(() => 10);

  it('renders one row per closed week of own_history in every table', () => {
    renderPlaying('RETAILER');

    expect(historyRows()).toHaveLength(OWN_INVENTORY.length);
    for (const table of historyTables()) {
      expect(tableRows(table)).toHaveLength(OWN_INVENTORY.length);
    }
  });

  it('exposes closing_inventory, closing_backlog, supply_line_after, incoming_order and order', () => {
    renderPlaying('RETAILER');

    const series = historySeries();
    expect(series).toHaveLength(5);
    expect(series.map((column) => column.join(',')).sort()).toEqual(
      [
        OWN_INVENTORY.join(','),
        OWN_BACKLOG.join(','),
        OWN_SUPPLY_LINE.join(','),
        OWN_INCOMING.join(','),
        OWN_ORDERS.join(','),
      ].sort(),
    );
  });

  it('carries nobody else’s figures — every number is one of the five own_history fields', () => {
    renderPlaying('RETAILER');

    const all = historySeries()
      .flat()
      .sort((a, b) => a - b);
    const own = [
      ...OWN_INVENTORY,
      ...OWN_BACKLOG,
      ...OWN_SUPPLY_LINE,
      ...OWN_INCOMING,
      ...OWN_ORDERS,
    ].sort((a, b) => a - b);
    expect(all).toEqual(own);
  });

  it('names no other role in the tables', () => {
    renderPlaying('RETAILER');

    for (const table of historyTables()) {
      const text = textOf(table);
      for (const role of ['WHOLESALER', 'DISTRIBUTOR', 'FACTORY'] as Role[]) {
        expect(text).not.toMatch(new RegExp(role, 'i'));
      }
    }
  });

  it('leaves the tables in the accessibility tree, which is what they are for', () => {
    // Visually hidden, not hidden: a screen reader has to read them.
    renderPlaying('RETAILER');

    for (const table of historyTables()) {
      expect(table.getAttribute('aria-hidden')).not.toBe('true');
      expect(table.hasAttribute('hidden')).toBe(false);
      expect(table.closest('[aria-hidden="true"]')).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// The paused overlay
// ---------------------------------------------------------------------------

describe('PausedOverlay states the server’s reason and disables the form', () => {
  const reason = 'Waiting for the Distributor to reconnect.';

  function pause(): void {
    act(() => {
      useGameStore.getState().applyGamePaused({ seq: nextSeq(), reason });
    });
  }

  /**
   * A confirm control is legitimately disabled while the input is empty, so
   * the order is entered first. Without that, "disabled while paused" would
   * pass against a screen that never enabled it at all.
   */
  async function readyToConfirm(user: ReturnType<typeof userEvent.setup>) {
    renderPlaying('RETAILER');
    const input = requireOrderInput();
    await user.clear(input);
    await user.type(input, '7');
    expect(isDisabled(controlMatching(/confirm/i, 'Confirm'))).toBe(false);
  }

  it('renders the reason the server sent, verbatim', () => {
    renderPlaying('RETAILER');
    pause();

    expect(bodyText()).toContain(reason);
  });

  it('disables the confirm control beneath it', async () => {
    const user = userEvent.setup();
    await readyToConfirm(user);

    pause();

    expect(isDisabled(controlMatching(/confirm/i, 'Confirm'))).toBe(true);
  });

  it('emits nothing while paused', async () => {
    const user = userEvent.setup();
    await readyToConfirm(user);
    pause();

    await user.click(controlMatching(/confirm/i, 'Confirm'));

    expect(emitsOf('submit_order')).toHaveLength(0);
  });

  it('clears the overlay when the host resumes', async () => {
    const user = userEvent.setup();
    await readyToConfirm(user);
    pause();

    act(() => {
      useGameStore.getState().applyGameResumed({ seq: nextSeq() });
    });

    expect(bodyText()).not.toContain(reason);
    expect(isDisabled(controlMatching(/confirm/i, 'Confirm'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Nothing important lives in useState
// ---------------------------------------------------------------------------

describe('the screen rebuilds from a single your_state', () => {
  /**
   * `own_history` is empty for the text comparisons. jsdom has no 2D canvas
   * context, so whether the chart throws and the wrapper degrades with its
   * notice differs between a first mount and a remount in the same
   * test — an artefact of the environment, not of the screen's state. The
   * chart's own content is compared through its hidden table instead, which
   * is deterministic.
   */
  function resyncView(over: Partial<PlayerView> = {}): PlayerView {
    return viewFor('RETAILER', { own_history: [], ...over });
  }

  it('renders identically after a reset and one resync payload', () => {
    startGame(6);
    deliverState(resyncView());
    const first = renderScreen();
    const before = bodyText();
    first.unmount();

    // A refresh: the store starts empty and the server resyncs.
    act(() => {
      useGameStore.getState().reset();
    });
    seq = 0;
    act(() => {
      useGameStore.getState().setRoomCode(ROOM);
    });
    deliverState(resyncView());
    renderScreen();

    expect(bodyText()).toBe(before);
  });

  it('rebuilds the history table from the same single payload', () => {
    startGame(6);
    deliverState(viewFor('RETAILER'));
    const first = renderScreen();
    const before = historyRows();
    first.unmount();

    act(() => {
      useGameStore.getState().reset();
    });
    seq = 0;
    deliverState(viewFor('RETAILER'));
    renderScreen();

    expect(historyRows()).toEqual(before);
    expect(before).toHaveLength(OWN_INVENTORY.length);
  });
});

describe('unmounting and remounting changes nothing', () => {
  it('re-renders identically with the store left intact', () => {
    startGame(6);
    deliverState(viewFor('RETAILER', { own_history: [] }));
    const first = renderScreen();
    const before = bodyText();
    first.unmount();

    renderScreen();

    expect(bodyText()).toBe(before);
  });

  it('keeps the locked state across a remount, because the server owns it', async () => {
    const user = userEvent.setup();
    startGame(6);
    deliverState(viewFor('RETAILER', { own_history: [] }));
    const first = renderScreen();
    await submitOrder(user, '7');
    deliverState(
      viewFor('RETAILER', {
        own_history: [],
        has_submitted: true,
        awaiting_roles: ['DISTRIBUTOR', 'FACTORY'],
      }),
    );
    const before = bodyText();
    first.unmount();

    renderScreen();

    expect(bodyText()).toBe(before);
  });

  it('keeps the history table across a remount', () => {
    startGame(6);
    deliverState(viewFor('RETAILER'));
    const first = renderScreen();
    const before = historyRows();
    first.unmount();

    renderScreen();

    expect(historyRows()).toEqual(before);
  });
});

// ---------------------------------------------------------------------------
// The 3D board — two additions, and no existing test changed
// ---------------------------------------------------------------------------

/**
 * The 3D board is a second board behind the board view seam (D15).
 * Everything above this line is the 2D board, and every one of those tests is
 * unchanged on purpose: **the regression that matters most is that the 3D
 * board changes nothing for a player who never asks for the warehouse**.
 *
 * The toggle test deliberately never lets `Board3D` mount. The whole
 * discipline is that jsdom has no WebGL and the 3D board is therefore asserted
 * as a `SceneModel` object in `Board3D.test.tsx`, never as pixels; this
 * recorder harness has no WebGL either, so the lazy chunk is replaced for the
 * one test that flips the switch. What is being asserted here is the *wiring*
 * — a real button, and `'3D'` in localStorage afterwards — which is exactly
 * the half that cannot be seen from a pure module.
 */
describe('the board seam has a second entry and the default is unmoved', () => {
  it('with no stored preference and no env var, the screen is still the 2D board', () => {
    // setup.ts clears both storage areas before every test, and no test in
    // this file sets VITE_BOARD_VIEW, so this is the untouched default path.
    expect(window.localStorage.getItem('board_view')).toBeNull();

    renderPlaying('RETAILER');

    // The 2D board's own content, rendered synchronously: the settlement
    // recap, the "what you have" panel and the order input. If the seam had
    // resolved to `Board3D` instead, React would have suspended on the lazy
    // chunk and this would be the loading card.
    expect(requireOrderInput()).toBeInTheDocument();
    expect(bodyText()).not.toMatch(/opening the warehouse/i);
    expect(document.querySelector('[aria-label="What you have"]')).not.toBeNull();
  });

  it('a 3D chunk that fails to load falls back to the 2D board, not the app-wide error screen', async () => {
    // What a tab left open across a redeploy sees: the old chunk hash is gone,
    // the SPA rewrite answers with index.html, and the dynamic import rejects.
    // `lazy()` rethrows that rejection where the lazy element renders, so a
    // stub that throws on render reaches the same boundary. (A throwing mock
    // *factory* is not the same test: vitest then falls back to the real
    // module, whose own WebGL fallback renders the 2D board and passes this
    // whether or not anything catches a failed import.)
    //
    // `lazy()` caches its first resolution for the life of the module, so this
    // test must run before the one below stubs the chunk differently.
    let chunkRendered = false;
    vi.doMock('../components/game/views/Board3D', () => ({
      default: (): never => {
        chunkRendered = true;
        throw new Error('Failed to fetch dynamically imported module');
      },
    }));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const user = userEvent.setup();
      renderPlaying('RETAILER');

      await user.click(controlMatching(/switch to the 3d warehouse/i, 'the 2D/3D toggle'));
      // The stubbed chunk takes a while to resolve, and React retries a
      // throwing render before it gives up. Until the error has been reported
      // the screen is still the pre-click board, and the assertions below
      // would pass whether or not anything caught the throw.
      await waitFor(() => expect(chunkRendered).toBe(true));
      await waitFor(
        () =>
          expect(
            consoleError.mock.calls.some((args) =>
              args.some((arg) => String(arg).includes('Failed to fetch dynamically imported module')),
            ),
          ).toBe(true),
        { timeout: 3000 },
      );
      expect(window.localStorage.getItem('board_view')).toBe('3D');

      // The player keeps their week: the 2D board, with its order input, and
      // not the outermost boundary's "Something went wrong".
      await waitFor(() => expect(requireOrderInput()).toBeInTheDocument());
      expect(bodyText()).not.toMatch(/something went wrong/i);
    } finally {
      consoleError.mockRestore();
      vi.doUnmock('../components/game/views/Board3D');
    }
  });

  it('the toggle is a real button, and pressing it stores "3D"', async () => {
    // The lazy chunk, stubbed. `vi.doMock` is not hoisted, so it applies to
    // the dynamic `import()` inside `GameRoomPlaying`'s `lazy()` call — which
    // has not run yet, because nothing in this file has ever asked for 3D.
    // Without it, flipping the switch would load `@react-three/fiber` and
    // mount a `<Canvas>` into a jsdom with no WebGL context.
    vi.doMock('../components/game/views/Board3D', () => ({
      default: (): null => null,
    }));

    try {
      const user = userEvent.setup();
      renderPlaying('RETAILER');

      const toggle = controlMatching(/switch to the 3d warehouse/i, 'the 2D/3D toggle');
      // A real `<button>`, keyboard-operable — not a div with a click handler.
      expect(toggle.tagName).toBe('BUTTON');
      expect(isDisabled(toggle)).toBe(false);

      await user.click(toggle);

      // localStorage, deliberately, and nothing in sessionStorage: section 7
      // of `CLAUDE.md` reserves that area for authority, and a rendering
      // preference grants nothing.
      expect(window.localStorage.getItem('board_view')).toBe('3D');
      expect(window.sessionStorage.getItem('board_view')).toBeNull();
    } finally {
      vi.doUnmock('../components/game/views/Board3D');
    }
  });
});

// ---------------------------------------------------------------------------
// The player's way to the results screen the host sees
// ---------------------------------------------------------------------------

describe('game over: the player can open the results', () => {
  function resultsLink(): HTMLAnchorElement | undefined {
    return Array.from(document.querySelectorAll('a')).find((a) =>
      /see the results/i.test(a.textContent ?? ''),
    );
  }

  it('offers no results link while the game is running', () => {
    renderPlaying('RETAILER');

    expect(resultsLink()).toBeUndefined();
  });

  it('waits for the public_id: no results link, and never by room code, until the game is saved', () => {
    renderPlaying('RETAILER', { phase: 'FINISHED' });

    expect(resultsLink()).toBeUndefined();
    expect(document.body.textContent ?? '').toMatch(/saving the results/i);
    const hrefs = Array.from(document.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).not.toContain(`/results/${ROOM}`);
  });

  it('links to /results/:publicId once game_persisted arrives (D22)', () => {
    renderPlaying('RETAILER', { phase: 'FINISHED' });

    act(() => {
      useGameStore.getState().applyGamePersisted({ seq: nextSeq(), game_id: 'a'.repeat(32) });
    });

    expect(resultsLink()?.getAttribute('href')).toBe(`/results/${'a'.repeat(32)}`);
  });
});

// ---------------------------------------------------------------------------
// A seat the host swapped to a bot can be taken back
// ---------------------------------------------------------------------------

describe('A player the host swapped for a bot can take the role back', () => {
  function seatAsRetailer(): void {
    act(() => {
      useGameStore.setState({
        myAlias: 'P1',
        participants: ROLE_ORDER.map((role, index) => ({
          alias: `P${index + 1}`,
          display_name: role,
          role,
          is_bot: false,
          connected: true,
          is_host: false,
        })),
      });
    });
  }

  it('replaces the order form with a notice and a "Take back my role" button', async () => {
    renderPlaying('RETAILER');
    seatAsRetailer();
    expect(orderInput()).not.toBeNull();

    dispatch('bot_substituted', { seq: nextSeq(), role: 'RETAILER', display_name: 'RETAILER' });

    expect(bodyText()).toMatch(/handed your role to a bot/i);
    expect(orderInput()).toBeNull();

    const user = userEvent.setup();
    await user.click(controlMatching(/take back my role/i, 'Take back my role'));
    expect(emitsOf('reclaim_seat')).toEqual([{ room_id: ROOM }]);

    dispatch('seat_reclaimed', {
      seq: nextSeq(),
      role: 'RETAILER',
      alias: 'P1',
      display_name: 'RETAILER',
    });

    expect(bodyText()).not.toMatch(/handed your role to a bot/i);
    expect(orderInput()).not.toBeNull();
  });

  it('shows nothing when somebody else is swapped', () => {
    renderPlaying('RETAILER');
    seatAsRetailer();

    dispatch('bot_substituted', { seq: nextSeq(), role: 'FACTORY', display_name: 'FACTORY' });

    expect(bodyText()).not.toMatch(/handed your role to a bot/i);
    expect(orderInput()).not.toBeNull();
  });
});

// ---------------------------------------------------------------------------
// A player's page whose resync never landed
// ---------------------------------------------------------------------------

/**
 * The sequences and their `seq`s are as the backend sends them to a page that
 * rejoins, with a later event of another page between them, which makes the
 * page drop the rest.
 */
describe('a player page that missed its resync rejoins', () => {
  const WAITING = 'Waiting for the server to send your position';
  const PUBLIC_ID = 'a'.repeat(32);
  const ALIASES = { RETAILER: 'P1', WHOLESALER: 'P2', DISTRIBUTOR: 'P3', FACTORY: 'P4' };

  beforeEach(() => {
    setSessionToken(ROOM, 'tok-1');
    setDisplayName('Ana');
  });

  function openPage(): void {
    render(
      <MemoryRouter initialEntries={[`/game/${ROOM}`]}>
        <Routes>
          <Route path="/game/:roomCode" element={<GameRoom />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  const joins = () => emitsOf('join');
  const joined = () =>
    dispatch('joined', { alias: 'P1', session_token: 'tok-1', role: 'RETAILER', is_host: false });
  const back = (at: number) =>
    dispatch('participant_reconnected', { seq: at, alias: 'P2', display_name: 'Ben', role: 'WHOLESALER' });
  const lobby = (at: number, state: string) =>
    dispatch('lobby_update', {
      seq: at,
      state,
      host_display_name: 'Host',
      participants: [],
      role_to_alias: ALIASES,
      role_assignment_mode: 'HOST_ASSIGNS',
      can_start: false,
      start_blocked_reason: null,
    });
  const started = (at: number) =>
    dispatch('game_started', {
      seq: at,
      week: 6,
      duration_weeks: 36,
      role_to_alias: ALIASES,
      bots: [],
      config_public: gameConfig(),
    });
  const state = (at: number, over: Partial<PlayerView> = {}) =>
    dispatch('your_state', { seq: at, ...viewFor('RETAILER', over) });
  const persisted = (at: number) => dispatch('game_persisted', { seq: at, game_id: PUBLIC_ID });
  /** The whole answer to a rejoin of a running game, with nothing in between. */
  function answer(at: number): void {
    lobby(at, 'RUNNING');
    joined();
    started(at + 1);
    state(at + 2);
  }

  it('and its board opens', async () => {
    openPage();
    expect(joins()).toHaveLength(1);
    lobby(30, 'RUNNING');
    joined();
    back(47);
    started(31);
    state(32);
    expect(await screen.findByText(WAITING)).toBeInTheDocument();
    expect(joins()).toHaveLength(2);
    expect(joins()[1]).toEqual({ room_id: ROOM, session_token: 'tok-1', display_name: 'Ana' });

    answer(48);
    await waitFor(() => expect(orderInput()).not.toBeNull());
    expect(joins()).toHaveLength(2);
  });

  it('also when only its state landed: it would stay in the lobby of a started game', async () => {
    openPage();
    back(31);
    lobby(29, 'RUNNING');
    joined();
    started(30);
    state(32);
    expect(orderInput()).toBeNull();
    expect(joins()).toHaveLength(2);

    answer(33);
    await waitFor(() => expect(orderInput()).not.toBeNull());
    expect(joins()).toHaveLength(2);
  });

  it('also for the results link of a finished game', async () => {
    openPage();
    lobby(30, 'FINISHED');
    joined();
    state(31, { phase: 'FINISHED' });
    back(47);
    persisted(32);
    expect(await screen.findByText(/saving the results/i)).toBeInTheDocument();
    expect(joins()).toHaveLength(2);

    lobby(48, 'FINISHED');
    joined();
    state(49, { phase: 'FINISHED' });
    persisted(50);
    expect(screen.getByRole('link', { name: 'See the results' })).toHaveAttribute('href', `/results/${PUBLIC_ID}`);
    expect(joins()).toHaveLength(2);
  });

  it('gives up after a few answers that never land, and starts over once one does', async () => {
    openPage();
    lobby(30, 'RUNNING');
    joined();
    back(90);
    for (let at = 31; at < 50; at += 1) state(at);
    expect(joins()).toHaveLength(1 + 5);

    answer(91);
    await waitFor(() => expect(orderInput()).not.toBeNull());
  });

  it('but asks for nothing after a resync in order, the weeks after it and the end of the game', async () => {
    openPage();
    answer(30);
    await waitFor(() => expect(orderInput()).not.toBeNull());
    state(40);
    dispatch('game_finished', { seq: 41, weeks_played: 6, stats: {}, demand_series: [], orders_by_role: {} });
    persisted(42);
    expect(joins()).toHaveLength(1);
  });

  it('but asks for nothing without a seat', () => {
    clearSessionToken(ROOM);
    openPage();
    back(47);
    state(32);
    expect(joins()).toHaveLength(0);
  });
});
