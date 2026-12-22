// Leaderboard round-robin and version comparison, built on the duel engine.

import { playDuel } from './engine.js';

// Round-robin of all built-in bots: each pair meets on every seed, and each
// duel already plays both seat orders. League points: 3 per win, 1 per draw.
export function runLeaderboard(bots, seeds) {
  const table = new Map(bots.map((bot) => [bot.id, {
    id: bot.id, name: bot.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreSum: 0,
  }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = playDuel(bots[i], bots[j], seed);
        const a = table.get(bots[i].id);
        const b = table.get(bots[j].id);
        a.played += 1; b.played += 1;
        a.scoreSum += log.totals[0];
        b.scoreSum += log.totals[1];
        if (log.winner === null) {
          a.draws += 1; b.draws += 1;
          a.leaguePoints += 1; b.leaguePoints += 1;
        } else if (log.winner === bots[i].id) {
          a.wins += 1; b.losses += 1; a.leaguePoints += 3;
        } else {
          b.wins += 1; a.losses += 1; b.leaguePoints += 3;
        }
      }
    }
  }
  return [...table.values()]
    .map((row) => ({ ...row, averageScore: row.scoreSum / Math.max(1, row.played) }))
    .sort((x, y) => y.leaguePoints - x.leaguePoints || y.averageScore - x.averageScore);
}

// Version comparison: bot X and bot Y face the same opponents on the same
// seeds. Reports the score difference and every order whose winner changed.
export function compareVersions(botX, botY, opponents, seeds) {
  const rows = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  for (const opponent of opponents) {
    let scoreX = 0;
    let scoreY = 0;
    for (const seed of seeds) {
      const duelX = playDuel(botX, opponent, seed);
      const duelY = playDuel(botY, opponent, seed);
      scoreX += duelX.totals[0];
      scoreY += duelY.totals[0];
      for (let leg = 0; leg < 2; leg++) {
        for (let index = 0; index < 30; index++) {
          const rowX = duelX.legs[leg].rows[index];
          const rowY = duelY.legs[leg].rows[index];
          const winnerX = rowX.winnerSeat === null ? 'none'
            : duelX.legs[leg].seats[rowX.winnerSeat] === botX.id ? 'version' : 'opponent';
          const winnerY = rowY.winnerSeat === null ? 'none'
            : duelY.legs[leg].seats[rowY.winnerSeat] === botY.id ? 'version' : 'opponent';
          if (winnerX !== winnerY) {
            changedOrders.push({
              opponent: opponent.name, seed, leg: leg + 1, order: index + 1,
              size: rowX.size, ceiling: rowX.ceiling,
              bidX: leg === 0 ? rowX.bids[0] : rowX.bids[1],
              bidY: leg === 0 ? rowY.bids[0] : rowY.bids[1],
              winnerX, winnerY,
            });
          }
        }
      }
    }
    rows.push({ opponent: opponent.name, scoreX, scoreY, difference: scoreY - scoreX });
    totalX += scoreX;
    totalY += scoreY;
  }
  return { rows, totalX, totalY, difference: totalY - totalX, changedOrders };
}

// JSON export of a full duel log, and import with hash verification.
export function exportDuelLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLog(text, hashOf) {
  const log = JSON.parse(text);
  if (log.game !== 'botarena-sealed-bid-delivery') {
    throw new Error('Not a BotArena duel log.');
  }
  if (!Array.isArray(log.legs) || log.legs.length !== 2) {
    throw new Error('Duel log must hold exactly two legs.');
  }
  const expected = hashOf(log);
  if (log.hash !== expected) {
    throw new Error(`Log hash mismatch: file says ${log.hash}, contents hash to ${expected}.`);
  }
  return log;
}
