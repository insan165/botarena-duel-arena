// BotArena app: Arena (live duel), Replay, Leaderboard (round-robin),
// Version comparison and Developer page — all driven by duel-engine.js.
import { runDuel, botLabel, START_CAPACITY } from './duel-engine.js';
import { REFERENCE_BOTS, findBot, botId } from './reference-bots.js';
import { exportDuelLogJSON, downloadDuelLog, importDuelLogJSON } from './duel-log.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const state = {
  screen: 'arena',
  botAId: 'Taktik v2', botBId: 'Sprint v1', seed: 20261224,
  log: null, step: 0, playing: false, timer: null,
  league: null, compareX: 'Taktik v1', compareY: 'Taktik v2', compare: null,
  importMsg: '',
};

function newDuel() {
  stopPlay();
  state.log = runDuel(state.seed, findBot(state.botAId), findBot(state.botBId));
  state.step = 0;
}
function stopPlay() {
  state.playing = false;
  if (state.timer) { clearInterval(state.timer); state.timer = null; }
}
function botOptions(selected) {
  return REFERENCE_BOTS.map((b) =>
    `<option value="${esc(botId(b))}"${botId(b) === selected ? ' selected' : ''}>${esc(botId(b))}</option>`).join('');
}
function colorOf(label) {
  const bot = REFERENCE_BOTS.find((b) => botId(b) === label);
  return bot ? bot.color : '#eef2ff';
}
function blurbOf(label) {
  const bot = REFERENCE_BOTS.find((b) => botId(b) === label);
  return bot ? bot.blurb : '';
}

// Where the 0..60 step cursor sits: leg 1 orders, then leg 2 (swapped).
function cursor() {
  const legIdx = state.step > 30 ? 1 : 0;
  const within = state.step - legIdx * 30; // orders revealed in this leg
  const leg = state.log.legs[legIdx];
  const row = within > 0 ? leg.orders[within - 1] : null;
  const next = within < 30 ? leg.orders[within] : null;
  const prevLeg = legIdx === 1 ? state.log.legs[0] : null;
  // Running duel totals per bot label, up to the cursor.
  const totals = { [state.log.botA]: 0, [state.log.botB]: 0 };
  if (prevLeg) { totals[prevLeg.seatA] += prevLeg.scoreA; totals[prevLeg.seatB] += prevLeg.scoreB; }
  if (row) { totals[leg.seatA] += row.scoreA; totals[leg.seatB] += row.scoreB; }
  return { legIdx, leg, within, row, next, totals };
}

function renderSeedStrip() {
  $('#seedStrip').innerHTML =
    `<span><span class="k">SEED&nbsp;</span><span class="v">${state.log.seed}</span></span>` +
    `<span><span class="k">LOG HASH&nbsp;</span><span class="v hash">${state.log.hash}</span></span>` +
    `<span class="k">${esc(state.log.botA)} vs ${esc(state.log.botB)} · same seed + bots = same log</span>`;
}

const SCREENS = [
  ['arena', '⚔ Arena / live duel'], ['replay', '⏪ Replay'], ['league', '🏆 Leaderboard'],
  ['compare', '⇄ Version comparison'], ['dev', '</> Developer'],
];
function renderTabs() {
  $('#tabs').innerHTML = SCREENS.map(([id, label]) =>
    `<button data-screen="${id}" class="${state.screen === id ? 'on' : ''}">${label}</button>`).join('');
  document.querySelectorAll('#tabs button').forEach((btn) =>
    btn.addEventListener('click', () => { stopPlay(); state.screen = btn.dataset.screen; render(); }));
}

function botCard(seat, label, capacity, total, bid, note, isWinner) {
  const pct = Math.round((capacity / START_CAPACITY) * 100);
  return `<div class="botcard seat${seat}${isWinner ? ' winner' : ''}">
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · wins equal bids' : ''}</div>
    <div class="botname" style="color:${colorOf(label)}">${esc(label)}</div>
    <div class="blurb">${esc(blurbOf(label))}</div>
    <div class="bigscore">${total}<small style="font-size:16px;color:var(--muted)"> pts total</small></div>
    <div class="capbar"><div class="capfill${capacity <= 6 ? ' low' : ''}" style="width:${pct}%"></div></div>
    <div class="note">Capacity left: <b>${capacity} / ${START_CAPACITY}</b></div>
    <div class="bid">${bid === null || bid === undefined ? '—' : bid} <small>${esc(note || '')}</small></div>
  </div>`;
}

