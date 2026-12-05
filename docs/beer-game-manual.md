# The Beer Game — Instructions Manual

This manual has two parts. **Part 1 is for the host** — the person who sets up and runs the session. **Part 2 is for players** — the four people who actually play. Read your part; you don't need the other one.

---

# Part 1 — Host Manual

## What the host does

You create the game, choose the rules, hand out the roles, and run the session. **You do not play.** You hold no inventory and pay no costs. Your job is to set the scenario, keep the session moving, and lead the debrief at the end.

You see everything: all four players' inventory, backlog, orders and costs, and the true customer demand — including the things the players can't see.

## Before you start

You need four players (or fewer, with bots filling the gaps), a way to send them a link, and a rough idea of what you want them to learn. A Classic MIT game runs a little over half an hour, plus debrief.

## Step 1 — Create the room

Create a game — you can sign in first to keep your results, or just start one. You'll get a **room code** and an **invite link**. Send the link to your players however you like — chat, email, or on screen for them to type in.

Only you can see the room until you start.

## Step 2 — Let players in

Players open the link, enter a name, and land in the lobby. You'll see them appear in your participant list.

They can't see your settings while they wait. They just see who else has joined and a message telling them you're still setting up. Take the time you need.

## Step 3 — Configure the game

This is the part that matters. Presets get you running fast:

- **Classic MIT** — one permanent step up in customer demand. This is the standard scenario and the one that produces the textbook result.
- **Fast Game** — the same scenario, shorter, for a tight schedule.
- **Chaos** — long delays, random demand. Expect spectacular failure, which is the point.

No preset figure is written here: each preset card in the settings lists its exact weeks, starting stock, delays, demand and costs, and the starting conditions show every role's lead time.

Or set everything yourself:

**Length and pacing.** Number of weeks. There is no time limit — the week closes when everyone has decided, or when you close it.

