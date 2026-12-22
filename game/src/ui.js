// BotArena screens: arena (live duel), replay, leaderboard, version
// comparison and the developer page. Everything renders from duel logs the
// deterministic engine produced, so what you step through is the real match.

import { playDuel, duelLogHash, START_CAPACITY } from './engine.js';
import { BUILT_IN_BOTS, BOT_VERSIONS, botById } from './bots.js';
import { runLeaderboard, compareVersions, exportDuelLog, importDuelLog } from './league.js';

const $ = (selector, root = document) => root.querySelector(selector);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotSeed = Number(params.get('seed') || 42);

function botOptions(selectedId, versions = false) {
  return (versions ? BOT_VERSIONS : BUILT_IN_BOTS)
    .map((bot) => `<option value="${bot.id}" ${bot.id === selectedId ? 'selected' : ''}>`
      + `${bot.name} v${bot.version}</option>`)
    .join('');
}

function bidText(bid, valid) {
  if (bid === null) return 'passed';
  return valid ? `bid <b>${bid}</b>` : `bid <b>${bid}</b> (invalid)`;
}

// Renders one duel at a step: step counts orders across both legs (0..60).
function duelView(log, step) {
  const legIndex = step >= 30 ? 1 : 0;
  const orderIndex = Math.min(29, step % 30);
  const leg = log.legs[legIndex];
  const row = leg.rows[orderIndex];
  const seatBots = leg.seats.map(botById);
  const before = orderIndex === 0
    ? { capacityAfter: [START_CAPACITY, START_CAPACITY], scoreAfter: [0, 0] }
    : leg.rows[orderIndex - 1];
  const shown = step === 0 ? before : row;
  const card = (seat) => {
    const bot = seatBots[seat];
    const won = step > 0 && row.winnerSeat === seat;
    return `<div class="bot-card seat-${seat === 0 ? 'a' : 'b'} ${won ? 'winner' : ''}">
      <h2>${bot.name} <span class="version">v${bot.version} · seat ${seat}</span></h2>
      <p class="blurb">${bot.blurb}</p>
      <div class="big-score">${shown.scoreAfter[seat]}</div>
      <div class="cap-bar"><div class="cap-fill" style="width:${(shown.capacityAfter[seat] / START_CAPACITY) * 100}%"></div></div>
      <div class="cap-label">capacity left ${shown.capacityAfter[seat]} / ${START_CAPACITY}</div>
      <div class="bid-chip">${step === 0 ? 'waiting for first order' : bidText(row.bids[seat], row.valid[seat])}</div>
    </div>`;
  };
  const strip = leg.rows.map((r, i) => {
    const cls = i >= orderIndex || step === 0 ? '' : (r.winnerSeat === 0 ? 'won-a' : r.winnerSeat === 1 ? 'won-b' : '');
    const now = i === orderIndex && step > 0 ? 'now' : '';
    return `<span class="${cls} ${now}">${i + 1}</span>`;
  }).join('');
  const finished = step >= 60;
  const verdict = finished
    ? (log.winner === null
      ? `Draw, ${log.totals[0]} – ${log.totals[1]}`
      : `${botById(log.winner).name} wins the duel ${Math.max(...log.totals)} – ${Math.min(...log.totals)}`)
    : `Leg ${legIndex + 1} of 2 · seats ${legIndex === 0 ? 'as drawn' : 'swapped'} · running total ${legIndex === 0 ? shown.scoreAfter[0] : log.legs[0].score[1] + shown.scoreAfter[0]} – ${legIndex === 0 ? shown.scoreAfter[1] : log.legs[0].score[0] + shown.scoreAfter[1]}`;
  return `<div class="versus">${card(0)}
    <div class="order-card">
      <div class="kicker">Order ${orderIndex + 1} of 30 · leg ${legIndex + 1}</div>
      <div class="size">${row.size} units</div>
      <div class="facts">price ceiling <b>${row.ceiling}</b> · cost ${row.cost} (3/unit)</div>
      <div class="why">${step === 0 ? 'Press play or step to reveal the sealed bids.' : row.why}</div>
    </div>${card(1)}</div>
    <div class="strip">${strip}</div>
    <div class="verdict">${verdict}</div>`;
}

function seedLine(log, big = false) {
  return `<div class="seedline ${big ? 'big' : ''}">seed <b>${log.seed}</b> · duel log hash <b>${log.hash}</b></div>`;
}

