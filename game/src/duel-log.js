// Duel log export / import: a finished duel as one JSON document.
// Export carries seed, both bots, every order of both legs (bids,
// winner, capacity, scores, reason) and the log hash. Import checks
// the shape and re-verifies the hash before the replay trusts it.
import { verifyLogHash } from './duel-engine.js';

export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJSON(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'botarena-duel-seed-' + log.seed + '-' + log.hash + '.json';
  a.click();
  URL.revokeObjectURL(url);
}

// Returns { log } on success or { error } with a readable reason.
export function importDuelLogJSON(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { error: 'Not valid JSON.' }; }
  if (!log || log.app !== 'BotArena' || log.logVersion !== 1) {
    return { error: 'Not a BotArena duel log (app/logVersion mismatch).' };
  }
  if (!Number.isInteger(log.seed) || !Array.isArray(log.legs) || log.legs.length !== 2) {
    return { error: 'Log needs an integer seed and exactly two legs.' };
  }
  for (const leg of log.legs) {
    if (!Array.isArray(leg.orders) || leg.orders.length !== 30) {
      return { error: 'Each leg must hold exactly 30 orders.' };
    }
  }
  if (!verifyLogHash(log)) {
    return { error: 'Hash mismatch: this log was edited after the duel.' };
  }
  return { log };
}
