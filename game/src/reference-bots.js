// BotArena bot interface + the 8 built-in reference bots.
//
// A bot is a plain object: { name, version, blurb, bid(visibleState) }.
// bid() returns one hidden whole-number bid, or null to pass. The
// visible state is all a bot may see: { orderNumber, ordersLeft, size,
// ceiling, cost, capacityLeft, myScore, seat, random } where random()
// is a seeded stream, so every bot here is fully deterministic.
// A bid counts only above cost (3/unit), at or below the ceiling, and
// with enough capacity left; the lowest valid bid wins the order.

function clampBid(state, target) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(target)));
  return bid > state.cost && bid <= state.ceiling ? bid : null;
}

// Sprint: bids just above cost to win volume, spends capacity fast.
export const sprintBot = {
  name: 'Sprint', version: 'v1', color: '#ff7847',
  blurb: 'Bids cost+1 or cost+2 to win volume; burns capacity early.',
  bid(state) { return clampBid(state, state.cost + (state.size >= 4 ? 2 : 1)); },
};

// Marge v1: bids for margin, about 55% of the ceiling.
export const margeV1Bot = {
  name: 'Marge', version: 'v1', color: '#ffd166',
  blurb: 'Margin first: bids ~55% of the ceiling, skips thin orders.',
  bid(state) {
    if (state.ceiling - state.cost < 3) return null;
    return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.55);
  },
};

// Marge v2: margin with a capacity guard and endgame spend-down.
export const margeV2Bot = {
  name: 'Marge', version: 'v2', color: '#f4a259',
  blurb: 'Margin + capacity guard: cheaper when capacity is plentiful late.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    const late = state.ordersLeft <= 8;
    const rich = state.capacityLeft >= state.ordersLeft * 1.6;
    const share = late && rich ? 0.3 : 0.52;
    return clampBid(state, state.cost + margin * share);
  },
};

// Taktik v1: adapts the margin share to capacity per order left.
export const taktikV1Bot = {
  name: 'Taktik', version: 'v1', color: '#4cc9f0',
  blurb: 'Adapts to remaining capacity and orders left.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2) return null;
    const perOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    const share = perOrder > 1.4 ? 0.32 : perOrder > 0.9 ? 0.45 : 0.62;
    return clampBid(state, state.cost + margin * share);
  },
};

// Taktik v2: value-per-unit filter, seat-aware tie break, endgame push.
export const taktikV2Bot = {
  name: 'Taktik', version: 'v2', color: '#4361ee',
  blurb: 'Scarcity pricing: bids up when capacity is scarce, value filter, endgame spend-down.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 2 || state.capacityLeft < state.size) return null;
    const perOrder = state.capacityLeft / Math.max(1, state.ordersLeft);
    // Capacity is the scarce resource (24 vs ~90 demanded): when it runs
    // thin, only rich orders are worth it and the bid prices that in.
    if (state.ordersLeft > 6 && perOrder < 0.8 && margin / state.size < 1.4) return null;
    let share = perOrder > 1.5 ? 0.45 : perOrder > 1 ? 0.62 : 0.82;
    if (state.ordersLeft <= 5) share = 0.35; // spend leftover capacity
    let bid = clampBid(state, state.cost + margin * share);
    // Seat B loses equal bids, so shave one point when there is room.
    if (bid !== null && state.seat === 'B' && bid > state.cost + 1) bid -= 1;
    return bid;
  },
};

// Zufall-fix: seeded pseudo-random bids, reproducible from the seed.
export const zufallFixBot = {
  name: 'Zufall-fix', version: 'v1', color: '#b388ff',
  blurb: 'Seeded pseudo-random bid between cost+1 and the ceiling.',
  bid(state) {
    if (state.capacityLeft < state.size || state.ceiling <= state.cost) return null;
    if (state.random() < 0.15) return null;
    const span = state.ceiling - state.cost;
    return state.cost + 1 + Math.floor(state.random() * span);
  },
};

// Sniper: only strikes when profit per capacity unit is high.
export const sniperBot = {
  name: 'Sniper', version: 'v1', color: '#06d6a0',
  blurb: 'Waits for rich orders: bids only at 2+ margin per unit.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin / state.size < 2) return null;
    return clampBid(state, state.cost + margin * 0.42);
  },
};

// Sparsam: hoards capacity, steady mid bids, never overpays.
export const sparsamBot = {
  name: 'Sparsam', version: 'v1', color: '#ef476f',
  blurb: 'Hoards capacity for late orders; steady mid-range bids.',
  bid(state) {
    const margin = state.ceiling - state.cost;
    if (margin < 3) return null;
    if (state.ordersLeft > 10 && state.capacityLeft <= 12 && margin / state.size < 2) return null;
    return clampBid(state, state.cost + margin * 0.5);
  },
};

export const REFERENCE_BOTS = [
  sprintBot, margeV1Bot, margeV2Bot, taktikV1Bot,
  taktikV2Bot, zufallFixBot, sniperBot, sparsamBot,
];

export function botId(bot) { return bot.name + ' ' + bot.version; }

export function findBot(id) {
  return REFERENCE_BOTS.find((b) => botId(b) === id) || REFERENCE_BOTS[0];
}