**Starting conditions**, per role or all at once. Opening inventory. Opening backlog. How many weeks shipments spend in transit. How many weeks a customer's orders take to reach each role — set on the role the orders travel to, so the Wholesaler's setting is how long the Retailer's orders take to reach the Wholesaler. How much is already in the pipeline at week one: units in transit, and the customer's orders already on the way (the Wholesaler's figure is what the Retailer sees as "Orders you've placed"; the Retailer's own figure only sets a Retailer bot's first guess at demand). For the Factory, the production delay and any capacity limit (0 means unlimited).

**Costs.** Holding cost per unit per week. Backlog cost per unit per week. Backlog should cost more than holding — that asymmetry is what makes the game a real decision. You can set different costs per role if you want to model an expensive-to-store product at one stage.

**Customer demand.** Constant, a one-time step, a gradual ramp, seasonal, random, or a custom sequence you paste in. The step is the classic and the clearest teaching tool. Only the Retailer sees it — unless you decide otherwise below.

**Visibility.** These are your teaching levers:
- *Show true customer demand to everyone* — turn this on to run the same scenario a second time and show how much information sharing is worth.
- *Show all inventories* — full transparency across the chain.
- *Highlight the supply line* — keep this on for beginners. It reminds players what they've already ordered but not yet received. Turn it off to make the game considerably harder.
- *Show a live leaderboard* — competitive, but it can distort behaviour.
- *Show who has the lowest cost* — on by default. Players see which role has the lowest cost so far, by name only, never the amounts. You see it on your console either way.
- *Show running cost to players* — players see their own accumulated cost.
- *Show neighbour inventory* — reveal the immediate neighbours' stock and backlog.

**Tip:** run the classic settings first, debrief, then re-run with demand shared. The contrast does more teaching than any explanation.

## Step 4 — Assign roles

Three options:

- **You assign** — pick Retailer, Wholesaler, Distributor or Factory for each player. Use this when you want a specific person in a specific seat.
- **Players choose** — first come, first served from the lobby. You can still seat anyone who hasn't picked.

To move someone, set their seat to *No role* first, then give the role to the other person: a role someone holds can't be handed to someone else directly.
- **Random** — roles are dealt when the game starts. Fastest, and avoids anyone cherry-picking the easy seat.

If you have fewer than four people, enable **bot fill**. Empty roles are played by an automated agent and are clearly marked so everyone knows which links in the chain are human. Bots only take seats nobody holds, so the game will not start while anyone in the room is still without a role: give everyone a seat first.

## Step 5 — Start

Once all four roles are filled and your settings are valid, start the game. Settings lock at this point — they can't be changed mid-game. If you need different parameters, end the game and create a new room.

## Step 6 — Run the session

Your console shows all four players side by side, live, with their submission status each week.

You can:
- **Pause** and **resume** — for questions, technical trouble, or a teaching moment.
- **Close a week** yourself if someone has walked away and the rest of the room is waiting on them.
- **Swap in a bot** for a player who has dropped out. You can do it while the game is paused (a dropped player pauses it automatically); the bot plays as soon as you resume. The game still counts in that player's history and statistics, and if they come back they can take their role back from the bot (**Take back my role**); there is no button for you to give it back.
- **End early** if you're running out of time — you still get full results for the weeks played. The week in progress is dropped, cost and all, so the console's totals and the results agree.

Use **presentation mode** if you're projecting for a room. It shows the chain, the week, the demand so far and who has decided — never costs, orders or future demand. Escape leaves it.

**Two rules worth enforcing out loud:** players must not talk to each other about quantities, and nobody may show anyone else their screen. The silence is not an arbitrary restriction — it's the thing being simulated.

## Step 7 — Debrief

The results screen is the lesson. Show it on the shared screen and walk through it:

1. **Total cost per role and for the chain.** Ask who they think did worst, before revealing it: on your screen the costs start hidden behind **Reveal**. Revealing also shows the **Highlights**: who had the lowest total cost, the lowest peak backlog and the calmest orders. Use them to make the point that cost alone does not decide who played best.
2. **The big chart** — true customer demand plotted against all four order streams. *Clear selection*, then switch the roles on one at a time, Retailer first, to bring the chain in stage by stage. Customer demand barely moves. The Retailer's orders swing. The Wholesaler's swing more. The Factory's are wild. That's the bullwhip effect, and they produced it themselves.
3. **The bullwhip ratio** per role — how much each stage amplified the variation.
4. Ask each player what they were thinking when they placed their largest order. Almost always, the answer is some version of *"I'd ordered more but nothing was arriving, so I ordered again."* That's supply-line underweighting, and it's the real finding.
5. Point out that no one was incompetent and no one was acting in bad faith. The structure produced the outcome.

You can export the full week-by-week data as CSV or JSON for further analysis.

---

# Part 2 — Player Manual

## What you're doing

You run one link in a beer supply chain. Every week you receive beer from your supplier, ship beer to your customer, and decide how much to order for the future.

You have one job: **keep costs down.** You pay for every case sitting in your warehouse, and you pay more for every case you owe and can't deliver. Too much stock is expensive. Too little is worse.

## The chain

```
Customer → Retailer → Wholesaler → Distributor → Factory
```

Orders travel up the chain. Beer travels back down.

You'll be given one of these four roles:

- **Retailer** — you sell to the public, and you're the only one who sees what real customers actually want.
- **Wholesaler** — you supply the Retailer and order from the Distributor.
- **Distributor** — you supply the Wholesaler and order from the Factory.
- **Factory** — you brew. You don't order from anyone; you start production, and it takes time to finish.

You only deal with your immediate neighbours. You cannot see past them.

## The one thing that makes this hard

**Nothing happens immediately.** When you place an order, it takes weeks just to reach your supplier, and more weeks for the beer to arrive. Your order form tells you exactly how many, and the week it should land: the host sets the delays, and the game works the number out for your seat.

This means you are always ordering for a situation you can't see yet — and it means the effect of a decision you've already made hasn't shown up yet either.

## Joining

Open the link your host sent you. Sign in if you want your results tracked across games, or continue as a guest if you don't. Then type the name the room should call you and join. It stays for the whole game; leave it empty to be called by your seat number (P1, P2…).

If you drop out mid-game, open the same link again to rejoin. If the host handed your role to a bot meanwhile, press **Take back my role** to play it again. If only your connection blinks, the game says **Connection lost. Reconnecting…** at the top of the screen and comes back by itself; your order can be confirmed again once it does.

Then wait. The host is configuring the game. You'll see who else has joined. You'll find out your role either in the lobby or when the game starts, depending on how your host set it up.

## Your screen

**On hand** — beer in your warehouse right now.

**Backlog** — beer you owe your customer and haven't delivered. This carries over week to week and costs you more than storage does. It doesn't disappear; you still have to ship it.

**Incoming shipments** — beer already on its way to you, week by week. *Pay close attention to this.* It's the number most people ignore, and ignoring it is how you lose.

**Orders in flight** — orders you've already placed that haven't reached your supplier yet.

**Incoming order** — how much your customer wants from you this week.

**Your costs** — this week's holding and backlog cost, your order cost (charged when the week closes, so until then it reads "not yet charged"), and your running total. There is no single "week cost": the two are charged at different moments.

**Lowest cost** — which role has spent the least up to the last closed week, or "You have the lowest cost" when it's you. Below it, a reminder that cost is not the only aim: keep your backlog low and don't order much more than your demand requires. Names only, never the amounts; a tie names every role tied. It appears after the first week closes, unless the host turned it off.

## Each week

**1. See what happened.** The week settles automatically. You get a plain-language recap: what arrived, what your customer asked for, how much you shipped, what you couldn't ship, and what it cost you. Read it. It's the only feedback you get.

**2. Decide.** Enter one number: how much to order from your supplier — a whole number from 0 up to the game's maximum, which the screen shows. A number outside that is refused, never cut down to fit. The screen tells you when it will arrive.

Shortcuts are available — match the order you just received, repeat your last order, or order nothing.

**3. Confirm and wait.** Once you submit, you'll see who else still has to decide. The other players never see your order — not now, and not after the week closes; they only see that you have decided. There is no time limit — the week closes when everyone has decided, or when the host closes it.

Then the next week begins.

## The 3D warehouse (optional)

Your screen starts as a flat board. The button in the bottom-right corner, **Switch to the 3D warehouse**, turns it into a warehouse you walk around in: your stock is crates on the floor, your incoming shipments are lanes of crates on their way. The numbers are exactly the same. Switch back whenever you like; your week is not lost.

- **On a laptop:** W A S D or the arrow keys to walk, drag with the mouse to look around. At the order desk, the ledger wall or the team board, press E (or click **Open**) to open it. Esc closes it.
- **On a phone:** drag the scene with a finger to look around, and push the joystick in the bottom-left corner to walk. The three icons open the order desk, the ledger wall and the team board from anywhere, and so does **Open** when you stand at one; **×** shuts it. **2D**, at the top, goes back to the flat board, and **?** shows these controls.
- **On a tablet:** drag the scene with a finger to look around. The arrow pad in the bottom-left corner walks you forward and back, steps you sideways, and the two curved arrows turn you. Walk up to the order desk, the ledger wall or the team board and tap **Open**; **Close** shuts it.

You place your order at the order desk. If the 3D view makes you queasy or your device struggles with it, switch back to the flat board: nothing changes but the picture.

## The rules

- **No talking about numbers.** You may not tell anyone what you ordered, what your inventory is, or what you're planning. No chat, no gestures, no showing your screen. This is the point of the exercise, not a formality.
- **You cannot un-order.** Once an order is placed, it's coming.
- **Backlog doesn't go away.** You ship it eventually, and you pay for it every week until you do.
- **You cannot ship what you don't have.** If a customer wants more than you have, you ship everything on your shelf and owe them the rest.

## Advice, honestly given

Order something close to what your customer is asking for, and adjust gently.

**Before you increase an order, look at what's already on the way.** The most common mistake in this game — by a wide margin — is to see low inventory, order more, see inventory still low next week because nothing has arrived yet, and order more again. You end up with weeks of panic orders landing at once, a warehouse you can't afford, and then you slam the brakes and order nothing, which starves everyone upstream of you.

Resist the swing. Small, steady corrections beat big ones almost every time.

And when it goes wrong anyway — and for most groups it does — that isn't a personal failure. It's the result the game is built to produce. That's what you'll talk about afterwards.

## At the end

You'll see your final costs, everyone else's, and a chart comparing what customers actually wanted against what each of you ordered.

For most groups, customer demand is close to a flat line and the four order curves look like an earthquake. Stick around for the debrief — the explanation for that gap is the whole reason you played.
