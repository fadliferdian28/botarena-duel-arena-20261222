# botarena-duel-arena-20261222

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/fadliferdian28/botarena-duel-arena-20261222/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/fadliferdian28/botarena-duel-arena-20261222/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena is a complete browser app where autonomous bot strategies duel over
sealed-bid delivery orders: 30 orders, 24 capacity each, cost 3 points per
unit, lowest valid bid wins, every sequence played twice with seats swapped.
Watch a duel order by order, replay any finished duel from its seed with the
log hash on screen, run the round-robin leaderboard, and compare two bot
versions against the same opponents on the same seeds.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The app is the static files under `game/` — no build step, no network
requests. Any static HTTP server works; ES modules need http, not file://.

## The bot interface

A bot is a JavaScript object with a `bid(state)` function (see
`game/src/bots.js`). It sees the order (`size`, `ceiling`, `cost`), its own
`capacityLeft`, `ordersLeft`, `score`, `seed`, `leg` and `seat` — never the
rival's bid. Return one integer bid, or `null` to pass. A bid at or under
cost, over the ceiling, or beyond remaining capacity is invalid.

Built-in bots: **Sprint** (cost + 1 volume), **Marge** (ceiling − 1 margin),
**Taktik** (capacity-scarcity pricing, versions 1.0 and 2.0),
**Zufall-fix** (seeded pseudo-random) and **Ledger** (value-density).

## Add a bot

Write the object in `game/src/bots.js`, add it to `BUILT_IN_BOTS`, and it
appears in the arena, replay, leaderboard and comparison screens. Keep it
deterministic: the same seed and the same two bots always produce exactly
the same duel log, whose short hash the replay screen shows. Full duel logs
export and import as JSON on the Developer screen, hash-verified on import.

## Layout

- `game/index.html` — the app shell and styles
- `game/src/engine.js` — duel rules, seeded orders, log hash
- `game/src/bots.js` — bot interface and reference bots
- `game/src/league.js` — leaderboard, version comparison, log export/import
- `game/src/ui.js` — the five screens
- `main.ts` — hands in game/, screenshots/ and dossier.json

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
