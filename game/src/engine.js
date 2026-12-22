// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders, size 1-5 capacity units, price ceiling 8-28 points.
// Each bot starts with 24 capacity. A bid is valid only when it is an integer
// above the bot's cost (3 points per capacity unit), not above the ceiling,
// and the bot still has enough capacity. Lowest valid bid wins; on equal
// bids the fixed seat priority (seat 0) decides. The winner spends the
// capacity and earns its own bid minus its cost. Every order sequence is
// played twice with the seats swapped; higher total score wins the duel.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: small seeded PRNG, identical in every browser and in Node.
export function seededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders for a seed. Ceiling always leaves at least 1 point of margin
// over cost and never exceeds the brief's 28 point cap.
export function ordersForSeed(seed) {
  const random = seededRandom(seed);
  const orders = [];
  for (let index = 0; index < ORDERS_PER_DUEL; index++) {
    const size = 1 + Math.floor(random() * 5);
    const cost = COST_PER_UNIT * size;
    const lowestCeiling = Math.max(8, cost + 1);
    const ceiling = lowestCeiling + Math.floor(random() * (29 - lowestCeiling));
    orders.push({ index, size, ceiling, cost });
  }
  return orders;
}

export function bidIsValid(bid, order, capacityLeft) {
  return Number.isInteger(bid)
    && bid > order.cost
    && bid <= order.ceiling
    && capacityLeft >= order.size;
}

function explainOrder(order, bids, valid, winnerSeat) {
  const [bidA, bidB] = bids;
  if (winnerSeat === null) {
    if (bidA === null && bidB === null) return 'Both bots passed, so the order went unfilled.';
    return 'No valid bid: every bid was a pass, at or under cost, over the ceiling, or short on capacity.';
  }
  const loserSeat = 1 - winnerSeat;
  if (!valid[loserSeat]) {
    return bids[loserSeat] === null
      ? 'The other bot passed, so the only valid bid took the order.'
      : 'The other bid was invalid (cost, ceiling or capacity), so the valid bid took the order.';
  }
  if (bidA === bidB) return 'Equal bids: fixed seat priority gave the order to seat 0.';
  return 'The lower valid bid won the sealed auction.';
}

// One leg: botSeat0 and botSeat1 play the order sequence once.
export function playLeg(orders, botSeat0, botSeat1, seed, legIndex) {
  const bots = [botSeat0, botSeat1];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = bots.map((bot, seat) => {
      const visibleState = {
        seed,
        leg: legIndex,
        seat,
        orderIndex: order.index,
        ordersLeft: ORDERS_PER_DUEL - order.index,
        order: { size: order.size, ceiling: order.ceiling, cost: order.cost },
        capacityLeft: capacity[seat],
        score: score[seat],
      };
      const bid = bot.bid(visibleState);
      return bid === undefined ? null : bid;
    });
    const valid = bids.map((bid, seat) => bidIsValid(bid, order, capacity[seat]));
    let winnerSeat = null;
    if (valid[0] && valid[1]) winnerSeat = bids[0] <= bids[1] ? 0 : 1;
    else if (valid[0]) winnerSeat = 0;
    else if (valid[1]) winnerSeat = 1;
    if (winnerSeat !== null) {
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += bids[winnerSeat] - order.cost;
    }
    rows.push({
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: order.cost,
      bids,
      valid,
      winnerSeat,
      why: explainOrder(order, bids, valid, winnerSeat),
      capacityAfter: [...capacity],
      scoreAfter: [...score],
    });
  }
  return { seats: bots.map((bot) => bot.id), rows, score, capacityLeft: capacity };
}

// A full duel: same orders twice, seats swapped in the second leg.
export function playDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(orders, botA, botB, seed, 0);
  const leg2 = playLeg(orders, botB, botA, seed, 1);
  const totals = [
    leg1.score[0] + leg2.score[1],
    leg1.score[1] + leg2.score[0],
  ];
  const winner = totals[0] === totals[1] ? null : (totals[0] > totals[1] ? botA.id : botB.id);
  const log = {
    game: 'botarena-sealed-bid-delivery',
    version: 1,
    seed,
    bots: [botA.id, botB.id],
    orders,
    legs: [leg1, leg2],
    totals,
    winner,
  };
  log.hash = duelLogHash(log);
  return log;
}

// Short stable hash of the duel log (FNV-1a over its canonical JSON).
export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value.toString(16).padStart(8, '0');
}
