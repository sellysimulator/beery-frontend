import type { ReactElement } from 'react'
import ManualBook, { type ManualPageSpec } from '../components/manual/ManualBook'
import { contentsPage } from '../components/manual/manualContents'
import ManualCallout from '../components/manual/ManualCallout'
import ManualLayout from '../components/manual/ManualLayout'
import type { RouteDescriptor } from '../routes/registry'

/**
 * `beer-game-manual.md` Part 2, as UI copy.
 *
 * Amended for **D6**: v1 is untimed. The manual's original text promised a
 * per-decision countdown and an automatic order when it expired, and neither
 * exists. Copy that describes behaviour the build does not have is worse than
 * no copy, because a player plans around it.
 *
 * Public and backend-independent: a host sends this link before anybody has
 * signed in or the server has woken up.
 *
 * Presented as a page-turning book (`ManualBook`, the same `react-pageflip`
 * treatment Selly's two manuals use). The sections below are therefore leaves
 * rather than a scroll: a section that ran long on a leaf is split across two,
 * with the continuation marked so the contents page does not list it twice.
 * Nothing was cut — a manual read on a phone falls back to the same pages
 * stacked.
 */
const BODY: ManualPageSpec[] = [
  {
    id: 'what-youre-doing',
    heading: "What you're doing",
    content: (
      <>
        <p>
          You run one link in a beer supply chain. Every week you receive beer from your
          supplier, ship beer to your customer, and decide how much to order for the future.
        </p>
        <p>
          You have one job: <strong>keep costs down.</strong> You pay for every case sitting in
          your warehouse, and you pay more for every case you owe and can't deliver. Too much
          stock is expensive. Too little is worse.
        </p>
      </>
    ),
  },
  {
    id: 'the-chain',
    heading: 'The chain',
    content: (
      <>
        <pre className="overflow-x-auto rounded-md border border-border bg-surface-sunken px-3 py-3 text-xs">
          Customer → Retailer → Wholesaler → Distributor → Factory
        </pre>
        <p>Orders travel up the chain. Beer travels back down.</p>
        <p>You'll be given one of these four roles:</p>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>
            <strong>Retailer</strong> — you sell to the public, and you're the only one who sees
            what real customers actually want.
          </li>
          <li>
            <strong>Wholesaler</strong> — you supply the Retailer and order from the Distributor.
          </li>
          <li>
            <strong>Distributor</strong> — you supply the Wholesaler and order from the Factory.
          </li>
          <li>
            <strong>Factory</strong> — you brew. You don't order from anyone; you start
            production, and it takes time to finish.
          </li>
        </ul>
        <p>You only deal with your immediate neighbours. You cannot see past them.</p>
      </>
    ),
  },
  {
    id: 'what-makes-this-hard',
    heading: 'The one thing that makes this hard',
    content: (
      <>
        <p>
          <strong>Nothing happens immediately.</strong> When you place an order, it takes
          weeks just to reach your supplier, and more weeks for the beer to arrive. Your order
          form tells you exactly how many, and the week it should land: the host sets the delays,
          and the game works the number out for your seat.
        </p>
        <p>
          This means you are always ordering for a situation you can't see yet — and it means
          the effect of a decision you've already made hasn't shown up yet either.
        </p>
      </>
    ),
  },
  {
    id: 'joining',
    heading: 'Joining',
    content: (
      <>
        <p>
          Open the link your host sent you. Sign in if you want your results tracked across
          games, or continue as a guest if you don't. Then type the name the room should call
          you and join. It stays for the whole game; leave it empty to be called by your seat
          number (P1, P2…).
        </p>
        <p>
          Then wait. The host is configuring the game. You'll see who else has joined. You'll
          find out your role either in the lobby or when the game starts, depending on how your
          host set it up.
        </p>
        <p>
          If you drop out mid-game, open the same link again to rejoin. If the host handed your
          role to a bot meanwhile, press <strong>Take back my role</strong> to play it again. If
          only your connection blinks, the game says{' '}
          <strong>Connection lost. Reconnecting…</strong> at the top of the screen and comes back
          by itself; your order can be confirmed again once it does.
        </p>
      </>
    ),
  },
  {
    id: 'your-screen',
    heading: 'Your screen',
    content: (
      <ul className="flex list-disc flex-col gap-2 pl-6">
        <li>
          <strong>On hand</strong> — beer in your warehouse right now.
        </li>
        <li>
          <strong>Backlog</strong> — beer you owe your customer and haven't delivered. This
          carries over week to week and costs you more than storage does. It doesn't disappear;
          you still have to ship it.
        </li>
        <li>
          <strong>Incoming shipments</strong> — beer already on its way to you, week by week.{' '}
          <em>Pay close attention to this.</em> It's the number most people ignore, and ignoring
          it is how you lose.
        </li>
      </ul>
    ),
  },
  {
    id: 'your-screen-2',
    heading: 'Your screen, continued',
    content: (
      <ul className="flex list-disc flex-col gap-2 pl-6">
        <li>
          <strong>Orders in flight</strong> — orders you've already placed that haven't reached
          your supplier yet.
        </li>
        <li>
          <strong>Incoming order</strong> — how much your customer wants from you this week.
        </li>
        <li>
          <strong>Your costs</strong> — this week's holding and backlog cost, your order cost
          (charged when the week closes, so until then it reads "not yet charged"), and your
          running total.
        </li>
        <li>
          <strong>Lowest cost</strong> — which role has spent the least up to the last closed
          week, or "You have the lowest cost" when it's you. Names only, never the amounts; a tie
          names every role tied. Below it, a reminder that cost is not the only aim: keep your
          backlog low and don't order much more than your demand requires. It appears after the
          first week closes, unless the host turned it off.
        </li>
      </ul>
    ),
  },
  {
    id: 'each-week',
    heading: 'Each week',
    content: (
      <>
        <p>
          <strong>1. See what happened.</strong> The week settles automatically. You get a
          plain-language recap: what arrived, what your customer asked for, how much you
          shipped, what you couldn't ship, and what it cost you. Read it. It's the only feedback
          you get.
        </p>
        <p>
          <strong>2. Decide.</strong> Enter one number: how much to order from your supplier —
          a whole number from 0 up to the game's maximum, which the screen shows. A number
          outside that is refused, never cut down to fit. The screen tells you when it will
          arrive. Shortcuts are available — match the order you just received, repeat your last
          order, or order nothing.
        </p>
        <p>
          <strong>3. Confirm and wait.</strong> Once you submit, you'll see who else still has to
          decide. The other players never see your order — not now, and not after the week
          closes; they only see that you have decided. There is no time limit — the week closes
          when everyone has decided, or when the host closes it.
        </p>
        <p>Then the next week begins.</p>
      </>
    ),
  },
  {
    // `beer-game-manual.md` "The 3D warehouse (optional)". Both input methods
    // are described because both work: the warehouse stopped being
    // keyboard-and-mouse-only when it gained its touch controls.
    id: 'the-3d-warehouse',
    heading: 'The 3D warehouse (optional)',
    content: (
      <>
        <p>
          Your screen starts as a flat board. The button in the bottom-right corner,{' '}
          <strong>Switch to the 3D warehouse</strong>, turns it into a warehouse you walk around
          in: your stock is crates on the floor, your incoming shipments are lanes of crates on
          their way. The numbers are exactly the same. Switch back whenever you like; your week is
          not lost.
        </p>
        <ul className="flex list-disc flex-col gap-2 pl-6">
          <li>
            <strong>On a laptop:</strong> W A S D or the arrow keys to walk, drag with the mouse to
            look around. At the order desk, the ledger wall or the team board, press E (or click{' '}
            <strong>Open</strong>) to open it. Esc closes it.
          </li>
          <li>
            <strong>On a phone:</strong> drag the scene with a finger to look around, and push the
            joystick in the bottom-left corner to walk. The three icons open the order desk, the
            ledger wall and the team board from anywhere, and so does <strong>Open</strong> when you
            stand at one; <strong>×</strong> shuts it. <strong>2D</strong>, at the top, goes back
            to the flat board, and <strong>?</strong> shows these controls.
          </li>
          <li>
            <strong>On a tablet:</strong> drag the scene with a finger to look around. The
            arrow pad in the bottom-left corner walks you forward and back, steps you sideways, and
            the two curved arrows turn you. Walk up to the order desk, the ledger wall or the team
            board and tap <strong>Open</strong>; <strong>Close</strong> shuts it.
          </li>
        </ul>
        <p>
          You place your order at the order desk. If the 3D view makes you queasy or your device
          struggles with it, switch back to the flat board: nothing changes but the picture.
        </p>
      </>
    ),
  },
  {
    id: 'the-rules',
    heading: 'The rules',
    content: (
      <ul className="flex list-disc flex-col gap-2 pl-6">
        <li>
          <strong>No talking about numbers.</strong> You may not tell anyone what you ordered,
          what your inventory is, or what you're planning. No chat, no gestures, no showing your
          screen. This is the point of the exercise, not a formality.
        </li>
        <li>
          <strong>You cannot un-order.</strong> Once an order is placed, it's coming.
        </li>
        <li>
          <strong>Backlog doesn't go away.</strong> You ship it eventually, and you pay for it
          every week until you do.
        </li>
        <li>
          <strong>You cannot ship what you don't have.</strong> If a customer wants more than
          you have, you ship everything on your shelf and owe them the rest.
        </li>
      </ul>
    ),
  },
  {
    id: 'advice',
    heading: 'Advice, honestly given',
    content: (
      <>
        <p>Order something close to what your customer is asking for, and adjust gently.</p>
        <ManualCallout title="Before you increase an order, look at what's already on the way.">
          The most common mistake in this game — by a wide margin — is to see low inventory,
          order more, see inventory still low next week because nothing has arrived yet, and
          order more again. You end up with weeks of panic orders landing at once, a
          warehouse you can't afford, and then you slam the brakes and order nothing, which
          starves everyone upstream of you.
        </ManualCallout>
      </>
    ),
  },
  {
    id: 'advice-2',
    heading: 'Advice, honestly given, continued',
    content: (
      <>
        <p>Resist the swing. Small, steady corrections beat big ones almost every time.</p>
        <p>
          And when it goes wrong anyway — and for most groups it does — that isn't a personal
          failure. It's the result the game is built to produce. That's what you'll talk about
          afterwards.
        </p>
      </>
    ),
  },
  {
    id: 'at-the-end',
    heading: 'At the end',
    content: (
      <>
        <p>
          You'll see your final costs, everyone else's, and a chart comparing what customers
          actually wanted against what each of you ordered.
        </p>
        <p>
          For most groups, customer demand is close to a flat line and the four order curves look
          like an earthquake. Stick around for the debrief — the explanation for that gap is the
          whole reason you played.
        </p>
      </>
    ),
  },
]

