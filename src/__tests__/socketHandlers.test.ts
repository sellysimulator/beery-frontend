/**
 * `src/api/socket.ts` construction options and the `src/api/socketHandlers.ts`
 * side-effect registration.
 *
 * Covers: the socket's construction options, registration before
 * `createRoot`, the seq guard, `host_claimed`, the reconnection emits, a
 * refused handshake, and what the client is allowed to send.
 *
 * Harness: `socket.io-client` is replaced with a recorder, so `socket.ts` is
 * exercised as real, un-mocked code while nothing touches transport. The
 * handlers register themselves against that recorder at import time, exactly as
 * they do in the browser, and the tests drive them by calling what they
 * registered. `firebase/*` is stubbed for the same reason: the socket module
 * reads `auth.currentUser` in its handshake callback.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { useGameStore } from '../store/gameStore';
import {
  getHostSecret,
  setHostSecret,
  getSessionToken,
  setSessionToken,
  isHostForRoom,
  setHostRoom,
  getOrCreateGuestId,
  setDisplayName,
} from '../utils/storage';

type Listener = (...args: unknown[]) => void;

const rec = vi.hoisted(() => ({
  /** every `on(event, cb)` registration, in order */
  registrations: [] as Array<{ event: string; cb: Listener }>,
  /** every `emit(event, payload)` the client made */
  emits: [] as Array<{ event: string; payload: unknown }>,
  /** the options object `io()` was constructed with */
  options: undefined as Record<string, unknown> | undefined,
  url: undefined as unknown,
  connectCalls: 0,
  disconnectCalls: 0,
  /** `connect` / `disconnect` calls, in order */
  calls: [] as string[],
}));

vi.mock('socket.io-client', () => {
  const socket: Record<string, unknown> = {
    id: 'test-sid',
    connected: false,
    on: (event: string, cb: Listener) => {
      rec.registrations.push({ event, cb });
      return socket;
    },
    off: () => socket,
    once: (event: string, cb: Listener) => {
      rec.registrations.push({ event, cb });
      return socket;
    },
    removeAllListeners: () => socket,
    emit: (event: string, payload: unknown) => {
      rec.emits.push({ event, payload });
      return socket;
    },
    connect: () => {
      rec.connectCalls += 1;
      rec.calls.push('connect');
      socket.connected = true;
      return socket;
    },
    disconnect: () => {
      rec.disconnectCalls += 1;
      rec.calls.push('disconnect');
      socket.connected = false;
      return socket;
    },
    io: { engine: { transport: { name: 'websocket' } } },
  };
  const io = (url: unknown, options: Record<string, unknown>) => {
    rec.url = url;
    rec.options = options;
    return socket;
  };
  return { io, default: io, Socket: class {}, Manager: class {} };
});

/** Firebase is configuration, not behaviour, for this file. */
const firebaseStub = vi.hoisted(
  () =>
    (extra: Record<string, unknown> = {}) =>
      new Proxy(
        { ...extra },
        {
          get(target: Record<string, unknown>, prop: string | symbol) {
            if (prop in target) return target[prop as string];
            if (prop === '__esModule') return true;
            // `then` MUST stay undefined: a module namespace with a callable
            // `then` looks like a promise and `await import(...)` never resolves.
            if (typeof prop !== 'string' || prop === 'then') return undefined;
            return vi.fn();
          },
        },
      ),
);

vi.mock('firebase/app', () => firebaseStub({ initializeApp: vi.fn(() => ({ name: 'test' })), getApps: vi.fn(() => []), getApp: vi.fn(() => ({ name: 'test' })) }));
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

const ROOM = 'ABCD12';

/** The `Beery_Frontend` directory, found without assuming how the runner ids modules. */
function projectRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i += 1) {
    if (existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'src'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

/** The listeners the handler module registered, latest registration wins. */
function handler(event: string): Listener {
  const found = [...rec.registrations].reverse().find((r) => r.event === event);
  if (!found) {
    throw new Error(
      `socketHandlers registered no listener for "${event}". ` +
        'The store must be written by socket handlers.',
    );
  }
  return found.cb;
}

function registered(event: string): boolean {
  return rec.registrations.some((r) => r.event === event);
}

function dispatch(event: string, payload?: unknown): void {
  handler(event)(payload);
}

function emitsOf(event: string): unknown[] {
  return rec.emits.filter((e) => e.event === event).map((e) => e.payload);
}

/** What Socket.IO would actually put on the wire: `undefined` keys vanish. */
function onTheWire(payload: unknown): Record<string, unknown> {
  // react-doctor-disable-next-line react-doctor/no-json-parse-stringify-clone -- the JSON round trip is the point: it drops `undefined` keys as the wire does, which structuredClone would keep
  return JSON.parse(JSON.stringify(payload ?? {})) as Record<string, unknown>;
}

/** Recursively collects every object key appearing anywhere in a value. */
function allKeys(value: unknown, acc: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) allKeys(v, acc);
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      acc.push(k);
      allKeys(v, acc);
    }
  }
  return acc;
}

function snapshot(): string {
  return JSON.stringify(useGameStore.getState(), (_k, v) => (typeof v === 'function' ? undefined : v));
}

beforeAll(async () => {
  // Import order matters: the mocks above must be in place first, then the
  // socket module constructs the client, then the handler module registers
  // against it — the same sequence `main.tsx` produces in the browser.
  await import('../api/socket');
  await import('../api/socketHandlers');
});

