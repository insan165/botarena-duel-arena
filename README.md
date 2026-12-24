# BotArena — replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/insan165/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/insan165/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies bid on delivery orders in sealed-bid duels. Watch a duel
order by order, replay a loss from its seed, run a round-robin leaderboard,
and compare two versions of your bot on identical tasks. Everything is
deterministic: the same seed and the same two bots always produce exactly
the same duel log, identified by a short log hash shown on screen.

## Open the app

Static files, no build step, no network requests, no external fonts or
scripts. Serve `game/` with any static HTTP server, for example:

```sh
node serve.ts        # then open http://localhost:8080
```

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs **1–5 capacity
  units** and pays at most **8–28 points** (the price ceiling).
- Each bot starts each leg with **24 capacity units**. Cost is
  **3 points per capacity unit**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity. Each submits one hidden whole-number bid, or passes.
- A bid is valid only **above the bot's cost**, **at or below the ceiling**,
  and with enough capacity left. An order with no valid bid goes to nobody.
- The **lowest valid bid wins**; on equal bids **Seat A** has fixed priority
  (shown in the app). The winner spends the capacity and earns bid − cost.
- The same 30 orders are played twice with the **seats swapped**, each bot
  starting again with 24 units. Higher total score wins; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step
   forward and back, with both bids, the winner, capacity left and running
   score visible, plus the full order log.
2. **Replay** — reopen any finished duel from its seed (or an imported log)
   and scrub through all 60 orders; each step explains why the order was
   won or lost. Seed and log hash are shown large.
3. **Leaderboard** — round-robin of all 8 built-in bots: every pair in both
   seat orders on seeds 101/202/303, with wins, draws, losses, league
   points (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the score difference and every
   order where the result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a
   full duel log (import verifies the log hash before replaying it).

## Built-in bots (8, all deterministic)

Sprint (volume), Marge v1/v2 (margin), Taktik v1/v2 (adaptive),
Zufall-fix (seeded pseudo-random), Sniper (rich orders only),
Sparsam (capacity hoarder). See `game/src/reference-bots.js`.

## Bot interface — how to add a bot

A bot is a JavaScript object with a `bid(visibleState)` function. It returns
one hidden whole-number bid, or `null` to pass:

```js
export const myBot = {
  name: 'MyBot', version: 'v1',
  blurb: 'What this strategy does.',
  bid(state) {
    // state: { orderNumber, ordersLeft, size, ceiling, cost,
    //          capacityLeft, myScore, seat, random() }
    if (state.capacityLeft < state.size) return null; // pass
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    return state.cost + Math.ceil(margin / 2); // cost < bid <= ceiling
  },
};
```

Add it to `REFERENCE_BOTS` in `game/src/reference-bots.js` and it joins the
Arena, Replay, leaderboard and version comparison. Use `state.random()`
(a seeded stream) instead of `Math.random()` to stay deterministic.

## Duel log JSON

Export (Developer page) writes the full duel: seed, both bots, both legs,
every order's size/ceiling/cost, both bids, validity, winner, profit,
capacity and scores after the order, the reason it ended that way, totals,
winner and the log hash. Import checks the shape and re-verifies the hash,
then opens the duel in Replay. Deep links work too:
`?screen=replay&seed=20261224&a=Taktik%20v2&b=Sprint%20v1&step=42`.

## Layout

- `game/index.html` — the app shell and styles
- `game/src/duel-engine.js` — seeded RNG, order generation, duel rules, log hash
- `game/src/reference-bots.js` — bot interface + 8 reference bots
- `game/src/duel-log.js` — duel-log JSON export/import
- `game/src/arena-app.js` — the five screens
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` (kit library in `vendor/makefun-game.ts`)
- `serve.ts` — tiny local static server for `game/`

No third-party libraries. MIT license — see `LICENSE`.