const PAGES: ManualPageSpec[] = [
  {
    id: 'cover',
    variant: 'cover',
    content: (
      <>
        <p className="text-5xl" aria-hidden="true">
          🍺
        </p>
        <p className="text-3xl font-bold">Player manual</p>
        <p className="text-ink-muted">
          One link in the chain, one number a week, and the weeks you can't see.
        </p>
      </>
    ),
  },
  contentsPage(BODY),
  ...BODY,
  {
    id: 'back-cover',
    variant: 'back',
    content: (
      <>
        <p className="text-4xl" aria-hidden="true">
          🏁
        </p>
        <p className="text-2xl font-bold">That's all of it.</p>
        <p className="text-ink-muted">
          Watch what's already on the way, adjust gently, and say nothing about your numbers.
        </p>
      </>
    ),
  },
]

export function PlayerManualPage(): ReactElement {
  return (
    <ManualLayout
      title="Player manual"
      audience="For the four people who play. You do not need the host's manual."
      otherManual={{ to: '/host-manual', label: 'Host manual' }}
    >
      <ManualBook title="Player manual" pages={PAGES} />
    </ManualLayout>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const route: RouteDescriptor = {
  path: '/player-manual',
  guard: 'public',
  element: <PlayerManualPage />,
}

export default PlayerManualPage