beforeEach(() => {
  useGameStore.getState().reset();
  rec.emits.length = 0;
  rec.connectCalls = 0;
  rec.disconnectCalls = 0;
  rec.calls.length = 0;
  window.history.pushState({}, '', '/');
});

// ---------------------------------------------------------------------------
// socket.ts construction
// ---------------------------------------------------------------------------

describe('socket construction', () => {
  it('autoConnect is false', () => {
    // With autoConnect true the very first handshake happens before Firebase
    // has restored a persisted session, so a returning signed-in user is
    // silently handed a throwaway guest identity by the server.  [HARD-WON]
    expect(rec.options).toBeDefined();
    expect(rec.options?.autoConnect).toBe(false);
  });

  it('`auth` is a function, not an object', () => {
    // An object freezes the first ID token for the life of the page; a callback
    // re-runs on every reconnect and picks up a refreshed one.
    expect(typeof rec.options?.auth).toBe('function');
    expect(rec.options?.auth).not.toBeNull();
    expect(typeof rec.options?.auth).not.toBe('object');
  });

  it('the auth callback runs again on a second connect, re-reading identity', () => {
    const auth = rec.options?.auth as (cb: (payload: Record<string, unknown>) => void) => void;

    const first = vi.fn();
    auth(first);
    expect(first).toHaveBeenCalledTimes(1);

    // Identity changes between the two connects (this is a guest minting an id).
    const guestId = getOrCreateGuestId();

    const second = vi.fn();
    auth(second);
    expect(second).toHaveBeenCalledTimes(1);

    const firstPayload = first.mock.calls[0]?.[0] as Record<string, unknown>;
    const secondPayload = second.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(firstPayload.guestId ?? null).toBeNull();
    expect(secondPayload.guestId).toBe(guestId);
  });

  it('does not disable TLS verification (a Node-only option, useless in a browser)', () => {
    expect(rec.options).not.toHaveProperty('rejectUnauthorized');
  });

  it('never puts a secret in the handshake options themselves', () => {
    const keys = allKeys(rec.options ?? {}).map((k) => k.toLowerCase());
    expect(keys).not.toContain('host_secret');
    expect(keys).not.toContain('session_token');
    expect(keys).not.toContain('identity');
  });
});

// ---------------------------------------------------------------------------
// main.tsx registration order
// ---------------------------------------------------------------------------