// ---- Arena screen -------------------------------------------------------
const arenaState = { log: null, step: 0, timer: null };
function renderArena() {
  const root = $('#screen-arena');
  root.innerHTML = `
    <div class="controls">
      <label>Bot A <select id="arena-a">${botOptions('taktik-1.0')}</select></label>
      <label>Bot B <select id="arena-b">${botOptions('sprint')}</select></label>
      <label>Seed <input id="arena-seed" type="number" value="${shotSeed}"></label>
      <button class="action" id="arena-new">New duel</button>
    </div>
    <div id="arena-stage"></div>
    <div class="transport">
      <button class="ghost" id="arena-back">◀ Step back</button>
      <button class="action" id="arena-play">▶ Play</button>
      <button class="ghost" id="arena-step">Step forward ▶</button>
    </div>
    <div id="arena-seedline"></div>`;
  const start = () => {
    arenaState.log = playDuel(
      botById($('#arena-a').value), botById($('#arena-b').value),
      Number($('#arena-seed').value) || 1,
    );
    arenaState.step = 0;
    drawArena();
  };
  const drawArena = () => {
    $('#arena-stage').innerHTML = duelView(arenaState.log, arenaState.step);
    $('#arena-seedline').innerHTML = seedLine(arenaState.log);
    $('#arena-play').textContent = arenaState.timer ? '⏸ Pause' : '▶ Play';
  };
  arenaState.draw = drawArena;
  $('#arena-new').onclick = start;
  $('#arena-step').onclick = () => { arenaState.step = Math.min(60, arenaState.step + 1); drawArena(); };
  $('#arena-back').onclick = () => { arenaState.step = Math.max(0, arenaState.step - 1); drawArena(); };
  $('#arena-play').onclick = () => {
    if (arenaState.timer) { clearInterval(arenaState.timer); arenaState.timer = null; drawArena(); return; }
    if (arenaState.step >= 60) arenaState.step = 0;
    arenaState.timer = setInterval(() => {
      arenaState.step += 1;
      if (arenaState.step >= 60) { clearInterval(arenaState.timer); arenaState.timer = null; }
      drawArena();
    }, 650);
    drawArena();
  };
  start();
  if (shot === 'arena') { arenaState.step = 17; drawArena(); }
}

// ---- Replay screen ------------------------------------------------------
const replayState = { log: null, step: 0 };
function renderReplay() {
  const root = $('#screen-replay');
  root.innerHTML = `
    <div class="controls">
      <label>Bot A <select id="replay-a">${botOptions('taktik-1.0')}</select></label>
      <label>Bot B <select id="replay-b">${botOptions('marge')}</select></label>
      <label>Seed <input id="replay-seed" type="number" value="${shotSeed}"></label>
      <button class="action" id="replay-open">Open replay</button>
      <label>Or import a duel log JSON <input id="replay-file" type="file" accept=".json"></label>
    </div>
    <div id="replay-stage"></div>
    <div class="transport">
      <button class="ghost" id="replay-back">◀ Previous order</button>
      <button class="ghost" id="replay-step">Next order ▶</button>
    </div>
    <div id="replay-seedline"></div>
    <p class="note" id="replay-note">Same seed and same two bots always produce exactly this log.
    Step through every order to see why it was won or lost.</p>`;
  const draw = () => {
    $('#replay-stage').innerHTML = duelView(replayState.log, replayState.step);
    $('#replay-seedline').innerHTML = seedLine(replayState.log, true);
  };
  const open = () => {
    replayState.log = playDuel(
      botById($('#replay-a').value), botById($('#replay-b').value),
      Number($('#replay-seed').value) || 1,
    );
    replayState.step = 0;
    draw();
  };
  $('#replay-open').onclick = open;
  $('#replay-step').onclick = () => { replayState.step = Math.min(60, replayState.step + 1); draw(); };
  $('#replay-back').onclick = () => { replayState.step = Math.max(0, replayState.step - 1); draw(); };
  $('#replay-file').onchange = async (event) => {
    try {
      replayState.log = importDuelLog(await event.target.files[0].text(), duelLogHash);
      replayState.step = 0;
      $('#replay-note').textContent = 'Imported log verified: its hash matches its contents.';
      draw();
    } catch (error) {
      $('#replay-note').textContent = `Import refused: ${error.message}`;
    }
  };
  open();
  if (shot === 'replay') { replayState.step = 12; draw(); }
}

// ---- Leaderboard screen -------------------------------------------------
function renderLeaderboard() {
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  const rows = runLeaderboard(BUILT_IN_BOTS, seeds);
  $('#screen-leaderboard').innerHTML = `
    <p class="note">Round-robin of all ${BUILT_IN_BOTS.length} built-in bots: every pair meets on
    seeds 1–20, each duel played in both seat orders. League points: 3 per win, 1 per draw.</p>
    <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
    <th>League points</th><th>Average score</th></tr>
    ${rows.map((row, i) => `<tr><td>${i + 1}</td><td><b>${row.name}</b></td><td>${row.played}</td>
      <td>${row.wins}</td><td>${row.draws}</td><td>${row.losses}</td>
      <td class="pts">${row.leaguePoints}</td><td>${row.averageScore.toFixed(1)}</td></tr>`).join('')}
    </table>`;
}