function duelView(withWhy) {
  const c = cursor();
  const shown = c.row || c.next;
  const capA = c.row ? c.row.capacityA : START_CAPACITY;
  const capB = c.row ? c.row.capacityB : START_CAPACITY;
  const finished = state.step >= 60;
  const verdict = finished
    ? (state.log.winner === 'draw'
        ? `🤝 Draw — ${state.log.totals[state.log.botA]} : ${state.log.totals[state.log.botB]}`
        : `🏆 ${esc(state.log.winner)} wins the duel ${state.log.totals[state.log.botA]} : ${state.log.totals[state.log.botB]}`)
    : c.row
      ? (c.row.winnerSeat
          ? `${esc(c.row.winnerSeat === 'A' ? c.leg.seatA : c.leg.seatB)} wins order #${c.row.n} · +${c.row.profit} pts`
          : `Order #${c.row.n} goes to nobody`)
      : 'Press ▶ Play or Step to reveal the sealed bids, order by order.';
  const pips = c.leg.orders.map((o, i) => {
    const revealed = i < c.within;
    const cls = !revealed ? '' : o.winnerSeat === 'A' ? 'A' : o.winnerSeat === 'B' ? 'B' : 'none';
    const now = i === c.within - 1 ? ' now' : '';
    return `<div class="pip ${cls}${now}" title="Order ${o.n}: size ${o.size}, ceiling ${o.ceiling}">${o.n}</div>`;
  }).join('');
  const logRows = c.leg.orders.slice(0, c.within).map((o) =>
    `<tr${o.n === c.within ? ' class="hl"' : ''}><td>#${o.n}</td><td>${o.size}</td><td>${o.ceiling}</td><td>${o.cost}</td>` +
    `<td>${o.bidA ?? 'pass'}${o.validA ? '' : ' ✗'}</td><td>${o.bidB ?? 'pass'}${o.validB ? '' : ' ✗'}</td>` +
    `<td>${o.winnerSeat ? esc(o.winnerSeat === 'A' ? c.leg.seatA : c.leg.seatB) : 'nobody'}</td><td>+${o.profit}</td>` +
    `<td>${o.capacityA} / ${o.capacityB}</td><td>${o.scoreA} : ${o.scoreB}</td></tr>`).join('');
  return `
  <div class="duelgrid">
    ${botCard('A', c.leg.seatA, capA, c.totals[c.leg.seatA], c.row ? c.row.bidA : null, c.row ? 'bid · ' + c.row.noteA : 'sealed bid', !!(c.row && c.row.winnerSeat === 'A'))}
    <div class="panel ordercard">
      <div class="ordertitle">LEG ${c.legIdx + 1} OF 2 ${c.legIdx === 1 ? '· SEATS SWAPPED' : ''} · ORDER ${Math.min(c.within + (c.row ? 0 : 1), 30)} / 30</div>
      <div class="ordernums">
        <div><div class="n">${shown.size}</div><div class="l">SIZE (UNITS)</div></div>
        <div><div class="n">${shown.ceiling}</div><div class="l">CEILING (PTS)</div></div>
        <div><div class="n">${shown.cost}</div><div class="l">COST 3×${shown.size}</div></div>
      </div>
      <div class="verdict">${verdict}</div>
      <div class="note">Valid bid: whole number, above cost ${shown.cost}, at most ceiling ${shown.ceiling}, capacity permitting. Lowest valid bid wins.</div>
    </div>
    ${botCard('B', c.leg.seatB, capB, c.totals[c.leg.seatB], c.row ? c.row.bidB : null, c.row ? 'bid · ' + c.row.noteB : 'sealed bid', !!(c.row && c.row.winnerSeat === 'B'))}
  </div>
  ${withWhy && c.row ? `<div class="why">Why order #${c.row.n} ended this way: ${esc(c.row.reason)}. ` +
    `Capacity now ${c.row.capacityA} (Seat A) / ${c.row.capacityB} (Seat B); leg score ${c.row.scoreA} : ${c.row.scoreB}.</div>` : ''}
  <div class="track">${pips}</div>
  <div class="note">Order track, leg ${c.legIdx + 1}: blue = Seat A won, orange = Seat B won, grey = nobody. Step ${state.step} / 60.</div>
  <div class="panel logbox" style="margin-top:10px"><table>
    <tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Cost</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Profit</th><th>Capacity A/B</th><th>Leg score</th></tr>
    ${logRows || '<tr><td colspan="10">No orders revealed yet.</td></tr>'}
  </table></div>`;
}

function transport() {
  return `<div class="controls">
    <button class="ghost" id="btnBack" ${state.step === 0 ? 'disabled' : ''}>⏮ Step back</button>
    <button class="act" id="btnPlay">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="ghost" id="btnFwd" ${state.step >= 60 ? 'disabled' : ''}>Step forward ⏭</button>
    <button class="ghost" id="btnEnd">⏩ To final result</button>
    <button class="ghost" id="btnRestart">↺ Restart duel</button>
  </div>`;
}
function wireTransport() {
  $('#btnBack').onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  $('#btnFwd').onclick = () => { stopPlay(); state.step = Math.min(60, state.step + 1); render(); };
  $('#btnEnd').onclick = () => { stopPlay(); state.step = 60; render(); };
  $('#btnRestart').onclick = () => { stopPlay(); state.step = 0; render(); };
  $('#btnPlay').onclick = () => {
    if (state.playing) { stopPlay(); render(); return; }
    if (state.step >= 60) state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      state.step += 1;
      if (state.step >= 60) stopPlay();
      render();
    }, 650);
    render();
  };
}

function renderArena() {
  $('#app').innerHTML = `
  <div class="controls">
    <div><label>BOT A (SEAT A, LEG 1)</label><select id="selA">${botOptions(state.botAId)}</select></div>
    <div><label>BOT B (SEAT B, LEG 1)</label><select id="selB">${botOptions(state.botBId)}</select></div>
    <div><label>SEED</label><input type="number" id="seedIn" value="${state.seed}"></div>
    <button class="act" id="btnNew">New duel from seed</button>
    <button class="ghost" id="btnRandomSeed">🎲 Random seed</button>
  </div>
  ${transport()}
  ${duelView(false)}`;
  $('#btnNew').onclick = () => {
    state.botAId = $('#selA').value; state.botBId = $('#selB').value;
    state.seed = Math.trunc(Number($('#seedIn').value)) || 1;
    newDuel(); render();
  };
  $('#btnRandomSeed').onclick = () => {
    state.seed = 1 + Math.floor(Math.random() * 99999999);
    state.botAId = $('#selA').value; state.botBId = $('#selB').value;
    newDuel(); render();
  };
  wireTransport();
}

function renderReplay() {
  $('#app').innerHTML = `
  <div class="controls">
    <div><label>REOPEN DUEL: BOT A</label><select id="selA">${botOptions(state.botAId)}</select></div>
    <div><label>BOT B</label><select id="selB">${botOptions(state.botBId)}</select></div>
    <div><label>SEED</label><input type="number" id="seedIn" value="${state.seed}"></div>
    <button class="act" id="btnOpen">Open replay from seed</button>
  </div>
  <div class="panel" style="margin-bottom:12px">
    <label>STEP THROUGH EVERY ORDER — ${state.step} / 60 (LEG 1: 1–30, LEG 2 SEATS SWAPPED: 31–60)</label>
    <input type="range" id="scrub" min="0" max="60" step="1" value="${state.step}">
  </div>
  ${transport()}
  ${duelView(true)}
  <p class="note">Determinism check: reopen this seed with the same two bots anywhere — the orders, bids,
  winners and the log hash above are always identical. Imported logs (Developer page) replay here too,
  after their hash is verified.</p>`;
  $('#btnOpen').onclick = () => {
    state.botAId = $('#selA').value; state.botBId = $('#selB').value;
    state.seed = Math.trunc(Number($('#seedIn').value)) || 1;
    newDuel(); state.step = 60; render();
  };
  $('#scrub').oninput = (e) => { stopPlay(); state.step = Number(e.target.value); render(); };
  wireTransport();
}

// Round-robin: every pair, both seat orders, three seeds each.
function computeLeague() {
  const seeds = [101, 202, 303];
  const table = new Map(REFERENCE_BOTS.map((b) => [botId(b),
    { label: botId(b), w: 0, d: 0, l: 0, pts: 0, score: 0, duels: 0 }]));
  for (let i = 0; i < REFERENCE_BOTS.length; i++) {
    for (let j = i + 1; j < REFERENCE_BOTS.length; j++) {
      for (const seed of seeds) {
        for (const [x, y] of [[REFERENCE_BOTS[i], REFERENCE_BOTS[j]], [REFERENCE_BOTS[j], REFERENCE_BOTS[i]]]) {
          const log = runDuel(seed, x, y);
          for (const bot of [x, y]) {
            const row = table.get(botId(bot));
            row.duels += 1;
            row.score += log.totals[botLabel(bot)];
          }
          const rx = table.get(botId(x)); const ry = table.get(botId(y));
          if (log.winner === 'draw') { rx.d++; ry.d++; rx.pts += 1; ry.pts += 1; }
          else if (log.winner === botLabel(x)) { rx.w++; ry.l++; rx.pts += 3; }
          else { ry.w++; rx.l++; ry.pts += 3; }
        }
      }
    }
  }
  return [...table.values()].sort((a, b) =>
    b.pts - a.pts || (b.score / b.duels) - (a.score / a.duels) || a.label.localeCompare(b.label));
}

function renderLeague() {
  if (!state.league) state.league = computeLeague();
  const rows = state.league.map((r, i) =>
    `<tr${i === 0 ? ' class="hl"' : ''}><td>${i + 1}. <b style="color:${colorOf(r.label)}">${esc(r.label)}</b></td>` +
    `<td>${r.duels}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td><b>${r.pts}</b></td>` +
    `<td>${(r.score / r.duels).toFixed(1)}</td></tr>`).join('');
  $('#app').innerHTML = `
  <div class="panel">
    <h2 style="margin:4px 0 6px">🏆 Round-robin leaderboard — all ${REFERENCE_BOTS.length} built-in bots</h2>
    <p class="note">Every pair duels in <b>both seat orders</b> on seeds 101, 202 and 303
    (${state.league[0].duels} duels per bot, each duel = 30 orders × 2 legs with seats swapped).
    League points: <b>3 per win, 1 per draw</b>. Fully deterministic — rerun it, same table.</p>
    <table><tr><th>Bot</th><th>Duels</th><th>Wins</th><th>Draws</th><th>Losses</th><th>League pts</th><th>Avg score</th></tr>
    ${rows}</table>
    <p class="note">${REFERENCE_BOTS.map((b) => `<b style="color:${b.color}">${esc(botId(b))}</b> — ${esc(b.blurb)}`).join('<br>')}</p>
  </div>`;
}

// Version X vs version Y against the same three opponents, same seeds.
const COMPARE_OPPONENTS = ['Sprint v1', 'Marge v2', 'Sniper v1'];
const COMPARE_SEEDS = [11, 22, 33];
function computeCompare() {
  const x = findBot(state.compareX); const y = findBot(state.compareY);
  const perOpponent = []; const changed = [];
  let totalX = 0; let totalY = 0;
  for (const oppId of COMPARE_OPPONENTS) {
    const opp = findBot(oppId);
    let scoreX = 0; let scoreY = 0; let winsX = 0; let winsY = 0;
    for (const seed of COMPARE_SEEDS) {
      const logX = runDuel(seed, x, opp);
      const logY = runDuel(seed, y, opp);
      scoreX += logX.totals[botLabel(x)]; scoreY += logY.totals[botLabel(y)];
      if (logX.winner === botLabel(x)) winsX++;
      if (logY.winner === botLabel(y)) winsY++;
      for (let leg = 0; leg < 2; leg++) {
        for (let n = 0; n < 30; n++) {
          const ox = logX.legs[leg].orders[n]; const oy = logY.legs[leg].orders[n];
          const seatOfHero = leg === 0 ? 'A' : 'B';
          const heroWonX = ox.winnerSeat === seatOfHero;
          const heroWonY = oy.winnerSeat === seatOfHero;
          const profitX = heroWonX ? ox.profit : 0;
          const profitY = heroWonY ? oy.profit : 0;
          if (heroWonX !== heroWonY || profitX !== profitY) {
            changed.push({ opp: oppId, seed, leg: leg + 1, n: ox.n, size: ox.size, ceiling: ox.ceiling,
              bidX: leg === 0 ? ox.bidA : ox.bidB, bidY: leg === 0 ? oy.bidA : oy.bidB,
              wonX: heroWonX, wonY: heroWonY, profitX, profitY });
          }
        }
      }
    }
    totalX += scoreX; totalY += scoreY;
    perOpponent.push({ opp: oppId, scoreX, scoreY, winsX, winsY });
  }
  return { perOpponent, changed, totalX, totalY };
}

function renderCompare() {
  if (!state.compare) state.compare = computeCompare();
  const c = state.compare;
  const diff = c.totalY - c.totalX;
  const oppRows = c.perOpponent.map((r) =>
    `<tr><td>vs <b>${esc(r.opp)}</b></td><td>${r.scoreX} (${r.winsX}W)</td><td>${r.scoreY} (${r.winsY}W)</td>` +
    `<td class="${r.scoreY - r.scoreX >= 0 ? 'pos' : 'neg'}">${r.scoreY - r.scoreX >= 0 ? '+' : ''}${r.scoreY - r.scoreX}</td></tr>`).join('');
  const changedRows = c.changed.slice(0, 40).map((r) =>
    `<tr><td>${esc(r.opp)}</td><td>${r.seed}</td><td>${r.leg}</td><td>#${r.n}</td><td>${r.size}</td><td>${r.ceiling}</td>` +
    `<td>${r.bidX ?? 'pass'} → ${r.wonX ? 'won +' + r.profitX : 'lost'}</td>` +
    `<td>${r.bidY ?? 'pass'} → ${r.wonY ? 'won +' + r.profitY : 'lost'}</td></tr>`).join('');
  $('#app').innerHTML = `
  <div class="controls">
    <div><label>VERSION X (BEFORE)</label><select id="selX">${botOptions(state.compareX)}</select></div>
    <div><label>VERSION Y (AFTER)</label><select id="selY">${botOptions(state.compareY)}</select></div>
    <button class="act" id="btnCompare">Compare on identical tasks</button>
  </div>
  <div class="panel">
    <h2 style="margin:4px 0 6px">⇄ ${esc(state.compareX)} → ${esc(state.compareY)}:
      <span class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${diff} pts</span>
      (${c.totalX} → ${c.totalY})</h2>
    <p class="note">Both versions face the <b>same three opponents</b> (${COMPARE_OPPONENTS.join(', ')})
    on the <b>same seeds</b> (${COMPARE_SEEDS.join(', ')}), seated identically — so every point of
    difference is the version change, never the draw. ${c.changed.length} orders changed outcome.</p>
    <table><tr><th>Opponent (3 seeds)</th><th>${esc(state.compareX)} score</th><th>${esc(state.compareY)} score</th><th>Difference</th></tr>
    ${oppRows}
    <tr class="hl"><td><b>Total</b></td><td><b>${c.totalX}</b></td><td><b>${c.totalY}</b></td>
    <td class="${diff >= 0 ? 'pos' : 'neg'}">${diff >= 0 ? '+' : ''}${diff}</td></tr></table>
  </div>
  <div class="panel" style="margin-top:12px">
    <h3 style="margin:4px 0">Orders where the result changed (${c.changed.length})</h3>
    <div class="logbox"><table>
      <tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th>
      <th>${esc(state.compareX)} bid → result</th><th>${esc(state.compareY)} bid → result</th></tr>
      ${changedRows || '<tr><td colspan="8">No order changed — the versions bid identically here.</td></tr>'}
    </table></div>
  </div>`;
  $('#btnCompare').onclick = () => {
    state.compareX = $('#selX').value; state.compareY = $('#selY').value;
    state.compare = computeCompare(); render();
  };
}