describe('socketHandlers is imported before createRoot', () => {
  const source = readFileSync(join(projectRoot(), 'src', 'main.tsx'), 'utf8');

  it('main.tsx imports the handler module for its side effect', () => {
    expect(source).toMatch(/socketHandlers/);
  });

  it('the import precedes the createRoot call', () => {
    // Under StrictMode a component-mounted handler registers twice and every
    // event is applied twice.
    const importIndex = source.search(/import\s+(?:[^;]*from\s+)?['"][^'"]*socketHandlers['"]/);
    const createRootIndex = source.search(/createRoot\s*\(/);

    expect(importIndex).toBeGreaterThanOrEqual(0);
    expect(createRootIndex).toBeGreaterThanOrEqual(0);
    expect(importIndex).toBeLessThan(createRootIndex);
  });
});

// ---------------------------------------------------------------------------
// Handler registration
// ---------------------------------------------------------------------------

describe('socketHandlers registers the wire contract', () => {
  it('listens for the lifecycle events', () => {
    for (const event of ['connect', 'connect_error']) {
      expect(registered(event)).toBe(true);
    }
  });

  it('listens for every server -> client event of the lobby', () => {
    for (const event of [
      'joined',
      'host_claimed',
      'join_error',
      'lobby_update',
      'config_updated',
      'roles_assigned',
      'game_started',
    ]) {
      expect(`${event}:${registered(event)}`).toBe(`${event}:true`);
    }
  });

  it('listens for every server -> client event of the play loop', () => {
    for (const event of [
      'your_state',
      'host_state',
      'order_submitted',
      'week_closed',
      'your_week_closed',
      'game_paused',
      'game_resumed',
      'participant_disconnected',
      'participant_reconnected',
      'host_disconnected',
      'host_reconnected',
      'bot_substituted',
      'seat_reclaimed',
      'game_finished',
      'game_persisted',
      'error',
    ]) {
      expect(`${event}:${registered(event)}`).toBe(`${event}:true`);
    }
  });

  it('registers each event exactly once — module side effect, not a component effect', () => {
    const counts = new Map<string, number>();
    for (const r of rec.registrations) counts.set(r.event, (counts.get(r.event) ?? 0) + 1);
    for (const [event, count] of counts) {
      expect(`${event}:${count}`).toBe(`${event}:1`);
    }
  });
});

describe('the error event: failures versus expected refusals', () => {
  it('raises a real failure as an error alert', () => {
    dispatch('error', { message: 'Not your turn.', code: 'NOT_IN_ROOM' });

    const alerts = useGameStore.getState().alerts;
    expect(alerts[alerts.length - 1]).toMatchObject({ kind: 'error', message: 'Not your turn.' });
    expect(useGameStore.getState().lastError?.code).toBe('NOT_IN_ROOM');
  });

  it('raises no alert for GAME_FINISHED — an order that raced the end is not a failure', () => {
    const before = useGameStore.getState().alerts.length;

    dispatch('error', { message: 'The game has finished.', code: 'GAME_FINISHED' });

    expect(useGameStore.getState().alerts).toHaveLength(before);
    expect(useGameStore.getState().lastError?.code).toBe('GAME_FINISHED');
  });
});

// ---------------------------------------------------------------------------
// seq guard
// ---------------------------------------------------------------------------

describe('seq guard', () => {
  it('a higher seq updates the store and lastSeq', () => {
    const before = snapshot();

    dispatch('week_closed', { seq: 5, week: 3, next_week: 4, awaiting_roles: ['RETAILER'] });

    expect(useGameStore.getState().lastSeq).toBe(5);
    expect(snapshot()).not.toBe(before);
  });

  it('a lower seq leaves the store completely unchanged', () => {
    dispatch('week_closed', { seq: 5, week: 3, next_week: 4, awaiting_roles: ['RETAILER'] });
    const after5 = snapshot();

    dispatch('week_closed', { seq: 2, week: 1, next_week: 2, awaiting_roles: ['FACTORY', 'RETAILER'] });

    expect(snapshot()).toBe(after5);
    expect(useGameStore.getState().lastSeq).toBe(5);
  });

  it('an equal seq is a duplicate and is dropped too', () => {
    dispatch('week_closed', { seq: 5, week: 3, next_week: 4, awaiting_roles: ['RETAILER'] });
    const after5 = snapshot();

    dispatch('week_closed', { seq: 5, week: 9, next_week: 10, awaiting_roles: [] });

    expect(snapshot()).toBe(after5);
  });

  it('a stale event does not rewind the UI after a resync', () => {
    dispatch('week_closed', { seq: 12, week: 6, next_week: 7, awaiting_roles: ['FACTORY'] });
    expect(useGameStore.getState().lastSeq).toBe(12);

    // The straggler from before the reconnect finally arrives.
    dispatch('week_closed', { seq: 4, week: 2, next_week: 3, awaiting_roles: [] });

    expect(useGameStore.getState().lastSeq).toBe(12);
    expect(useGameStore.getState().awaitingRoles).toEqual(['FACTORY']);
  });

  it('applies the documented pause/resume mapping in seq order', () => {
    dispatch('game_paused', { seq: 3, reason: 'P2 disconnected' });

    expect(useGameStore.getState().paused).toBe(true);
    expect(useGameStore.getState().pausedReason).toBe('P2 disconnected');

    dispatch('game_resumed', { seq: 4 });

    expect(useGameStore.getState().paused).toBe(false);
    expect(useGameStore.getState().lastSeq).toBe(4);
  });
});

// ---------------------------------------------------------------------------
// host presence: an alert, never a pause
// ---------------------------------------------------------------------------

describe('the final week_closed', () => {
  it('keeps the closed week when next_week is null, so the play screen can end', () => {
    dispatch('week_closed', { seq: 7, week: 36, next_week: null, awaiting_roles: [] });

    expect(useGameStore.getState().week).toBe(36);
  });
});

describe('host_disconnected / host_reconnected', () => {
  it('a host drop alerts every player and does not pause', () => {
    dispatch('host_disconnected', { seq: 3 });

    const state = useGameStore.getState();
    expect(state.paused).toBe(false);
    expect(state.lastSeq).toBe(3);
    expect(state.alerts).toHaveLength(1);
    expect(state.alerts[0].kind).toBe('info');
    expect(state.alerts[0].message).toMatch(/host disconnected/i);
    expect(state.alerts[0].timeoutMs).toBe(10_000);
  });

  it('the return replaces the drop alert rather than stacking beside it', () => {
    dispatch('host_disconnected', { seq: 3 });
    dispatch('host_reconnected', { seq: 4 });

    const alerts = useGameStore.getState().alerts;
    expect(alerts).toHaveLength(1);
    expect(alerts[0].message).toMatch(/host is back/i);
  });

  it('a duplicate seq does not alert twice', () => {
    dispatch('host_disconnected', { seq: 3 });
    dispatch('host_disconnected', { seq: 3 });

    expect(useGameStore.getState().alerts).toHaveLength(1);
  });

  it("the host's own tab is not told about itself", () => {
    useGameStore.getState().setIsHost(true);

    dispatch('host_reconnected', { seq: 5 });

    expect(useGameStore.getState().alerts).toEqual([]);
    expect(useGameStore.getState().lastSeq).toBe(5);
  });
});

// ---------------------------------------------------------------------------
// host_claimed
// ---------------------------------------------------------------------------

describe('host_claimed re-arms the tab', () => {
  it('writes the secret with setHostSecret and marks the tab host for that room', () => {
    expect(getHostSecret(ROOM)).toBeNull();
    expect(isHostForRoom(ROOM)).toBe(false);

    dispatch('host_claimed', { room_id: ROOM, host_secret: 'hs-from-server' });

    expect(getHostSecret(ROOM)).toBe('hs-from-server');
    expect(isHostForRoom(ROOM)).toBe(true);
  });

  it('keeps the secret out of localStorage and out of the store', () => {
    dispatch('host_claimed', { room_id: ROOM, host_secret: 'hs-from-server' });

    expect(window.sessionStorage.getItem('x')).toBeNull(); // sanity: areas are real
    expect(JSON.stringify(window.localStorage)).not.toContain('hs-from-server');
    expect(snapshot()).not.toContain('hs-from-server');
  });
});

// ---------------------------------------------------------------------------
// reconnection emits
// ---------------------------------------------------------------------------

describe('reconnection', () => {
  it('at /host/:roomCode with NO stored secret, join_waiting is still emitted', () => {
    // A client that guards this emit on `getHostSecret(roomCode) !== null`
    // silently disables D18's entire recovery path, and the symptom is a
    // permanently paused game — not a client-side error.
    window.history.pushState({}, '', `/host/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    expect(getHostSecret(ROOM)).toBeNull();

    dispatch('connect');

    const payloads = emitsOf('join_waiting') as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThanOrEqual(1);
    for (const payload of payloads) {
      expect(payload.room_id).toBe(ROOM);
      expect(onTheWire(payload)).not.toHaveProperty('host_secret');
    }
  });

  it('carries the stored host_secret when there is one', () => {
    window.history.pushState({}, '', `/host/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setHostSecret(ROOM, 'hs-stored');
    setHostRoom(ROOM);

    dispatch('connect');

    const payloads = emitsOf('join_waiting') as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThanOrEqual(1);
    for (const payload of payloads) {
      expect(payload.room_id).toBe(ROOM);
      expect(payload.host_secret).toBe('hs-stored');
    }
  });

  it('emits join with the stored session_token on a player route', () => {
    window.history.pushState({}, '', `/game/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setSessionToken(ROOM, 'tok-stored');

    dispatch('connect');

    const payloads = emitsOf('join') as Array<Record<string, unknown>>;
    // A shell may also emit `join` on mount, so a cold load can produce
    // two. That is intended — `join` is idempotent by identity — and every one
    // of them must carry the same credentials.
    expect(payloads.length).toBeGreaterThanOrEqual(1);
    for (const payload of payloads) {
      expect(payload.room_id).toBe(ROOM);
      expect(payload.session_token).toBe('tok-stored');
    }
    expect(emitsOf('join_waiting')).toHaveLength(0);
  });

  it('a first-time player is not joined on connect: the name form sends the first join', () => {
    // Without this room's session_token the browser has never been seated
    // here. Joining on connect would create the seat before the player chose a
    // name, and the server keeps the name a seat was created with (spec §4.1).
    window.history.pushState({}, '', `/game/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setDisplayName('Ana Maria');

    dispatch('connect');

    expect(emitsOf('join')).toHaveLength(0);
    expect(emitsOf('join_waiting')).toHaveLength(0);
  });

  it('carries the stored display name, so a reconnect does not drop it', () => {
    window.history.pushState({}, '', `/game/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setSessionToken(ROOM, 'tok-stored');
    setDisplayName('Ana Maria');

    dispatch('connect');

    const payloads = emitsOf('join') as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThanOrEqual(1);
    for (const payload of payloads) {
      expect(payload.display_name).toBe('Ana Maria');
      expect(payload.session_token).toBe('tok-stored');
    }
  });

  it('puts no display_name on the wire when none is stored', () => {
    window.history.pushState({}, '', `/game/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setSessionToken(ROOM, 'tok-stored');

    dispatch('connect');

    const payloads = emitsOf('join') as Array<Record<string, unknown>>;
    expect(payloads.length).toBeGreaterThanOrEqual(1);
    for (const payload of payloads) {
      expect(onTheWire(payload)).not.toHaveProperty('display_name');
    }
  });

  it('the display name is never sent on join_waiting as a credential', () => {
    window.history.pushState({}, '', `/host/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    setHostSecret(ROOM, 'hs-stored');
    setDisplayName('Ana Maria');

    dispatch('connect');

    // The host's name reaches the room through `join_waiting`'s server-side
    // record, never as something that proves authority.
    for (const payload of emitsOf('join_waiting') as Array<Record<string, unknown>>) {
      expect(payload.host_secret).toBe('hs-stored');
    }
  });

  it('joined stores the session_token per room and puts the alias in the store', () => {
    useGameStore.setState({ roomCode: ROOM });

    dispatch('joined', { alias: 'P3', session_token: 'tok-abc', role: 'RETAILER', is_host: false });

    expect(useGameStore.getState().myAlias).toBe('P3');
    expect(getSessionToken(ROOM)).toBe('tok-abc');
    // The token is used only in the join emit, never shown.
    expect(snapshot()).not.toContain('tok-abc');
  });

  it('emits nothing when there is no room to rejoin', () => {
    dispatch('connect');
    expect(rec.emits).toHaveLength(0);
  });
});

describe('join_error reaches the store, not a component listener', () => {
  it('writes the refusal to joinError', () => {
    dispatch('join_error', { message: 'You are not the host of this room.' });

    expect(useGameStore.getState().joinError).toBe('You are not the host of this room.');
  });

  it('is not gated on seq — it carries none', () => {
    dispatch('week_closed', { seq: 30, week: 10, next_week: 11, awaiting_roles: [] });

    dispatch('join_error', { message: 'Room not found.' });

    expect(useGameStore.getState().joinError).toBe('Room not found.');
    expect(useGameStore.getState().lastSeq).toBe(30);
  });

  it('a refused host claim does not retry the emit', () => {
    window.history.pushState({}, '', `/host/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM });
    dispatch('connect');
    const afterConnect = rec.emits.length;

    // On join_error this tab genuinely is not the host: surface the recovery
    // screen rather than retrying.
    dispatch('join_error', { message: 'You are not the host of this room.' });

    expect(rec.emits).toHaveLength(afterConnect);
    expect(useGameStore.getState().joinError).toBeTruthy();
  });

  it('the lobby refusal never becomes a host_secret', () => {
    dispatch('join_error', { message: 'You are not the host of this room.' });

    expect(getHostSecret(ROOM)).toBeNull();
    expect(isHostForRoom(ROOM)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// connect_error
// ---------------------------------------------------------------------------

describe('a refused handshake is surfaced, once', () => {
  it('sets connectionError and raises exactly one alert across five retries', () => {
    // Socket.IO retries automatically, without end. Five retries
    // must not become five toasts, and a silent failure must not become a page
    // that never connects.
    for (let i = 0; i < 5; i += 1) {
      dispatch('connect_error', { message: 'Unauthorized' });
    }

    const state = useGameStore.getState();
    expect(state.connectionError).toBeTruthy();
    expect(typeof state.connectionError).toBe('string');
    expect(state.alerts).toHaveLength(1);

    // This is fixed: a single alert of kind 'error', with `connectionError`
    // set to its message.
    const alert = state.alerts[0];
    expect(typeof alert.id).toBe('string');
    expect(alert.id.length).toBeGreaterThan(0);
    expect(alert.kind).toBe('error');
    expect(typeof alert.message).toBe('string');
    expect(alert.message.length).toBeGreaterThan(0);
    expect([alert.message, 'Unauthorized']).toContain(state.connectionError);
  });

  it('the alert it raises can be dismissed by its id', () => {
    // A successful connect rearms the dedup guard, so this failure is a new
    // one rather than a suppressed repeat of the previous test's.
    dispatch('connect');
    dispatch('connect_error', { message: 'Unauthorized' });

    const alert = useGameStore.getState().alerts[0];
    useGameStore.getState().dismissAlert(alert.id);

    expect(useGameStore.getState().alerts).toHaveLength(0);
  });

  it('a successful connect clears the error so a later failure is visible again', () => {
    dispatch('connect_error', { message: 'Unauthorized' });
    expect(useGameStore.getState().connectionError).toBeTruthy();

    dispatch('connect');
    expect(useGameStore.getState().connectionError).toBeNull();

    dispatch('connect_error', { message: 'xhr poll error' });
    expect(useGameStore.getState().connectionError).toBeTruthy();
  });
});

describe('cold start: the backend wakes up after the socket first failed', () => {
  it('a successful connect takes down the "could not reach" alert it raised', () => {
    // The socket connects while the backend is still asleep behind the wake-up
    // screen. Once it does get through, the toast must not outlive the outage.
    dispatch('connect');
    useGameStore.getState().reset();
    dispatch('connect_error', { message: 'xhr poll error' });
    dispatch('connect_error', { message: 'xhr poll error' });
    expect(useGameStore.getState().alerts).toHaveLength(1);

    dispatch('connect');
    expect(useGameStore.getState().alerts).toHaveLength(0);
    expect(useGameStore.getState().connectionError).toBeNull();
  });

  it('a connect leaves unrelated alerts alone', () => {
    dispatch('connect');
    useGameStore.getState().reset();
    useGameStore.getState().addAlert({ kind: 'error', message: 'Room is full.' });
    dispatch('connect_error', { message: 'xhr poll error' });

    dispatch('connect');
    expect(useGameStore.getState().alerts.map((a) => a.message)).toEqual(['Room is full.']);
  });
});

describe('reconnection never gives up, and the screens say so', () => {
  async function mockSocket(): Promise<Record<string, unknown>> {
    return (await import('../api/socket')).socket as unknown as Record<string, unknown>;
  }

  it('Socket.IO retries forever, backing off to at most 10 s', () => {
    // A fixed count ran out inside a free-tier cold start and left the page
    // dead behind a screen that said the server was up.
    expect(rec.options).not.toHaveProperty('reconnectionAttempts');
    expect(rec.options?.reconnection).toBe(true);
    expect(rec.options?.reconnectionDelayMax).toBe(10_000);
  });

  it('a drop after a working connection raises `reconnecting` until the socket is back', () => {
    dispatch('connect');
    expect(useGameStore.getState().reconnecting).toBe(false);

    dispatch('disconnect', 'transport close');
    expect(useGameStore.getState().reconnecting).toBe(true);

    dispatch('connect');
    expect(useGameStore.getState().reconnecting).toBe(false);
  });

  it('`connected` is true only while the socket is up, own disconnects included', () => {
    dispatch('connect');
    expect(useGameStore.getState().connected).toBe(true);
    dispatch('disconnect', 'io client disconnect');
    expect(useGameStore.getState().connected).toBe(false);
    expect(useGameStore.getState().reconnecting).toBe(false);
    dispatch('connect');
    dispatch('disconnect', 'transport close');
    expect(useGameStore.getState().connected).toBe(false);
    dispatch('connect');
    expect(useGameStore.getState().connected).toBe(true);
  });

  it("the page's own disconnect (AuthContext's reconnect) announces nothing", () => {
    dispatch('connect');
    dispatch('disconnect', 'io client disconnect');
    expect(useGameStore.getState().reconnecting).toBe(false);
  });

  it('a store reset for another room keeps the connection state', () => {
    dispatch('connect');
    useGameStore.getState().setRoomCode('ROOMAA');
    dispatch('disconnect', 'ping timeout');
    useGameStore.getState().setRoomCode('ROOMBB');
    expect(useGameStore.getState().reconnecting).toBe(true);
    dispatch('connect');
  });

  it('a refused handshake while signed in is retried every few seconds, never as a guest', async () => {
    const { auth } = await import('../../firebase');
    const { SIGNED_IN_RETRY_DELAY_MS } = await import('../api/socketHandlers');
    const socket = await mockSocket();
    vi.useFakeTimers();
    (auth as unknown as { currentUser: unknown }).currentUser = { uid: 'u1' };
    try {
      dispatch('connect');
      useGameStore.getState().reset();
      socket.connected = false;
      dispatch('connect_error', { message: 'Connection rejected by server' });
      // It is being retried, so it says so; no sign-out advice.
      expect(useGameStore.getState().connectionError).toBe('Could not reach the game server. Retrying…');
      expect(useGameStore.getState().alerts).toEqual([
        expect.objectContaining({ kind: 'info', message: 'Could not reach the game server. Retrying…' }),
      ]);

      vi.advanceTimersByTime(SIGNED_IN_RETRY_DELAY_MS - 1);
      expect(rec.connectCalls).toBe(0);
      vi.advanceTimersByTime(1);
      expect(rec.connectCalls).toBe(1);

      // Signed out meanwhile: the next refusal is not retried.
      socket.connected = false;
      (auth as unknown as { currentUser: unknown }).currentUser = null;
      dispatch('connect_error', { message: 'Connection rejected by server' });
      vi.advanceTimersByTime(60_000);
      expect(rec.connectCalls).toBe(1);
    } finally {
      (auth as unknown as { currentUser: unknown }).currentUser = null;
      vi.useRealTimers();
      dispatch('connect');
    }
  });

  it('a signed-in user whose ID token cannot be fetched sends no identity at all', async () => {
    const { auth } = await import('../../firebase');
    getOrCreateGuestId();
    (auth as unknown as { currentUser: unknown }).currentUser = {
      getIdToken: () => Promise.reject(new Error('network')),
    };
    try {
      const authCallback = rec.options?.auth as (cb: (p: Record<string, unknown>) => void) => void;
      const payload = await new Promise<Record<string, unknown>>((resolve) => authCallback(resolve));
      expect(payload).toEqual({ idToken: null, guestId: null });
    } finally {
      (auth as unknown as { currentUser: unknown }).currentUser = null;
    }
  });

  it('a guest still sends the guest id', async () => {
    const guestId = getOrCreateGuestId();
    const authCallback = rec.options?.auth as (cb: (p: Record<string, unknown>) => void) => void;
    const payload = await new Promise<Record<string, unknown>>((resolve) => authCallback(resolve));
    expect(payload).toEqual({ idToken: null, guestId });
  });
});

describe('a tab that moves off a room leaves it at once', () => {
  function lobbyUpdate(seq: number, state: string) {
    return {
      seq,
      state,
      host_display_name: 'Host',
      participants: [],
      role_to_alias: { RETAILER: null, WHOLESALER: null, DISTRIBUTOR: null, FACTORY: null },
      role_assignment_mode: 'HOST_ASSIGNS',
      seats_total: 4,
      config_locked: false,
      can_start: false,
      start_blocked_reason: 'Waiting for players.',
    };
  }

  async function connectedSocket(): Promise<Record<string, unknown>> {
    const socket = (await import('../api/socket')).socket as unknown as Record<string, unknown>;
    socket.connected = true;
    dispatch('connect');
    return socket;
  }

  it('reconnects the socket the moment the store starts over, and the new room applies from seq 1', async () => {
    // A late event of the old room carries its high `seq`; heard after the
    // reset it would make the store drop every event of the new room. A
    // player on the new room's name form sends no `join`, so nothing else
    // would take the socket out of the old room.
    await connectedSocket();
    useGameStore.getState().setRoomCode('ROOMAA');
    dispatch('lobby_update', lobbyUpdate(40, 'FINISHED'));
    rec.calls.length = 0;

    useGameStore.getState().setRoomCode('ROOMBB');

    // Synchronous with the reset: no event of the old connection can land
    // in between (Socket.IO stops delivering them at `disconnect()`).
    expect(rec.calls).toEqual(['disconnect', 'connect']);
    expect(useGameStore.getState().lastSeq).toBe(0);
    dispatch('connect');
    dispatch('lobby_update', lobbyUpdate(1, 'LOBBY'));
    expect(useGameStore.getState().roomState).toBe('LOBBY');
    expect(useGameStore.getState().lastSeq).toBe(1);
  });

  it('also when the tab leaves its room for none (the dashboard, a leave)', async () => {
    await connectedSocket();
    useGameStore.getState().setRoomCode('ROOMAA');
    rec.calls.length = 0;

    useGameStore.getState().reset();

    expect(rec.calls).toEqual(['disconnect', 'connect']);
  });

  it('not for the first room, the same room, or a socket that is down', async () => {
    const socket = await connectedSocket();
    useGameStore.getState().setRoomCode('ROOMAA');
    useGameStore.getState().setRoomCode('ROOMAA');
    expect(rec.calls).toEqual([]);

    // Down: its reconnection is a new connection, in no room, anyway.
    socket.connected = false;
    useGameStore.getState().setRoomCode('ROOMBB');
    expect(rec.calls).toEqual([]);
    socket.connected = true;
  });
});

// ---------------------------------------------------------------------------
// what the client is allowed to send
// ---------------------------------------------------------------------------

describe('per-week records arrive on your_week_closed', () => {
  it('applies a record for the open week behind the seq gate', () => {
    // The player's own record list is `own_history` (spec §8.8); the payload is
    // `{seq, week, record}` and carries that role's own WeekRecord only.
    dispatch('your_state', {
      seq: 3,
      week: 1,
      role: 'RETAILER',
      own_history: [],
      inventory: 12,
      backlog: 4,
      accumulated_cost: 137.5,
      supply_line: 8,
      supply_line_slots: [4, 6],
      incoming_order: 4,
      last_order: 4,
      has_submitted: false,
      awaiting_roles: ['RETAILER'],
    });

    dispatch('your_week_closed', {
      seq: 4,
      week: 1,
      record: { week: 1, inventory: 12, backlog: 4, total_week_cost: 9.5 },
    });

    expect(useGameStore.getState().lastSeq).toBe(4);
  });

  it('drops a duplicate record for a week already applied', () => {
    dispatch('your_state', {
      seq: 3,
      week: 1,
      role: 'RETAILER',
      own_history: [],
      inventory: 12,
      backlog: 4,
      accumulated_cost: 137.5,
      supply_line: 8,
      supply_line_slots: [4, 6],
      incoming_order: 4,
      last_order: 4,
      has_submitted: false,
      awaiting_roles: ['RETAILER'],
    });
    dispatch('your_week_closed', { seq: 4, week: 1, record: { week: 1, total_week_cost: 9.5 } });
    const afterFirst = snapshot();

    dispatch('your_week_closed', { seq: 4, week: 1, record: { week: 1, total_week_cost: 9.5 } });

    expect(snapshot()).toBe(afterFirst);
  });
});

describe('what the client sends back', () => {
  /** Drives a full, realistic session so the emit log is worth scanning. */
  function driveASession(): void {
    window.history.pushState({}, '', `/host/${ROOM}`);
    useGameStore.setState({ roomCode: ROOM, isHost: true });
    setHostSecret(ROOM, 'hs-stored');
    setHostRoom(ROOM);

    dispatch('connect');
    dispatch('host_claimed', { room_id: ROOM, host_secret: 'hs-rotated' });
    dispatch('lobby_update', {
      seq: 1,
      state: 'LOBBY',
      host_display_name: 'Host',
      participants: [{ alias: 'P1', display_name: 'Ana', role: 'RETAILER', is_bot: false, connected: true, is_host: false }],
      role_to_alias: { RETAILER: 'P1', WHOLESALER: null, DISTRIBUTOR: null, FACTORY: null },
      role_assignment_mode: 'HOST_ASSIGNS',
      seats_total: 4,
      config_locked: false,
      can_start: false,
      start_blocked_reason: 'Waiting for 3 more players.',
    });
    dispatch('game_started', {
      seq: 2,
      week: 1,
      duration_weeks: 20,
      role_to_alias: { RETAILER: 'P1', WHOLESALER: null, DISTRIBUTOR: null, FACTORY: null },
      bots: ['WHOLESALER'],
      config_public: { weeks: 20 },
    });
    // Private, server-owned numbers land in the store. This is a stand-in
    // `player_view` carrying private fields;
    // what matters here is only that private numbers went IN.
    dispatch('your_state', {
      seq: 3,
      week: 1,
      role: 'RETAILER',
      own_history: [],
      inventory: 12,
      backlog: 4,
      accumulated_cost: 137.5,
      supply_line: 8,
      supply_line_slots: [4, 6],
      incoming_order: 4,
      last_order: 4,
      has_submitted: false,
      awaiting_roles: ['RETAILER'],
    });
    dispatch('week_closed', { seq: 5, week: 1, next_week: 2, awaiting_roles: ['RETAILER'] });
    // ...and must not come back out on the next reconnect.
    dispatch('connect');
  }

  it('never sends a host flag — only the host_secret proves authority', () => {
    driveASession();

    const keys = allKeys(rec.emits.map((e) => e.payload)).map((k) => k.toLowerCase());
    expect(keys).not.toContain('is_host');
    expect(keys).not.toContain('ishost');
    expect(keys).not.toContain('host');

    // The one credential the client is allowed to present.
    expect(keys).toContain('host_secret');
  });

  it('never sends a client-computed total or any private quantity back', () => {
    driveASession();

    const keys = allKeys(rec.emits.map((e) => e.payload)).map((k) => k.toLowerCase());
    for (const forbidden of [
      'accumulated_cost',
      'accumulatedcost',
      'inventory',
      'backlog',
      'supply_line',
      'week_cost',
      'total_week_cost',
      'week_holding_backlog_cost',
      'week_order_cost',
      'total',
      'balance',
      'cost',
      'stats',
    ]) {
      expect(keys).not.toContain(forbidden);
    }
  });

  it('never sends the server-only identity', () => {
    driveASession();

    const keys = allKeys(rec.emits.map((e) => e.payload)).map((k) => k.toLowerCase());
    expect(keys).not.toContain('identity');
    expect(keys).not.toContain('guest_id');
    expect(keys).not.toContain('idtoken');
  });

  it('every emitted payload carries room_id', () => {
    driveASession();

    for (const { event, payload } of rec.emits) {
      expect(`${event}:${(payload as Record<string, unknown>)?.room_id}`).toBe(`${event}:${ROOM}`);
    }
  });
});

// ---------------------------------------------------------------------------
// the backend's abuse limits (app/core/abuse.py, app/sockets/errors.py)
// ---------------------------------------------------------------------------

describe('abuse limits: rate-limited events and the socket cap', () => {
  const SERVER_RATE_LIMITED = 'Too many requests. Please slow down and try again.';
  const FRIENDLY_RATE_LIMITED =
    'Too many actions from your network in a short time. Please wait a moment and try again.';
  const CAP_REFUSED = 'Too many connections from your network. Try again in a minute.';
  const GENERIC_REFUSED = 'Connection rejected by server';
  const CAP_RETRYING = 'Too many connections from your network. Retrying…';

  async function mockSocket(): Promise<Record<string, unknown>> {
    return (await import('../api/socket')).socket as unknown as Record<string, unknown>;
  }

  it('RATE_LIMITED on `error` shows the friendly text and keeps the code', () => {
    dispatch('error', { message: SERVER_RATE_LIMITED, code: 'RATE_LIMITED' });

    const state = useGameStore.getState();
    expect(state.alerts.at(-1)).toMatchObject({ kind: 'error', message: FRIENDLY_RATE_LIMITED });
    expect(state.lastError).toEqual({ message: FRIENDLY_RATE_LIMITED, code: 'RATE_LIMITED' });
  });

  it('a rate-limited join_error alerts but is not a refusal (no host-recovery screen)', () => {
    dispatch('join_error', { message: SERVER_RATE_LIMITED });

    const state = useGameStore.getState();
    expect(state.alerts.at(-1)).toMatchObject({ kind: 'error', message: FRIENDLY_RATE_LIMITED });
    expect(state.joinError).toBeNull();
  });

  it('classifies a refusal by its message: the cap text is cap, any other is auth', async () => {
    const { classifyConnectError, CAP_REFUSAL_MESSAGE } = await import('../api/socketHandlers');
    expect(CAP_REFUSAL_MESSAGE).toBe(CAP_REFUSED);
    expect(classifyConnectError(CAP_REFUSED)).toBe('cap');
    expect(classifyConnectError(GENERIC_REFUSED)).toBe('auth');
    expect(classifyConnectError('xhr poll error')).toBe('network');
  });

  it('a client refused at the cap sees the cap message, not the sign-in one, and retries with backoff', async () => {
    vi.useFakeTimers();
    localStorage.setItem('guest_id', `guest_${'0'.repeat(8)}-0000-4000-8000-${'0'.repeat(12)}`);
    try {
      dispatch('connect');
      useGameStore.getState().reset();
      const socket = await mockSocket();
      socket.connected = false;
      dispatch('connect_error', { message: CAP_REFUSED });
      const state = useGameStore.getState();
      expect(state.connectionError).toBe(CAP_RETRYING);
      expect(state.alerts).toHaveLength(1);
      expect(state.alerts[0]).toMatchObject({ kind: 'info', message: CAP_RETRYING });

      // Socket.IO will not retry a refused handshake itself; this module does.
      expect(rec.connectCalls).toBe(0);
      vi.advanceTimersByTime(2_000);
      expect(rec.connectCalls).toBe(1);
      socket.connected = false;

      // Bounded: after the last delay it gives up and says so, once.
      for (let i = 1; i < 6; i += 1) {
        dispatch('connect_error', { message: CAP_REFUSED });
        vi.advanceTimersByTime(30_000);
        socket.connected = false;
      }
      expect(rec.connectCalls).toBe(6);
      dispatch('connect_error', { message: CAP_REFUSED });
      vi.advanceTimersByTime(60_000);
      expect(rec.connectCalls).toBe(6);

      const after = useGameStore.getState();
      expect(after.connectionError).toBe(
        'Too many connections from your network. Please reload the page in a few minutes.',
      );
      expect(after.alerts).toHaveLength(1);
      expect(after.alerts[0].kind).toBe('error');
    } finally {
      vi.useRealTimers();
      dispatch('connect');
    }
  });

  it('a cap retry that comes due after sign-out left no identity does not connect', async () => {
    vi.useFakeTimers();
    try {
      dispatch('connect');
      useGameStore.getState().reset();
      (await mockSocket()).connected = false;
      dispatch('connect_error', { message: CAP_REFUSED });
      // No Firebase user and no guest id (setup clears storage): the server would refuse it.
      vi.advanceTimersByTime(60_000);
      expect(rec.connectCalls).toBe(0);
    } finally {
      vi.useRealTimers();
      dispatch('connect');
    }
  });

  it('a generic refusal keeps the sign-in message and does not retry', async () => {
    vi.useFakeTimers();
    try {
      dispatch('connect');
      useGameStore.getState().reset();
      (await mockSocket()).connected = false;
      dispatch('connect_error', { message: GENERIC_REFUSED });
      expect(useGameStore.getState().connectionError).toMatch(/^Sign-in could not be verified/);
      vi.advanceTimersByTime(60_000);
      expect(rec.connectCalls).toBe(0);
    } finally {
      vi.useRealTimers();
      dispatch('connect');
    }
  });
});
