// BotArena duel engine: deterministic sealed-bid delivery duels.
// Rules (exact): 30 orders, size 1-5 capacity units, price ceiling 8-28,
// each bot starts each leg with 24 capacity, cost is 3 points per unit.
// A bid is valid only above cost, at or below the ceiling, with enough
// capacity left. Lowest valid bid wins; equal bids go to Seat A (fixed
// seat priority). No valid bid: the order goes to nobody. The winner
// spends the capacity and earns bid - cost. The same 30 orders are then
// played again with the seats swapped; higher total score wins the duel.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export function botLabel(bot) { return bot.version ? bot.name + ' ' + bot.version : bot.name; }

export const SEAT_PRIORITY = 'A'; // fixed: Seat A wins equal bids

// mulberry32: small seeded PRNG, same seed -> same stream, everywhere.
export function seededRng(seed) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  // FNV-1a 32-bit, rendered as 8 hex chars: the short duel-log hash.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// The 30 orders of a duel, generated from the seed alone.
export function generateOrders(seed) {
  const rng = seededRng(seed);
  const orders = [];
  for (let n = 1; n <= ORDERS_PER_DUEL; n++) {
    const size = 1 + Math.floor(rng() * 5); // 1..5 capacity units
    const ceiling = 8 + Math.floor(rng() * 21); // 8..28 points
    orders.push({ n, size, ceiling, cost: size * COST_PER_UNIT });
  }
  return orders;
}

function judgeBid(rawBid, order, capacityLeft) {
  if (rawBid === null || rawBid === undefined) return { bid: null, valid: false, note: 'pass' };
  if (!Number.isInteger(rawBid)) return { bid: rawBid, valid: false, note: 'invalid: not a whole number' };
  if (capacityLeft < order.size) return { bid: rawBid, valid: false, note: 'invalid: not enough capacity' };
  if (rawBid <= order.cost) return { bid: rawBid, valid: false, note: 'invalid: bid not above cost ' + order.cost };
  if (rawBid > order.ceiling) return { bid: rawBid, valid: false, note: 'invalid: bid above ceiling ' + order.ceiling };
  return { bid: rawBid, valid: true, note: 'valid' };
}

// One leg: seatA bot vs seatB bot over the 30 orders, 24 capacity each.
// A bot sees only the visible state: order size, ceiling, its own
// capacity left, orders left, its seat, and a seeded random() stream.
export function playLeg(seed, legNumber, botSeatA, botSeatB, orders) {
  const seats = [
    { bot: botSeatA, seat: 'A', capacity: START_CAPACITY, score: 0, rng: seededRng(seed ^ 0x9e3779b9 ^ (legNumber * 7919)) },
    { bot: botSeatB, seat: 'B', capacity: START_CAPACITY, score: 0, rng: seededRng(seed ^ 0x85ebca6b ^ (legNumber * 104729)) },
  ];
  const rows = [];
  for (const order of orders) {
    const judged = seats.map((s) => {
      const visibleState = {
        orderNumber: order.n,
        ordersLeft: ORDERS_PER_DUEL - order.n + 1,
        size: order.size,
        ceiling: order.ceiling,
        cost: order.cost,
        capacityLeft: s.capacity,
        myScore: s.score,
        seat: s.seat,
        random: s.rng,
      };
      let raw = null;
      try { raw = s.bot.bid(visibleState); } catch { raw = null; }
      return judgeBid(raw, order, s.capacity);
    });
    const [a, b] = judged;
    let winnerSeat = null;
    let reason;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winnerSeat = 'A'; reason = 'Lowest valid bid wins (' + a.bid + ' < ' + b.bid + ')'; }
      else if (b.bid < a.bid) { winnerSeat = 'B'; reason = 'Lowest valid bid wins (' + b.bid + ' < ' + a.bid + ')'; }
      else { winnerSeat = SEAT_PRIORITY; reason = 'Equal bids ' + a.bid + ' — fixed Seat A priority decides'; }
    } else if (a.valid || b.valid) {
      winnerSeat = a.valid ? 'A' : 'B';
      const loser = a.valid ? b : a;
      reason = 'Only valid bid wins (other seat: ' + loser.note + ')';
    } else {
      reason = 'No valid bid — order goes to nobody (A: ' + a.note + ', B: ' + b.note + ')';
    }
    let profit = 0;
    if (winnerSeat) {
      const w = seats[winnerSeat === 'A' ? 0 : 1];
      const winningBid = winnerSeat === 'A' ? a.bid : b.bid;
      profit = winningBid - order.cost;
      w.capacity -= order.size;
      w.score += profit;
    }
    rows.push({
      n: order.n, size: order.size, ceiling: order.ceiling, cost: order.cost,
      bidA: a.bid, bidB: b.bid, validA: a.valid, validB: b.valid,
      noteA: a.note, noteB: b.note, winnerSeat, profit, reason,
      capacityA: seats[0].capacity, capacityB: seats[1].capacity,
      scoreA: seats[0].score, scoreB: seats[1].score,
    });
  }
  return {
    leg: legNumber,
    seatA: botLabel(botSeatA), seatB: botLabel(botSeatB),
    orders: rows,
    scoreA: seats[0].score, scoreB: seats[1].score,
    capacityLeftA: seats[0].capacity, capacityLeftB: seats[1].capacity,
  };
}

// A full duel: leg 1 as seated, leg 2 same orders with seats swapped.
// Totals follow the bots, not the seats. Same seed + bots = same log.
export function runDuel(seed, botA, botB) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(seed, 1, botA, botB, orders);
  const leg2 = playLeg(seed, 2, botB, botA, orders);
  const totalA = leg1.scoreA + leg2.scoreB;
  const totalB = leg1.scoreB + leg2.scoreA;
  const log = {
    app: 'BotArena', logVersion: 1, seed,
    botA: botLabel(botA), botB: botLabel(botB), seatPriority: SEAT_PRIORITY,
    rules: { orders: ORDERS_PER_DUEL, startCapacity: START_CAPACITY, costPerUnit: COST_PER_UNIT },
    legs: [leg1, leg2],
    totals: { [botLabel(botA)]: totalA, [botLabel(botB)]: totalB },
    winner: totalA === totalB ? 'draw' : (totalA > totalB ? botLabel(botA) : botLabel(botB)),
  };
  log.hash = hashString(canonicalLogText(log));
  return log;
}

// Canonical text the hash covers: every bid, winner, capacity and score.
export function canonicalLogText(log) {
  const parts = ['seed=' + log.seed, 'A=' + log.botA, 'B=' + log.botB];
  for (const leg of log.legs) {
    parts.push('leg' + leg.leg + ':' + leg.seatA + 'v' + leg.seatB);
    for (const o of leg.orders) {
      parts.push([o.n, o.size, o.ceiling, o.bidA, o.bidB, o.winnerSeat || '-', o.profit, o.capacityA, o.capacityB, o.scoreA, o.scoreB].join(','));
    }
  }
  return parts.join('|');
}

export function verifyLogHash(log) {
  return log && typeof log.hash === 'string' && hashString(canonicalLogText(log)) === log.hash;
}