// ---- Version comparison screen ------------------------------------------
function renderCompare() {
  const root = $('#screen-compare');
  root.innerHTML = `
    <div class="controls">
      <label>Version X <select id="compare-x">${botOptions('taktik-1.0', true)}</select></label>
      <label>Version Y <select id="compare-y">${botOptions('taktik-2.0', true)}</select></label>
      <button class="action" id="compare-run">Compare</button>
    </div>
    <div id="compare-out"></div>`;
  const run = () => {
    const botX = botById($('#compare-x').value);
    const botY = botById($('#compare-y').value);
    const opponents = BUILT_IN_BOTS.filter((bot) => bot.id !== botX.id && bot.id !== botY.id).slice(0, 3);
    const seeds = Array.from({ length: 12 }, (_, i) => 101 + i);
    const result = compareVersions(botX, botY, opponents, seeds);
    const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
    $('#compare-out').innerHTML = `
      <p class="note">${botX.name} v${botX.version} and ${botY.name} v${botY.version} against the same
      three opponents on seeds 101–112. Total difference (Y − X):
      <b>${sign(result.difference)} points</b> over ${opponents.length * seeds.length} duels each.</p>
      <table><tr><th>Opponent</th><th>${botX.name} v${botX.version}</th>
      <th>${botY.name} v${botY.version}</th><th>Difference</th></tr>
      ${result.rows.map((row) => `<tr><td><b>${row.opponent}</b></td><td>${row.scoreX}</td>
        <td>${row.scoreY}</td><td class="pts">${sign(row.difference)}</td></tr>`).join('')}
      <tr><td><b>Total</b></td><td>${result.totalX}</td><td>${result.totalY}</td>
      <td class="pts">${sign(result.difference)}</td></tr></table>
      <h3>Orders where the result changed (${result.changedOrders.length})</h3>
      <div class="changed"><table>
      <tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size</th><th>Ceiling</th>
      <th>Bid X</th><th>Bid Y</th><th>Winner X</th><th>Winner Y</th></tr>
      ${result.changedOrders.slice(0, 40).map((c) => `<tr><td>${c.opponent}</td><td>${c.seed}</td>
        <td>${c.leg}</td><td>${c.order}</td><td>${c.size}</td><td>${c.ceiling}</td>
        <td>${c.bidX ?? 'pass'}</td><td>${c.bidY ?? 'pass'}</td>
        <td>${c.winnerX}</td><td>${c.winnerY}</td></tr>`).join('')}
      </table></div>`;
  };
  $('#compare-run').onclick = run;
  run();
}

// ---- Developer screen ---------------------------------------------------
function renderDeveloper() {
  const sample = playDuel(botById('taktik-1.0'), botById('sprint'), shotSeed);
  $('#screen-developer').innerHTML = `
    <div class="two-col"><div>
    <h3>The bot interface</h3>
    <p class="note">A bot is a JavaScript object with a <b>bid(state)</b> function. It sees the
    order, its own remaining capacity and the orders left — never the rival's bid.
    Return one integer bid, or <b>null</b> to pass. Deterministic bots replay exactly.</p>
    <pre>export const myBot = {
  id: 'my-bot',
  name: 'MyBot',
  version: '1.0',
  blurb: 'What it does, in one line.',
  bid(state) {
    // state.order { size, ceiling, cost }
    // state.capacityLeft, state.ordersLeft
    // state.score, state.seed, state.leg, state.seat
    if (state.capacityLeft &lt; state.order.size) return null;
    return state.order.cost + 2; // margin of 2
  },
};</pre>
    <p class="note">Add it to <b>BUILT_IN_BOTS</b> in <b>game/src/bots.js</b> and it appears in
    every screen, including the leaderboard round-robin.</p>
    </div><div>
    <h3>Duel log export / import</h3>
    <p class="note">Export the full log of Taktik vs Sprint, seed ${shotSeed}
    (hash <b>${sample.hash}</b>), or paste a log to verify and replay it.</p>
    <textarea id="dev-log" spellcheck="false"></textarea>
    <div class="transport" style="justify-content:flex-start">
      <button class="action" id="dev-export">Export duel log JSON</button>
      <button class="ghost" id="dev-import">Import &amp; verify</button>
    </div>
    <p class="note" id="dev-note"></p>
    </div></div>`;
  $('#dev-export').onclick = () => { $('#dev-log').value = exportDuelLog(sample); };
  $('#dev-import').onclick = () => {
    try {
      const log = importDuelLog($('#dev-log').value, duelLogHash);
      $('#dev-note').textContent = `Verified: seed ${log.seed}, hash ${log.hash}, `
        + `totals ${log.totals[0]} – ${log.totals[1]}. Open it on the Replay screen to step through.`;
    } catch (error) {
      $('#dev-note').textContent = `Import refused: ${error.message}`;
    }
  };
}

// ---- Tabs ---------------------------------------------------------------
const renderers = {
  arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
  compare: renderCompare, developer: renderDeveloper,
};
const rendered = new Set();
function show(screen) {
  document.querySelectorAll('#tabs button').forEach((button) => {
    button.classList.toggle('active', button.dataset.screen === screen);
  });
  document.querySelectorAll('section.screen').forEach((section) => {
    section.classList.toggle('active', section.id === `screen-${screen}`);
  });
  if (!rendered.has(screen)) { rendered.add(screen); renderers[screen](); }
}
document.querySelectorAll('#tabs button').forEach((button) => {
  button.onclick = () => show(button.dataset.screen);
});
show(shot && renderers[shot] ? shot : 'arena');