function renderDev() {
  $('#app').innerHTML = `
  <div class="grid2">
    <div class="panel">
      <h2 style="margin:4px 0">Bot interface</h2>
      <p class="note">A bot is a JavaScript object with a <b>bid(visibleState)</b> function.
      It returns one hidden whole-number bid, or <b>null</b> to pass. It sees only what the
      rules allow: the order, the ceiling and its own capacity — never the rival's bid.</p>
      <pre>// game/src/reference-bots.js
export const myBot = {
  name: 'MyBot', version: 'v1',
  blurb: 'What this strategy does.',
  bid(state) {
    // state: { orderNumber, ordersLeft,
    //   size, ceiling, cost, capacityLeft,
    //   myScore, seat, random() }
    if (state.capacityLeft &lt; state.size)
      return null;              // pass
    const margin = state.ceiling - state.cost;
    if (margin &lt; 2) return null;
    // valid: cost &lt; bid &lt;= ceiling
    return state.cost + Math.ceil(margin / 2);
  },
};
// Add it to REFERENCE_BOTS and it joins
// the Arena, Replay, league &amp; compare.</pre>
      <p class="note"><b>random()</b> is a seeded stream: use it instead of Math.random()
      and your bot stays deterministic — same seed, same duel, same log hash.</p>
    </div>
    <div class="panel">
      <h2 style="margin:4px 0">Duel log JSON — export / import</h2>
      <p class="note">Full log of the current duel (seed ${state.log.seed}, hash ${state.log.hash}):
      both legs, every bid, winner, capacity, score and reason.</p>
      <textarea id="exportBox" readonly>${esc(exportDuelLogJSON(state.log))}</textarea>
      <div class="controls" style="margin-top:10px">
        <button class="act" id="btnDownload">⬇ Download duel log JSON</button>
        <button class="ghost" id="btnCopy">Copy JSON</button>
      </div>
      <label>IMPORT A DUEL LOG (PASTE JSON — HASH IS VERIFIED, THEN IT OPENS IN REPLAY)</label>
      <textarea id="importBox" placeholder='{"app":"BotArena","logVersion":1,"seed":…}'></textarea>
      <div class="controls" style="margin-top:10px">
        <button class="act" id="btnImport">Import &amp; open in Replay</button>
      </div>
      <p class="note" id="importMsg">${esc(state.importMsg)}</p>
    </div>
  </div>`;
  $('#btnDownload').onclick = () => downloadDuelLog(state.log);
  $('#btnCopy').onclick = () => { $('#exportBox').select(); document.execCommand('copy'); };
  $('#btnImport').onclick = () => {
    const result = importDuelLogJSON($('#importBox').value);
    if (result.error) { state.importMsg = '✗ ' + result.error; render(); return; }
    state.log = result.log;
    state.seed = result.log.seed;
    state.botAId = result.log.botA; state.botBId = result.log.botB;
    state.step = 60; state.screen = 'replay';
    state.importMsg = '✓ Log imported, hash verified.';
    render();
  };
}

function render() {
  renderSeedStrip();
  renderTabs();
  if (state.screen === 'arena') renderArena();
  else if (state.screen === 'replay') renderReplay();
  else if (state.screen === 'league') renderLeague();
  else if (state.screen === 'compare') renderCompare();
  else renderDev();
}

// Screenshot / deep-link presets: ?shot=arena|replay|league|compare
// (also ?screen=&seed=&a=&b=&step= for sharing an exact duel moment).
function applyQueryPreset() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (shot === 'arena') { state.screen = 'arena'; state.step = 17; }
  if (shot === 'replay') { state.screen = 'replay'; state.step = 42; }
  if (shot === 'league') state.screen = 'league';
  if (shot === 'compare') state.screen = 'compare';
  if (q.get('screen')) state.screen = q.get('screen');
  if (q.get('seed')) state.seed = Math.trunc(Number(q.get('seed'))) || state.seed;
  if (q.get('a')) state.botAId = q.get('a');
  if (q.get('b')) state.botBId = q.get('b');
  newDuel();
  if (q.get('step')) state.step = Math.max(0, Math.min(60, Number(q.get('step')) || 0));
  else if (shot === 'arena') state.step = 17;
  else if (shot === 'replay') state.step = 42;
}

applyQueryPreset();
render();
