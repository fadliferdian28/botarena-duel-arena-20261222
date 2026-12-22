// The bot interface and the built-in reference bots.
//
// A bot is a plain object { id, name, version, blurb, bid(state) }.
// bid(state) receives only what a bot may see on an order:
//   state.order        { size, ceiling, cost } of the current order
//   state.capacityLeft own remaining capacity units
//   state.ordersLeft   orders remaining including this one
//   state.score        own running score in this leg
//   state.seed, state.leg, state.seat, state.orderIndex
// It returns one integer bid, or null to pass. A bid at or under cost,
// over the ceiling, or beyond remaining capacity is invalid and loses.
// Bots must be deterministic: same state, same bid, every run.

import { seededRandom } from './engine.js';

function clampBid(bid, order) {
  return Math.max(order.cost + 1, Math.min(order.ceiling, Math.round(bid)));
}

// Sprint: bids one point over cost to win volume before capacity runs out.
export const sprintBot = {
  id: 'sprint',
  name: 'Sprint',
  version: '1.0',
  blurb: 'Bids cost + 1 on everything it can carry. Wins volume, earns thin margins.',
  bid(state) {
    if (state.capacityLeft < state.order.size) return null;
    return state.order.cost + 1;
  },
};

// Marge: only plays when the margin is fat, and bids near the ceiling.
export const margeBot = {
  id: 'marge',
  name: 'Marge',
  version: '1.0',
  blurb: 'Passes on thin orders, bids ceiling - 1 when the margin is at least 5.',
  bid(state) {
    const { order, capacityLeft } = state;
    if (capacityLeft < order.size) return null;
    if (order.ceiling - order.cost < 5) return null;
    return order.ceiling - 1;
  },
};

// Taktik: prices capacity scarcity. Plenty of capacity and few orders left
// means bid low to convert; scarce capacity means charge for it.
export function makeTaktikBot(version, aggression) {
  return {
    id: `taktik-${version}`,
    name: 'Taktik',
    version,
    blurb: `Adapts its margin to remaining capacity and orders left (aggression ${aggression}).`,
    bid(state) {
      const { order, capacityLeft, ordersLeft } = state;
      if (capacityLeft < order.size) return null;
      const expectedDemand = ordersLeft * 3;
      const scarcity = expectedDemand / Math.max(1, capacityLeft);
      const marginShare = Math.min(0.85, Math.max(0.08, 0.42 * scarcity * aggression));
      const headroom = order.ceiling - order.cost;
      if (headroom < 2 && scarcity > 1.6) return null;
      return clampBid(order.cost + headroom * marginShare, order);
    },
  };
}

export const taktikBot = makeTaktikBot('1.0', 1.0);
// Version 2.0 chases wins with much lower margins. The comparison screen
// shows what that costs: more orders won, less earned on each, capacity gone.
export const taktikBotV2 = makeTaktikBot('2.0', 0.55);

// Zufall-fix: seeded pseudo-random bids, reproducible from the duel seed.
export const zufallBot = {
  id: 'zufall-fix',
  name: 'Zufall-fix',
  version: '1.0',
  blurb: 'Seeded pseudo-random bid inside the valid range, same every replay.',
  bid(state) {
    const { order, capacityLeft } = state;
    if (capacityLeft < order.size) return null;
    const random = seededRandom(
      state.seed * 7919 + state.leg * 104729 + state.seat * 1299709 + state.orderIndex * 31,
    );
    const roll = random();
    if (roll < 0.12) return null;
    return clampBid(order.cost + 1 + roll * (order.ceiling - order.cost - 1), order);
  },
};

// Ledger: value-density bidder, guards capacity for high points-per-unit.
export const ledgerBot = {
  id: 'ledger',
  name: 'Ledger',
  version: '1.0',
  blurb: 'Ranks orders by ceiling per capacity unit and saves room for the best.',
  bid(state) {
    const { order, capacityLeft, ordersLeft } = state;
    if (capacityLeft < order.size) return null;
    const density = order.ceiling / order.size;
    const reserve = ordersLeft > 10 ? 6 : 0;
    if (density < 4.2 && capacityLeft - order.size < reserve) return null;
    const share = density >= 7 ? 0.25 : density >= 5 ? 0.45 : 0.65;
    return clampBid(order.cost + (order.ceiling - order.cost) * share, order);
  },
};

export const BUILT_IN_BOTS = [sprintBot, margeBot, taktikBot, zufallBot, ledgerBot];

// Every selectable version, for the version comparison screen.
export const BOT_VERSIONS = [...BUILT_IN_BOTS, taktikBotV2];

export function botById(id) {
  return BOT_VERSIONS.find((bot) => bot.id === id) || BUILT_IN_BOTS[0];
}
