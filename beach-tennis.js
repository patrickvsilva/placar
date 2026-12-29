'use strict';

// Regras do beach tennis. O placar é sempre recalculado a partir da sequência
// de pontos (0 ou 1 = time que pontuou), então desfazer é só tirar o último.
//
// - Game sem vantagem: em 40-40, o próximo ponto decide.
// - Set até 6 games com 2 de diferença; em 6-6, tie-break até 7 com 2 de diferença.
// - 'best3': vence quem ganhar 2 sets.
// - 'games4': jogo curto de 4 games, sem sets; vence quem ganhar 3.
// - Em 1 a 1 (sets) ou 2 a 2 (games), o desempate (`decider`) é 'super' (super
//   tie-break até 10) ou 'normal' (mais um set ou game). Enquanto for null, a fase
//   é 'choose' e o jogo espera.
// - 'set1': um set só.
// - O saque alterna a cada game (o tie-break conta como um). Nos tie-breaks, quem
//   começa saca 1 ponto e depois cada time saca 2 seguidos.

const SETS_TO_WIN = { games4: 1, set1: 1, best3: 2 };
const GAME_POINTS = ['0', '15', '30', '40'];

function beachTennisScore(points, format, firstServer = 0, decider = null) {
  const setsToWin = SETS_TO_WIN[format];
  const short = format === 'games4';
  const sets = []; // sets encerrados: [games do time 0, games do time 1]
  const setsWon = [0, 0];
  let games = [0, 0];
  let current = [0, 0];
  let gamesPlayed = 0; // no jogo todo, para alternar o saque
  let winner = null;
  let deciderStart = null; // quantos pontos havia quando o desempate começou
  let played = 0; // pontos que contam (os que sobram depois do fim do jogo são ignorados)

  const isDecider = () => (short
    ? games[0] === 2 && games[1] === 2
    : setsToWin > 1 && setsWon.every((n) => n === setsToWin - 1));
  const isSuper = () => isDecider() && decider === 'super';
  const isChoosing = () => isDecider() && decider === null;
  const isTiebreak = () => games[0] === 6 && games[1] === 6;

  function winSet(team, result) {
    sets.push(result);
    setsWon[team] += 1;
    games = [0, 0];
    if (setsWon[team] === setsToWin) winner = team;
  }

  for (const team of points) {
    if (winner !== null || isChoosing()) break;
    played += 1;
    current[team] += 1;

    const target = isSuper() ? 10 : isTiebreak() ? 7 : 4;
    const margin = target === 4 ? 1 : 2;
    const lead = current[team] - current[1 - team];
    if (current[team] < target || lead < margin) continue;

    const wasDecider = isDecider();
    if (isSuper() && !short) {
      winSet(team, current);
    } else {
      const wasTiebreak = isTiebreak();
      games[team] += 1;
      if (short ? games[team] === 3 : wasTiebreak || (games[team] >= 6 && games[team] - games[1 - team] >= 2)) {
        winSet(team, games);
      }
    }
    if (!wasDecider && winner === null && isDecider()) deciderStart = played;
    current = [0, 0];
    gamesPlayed += 1;
  }

  let phase = 'game';
  if (winner !== null) phase = 'over';
  else if (isChoosing()) phase = 'choose';
  else if (isSuper()) phase = 'super';
  else if (isTiebreak()) phase = 'tiebreak';
  else if (current[0] === 3 && current[1] === 3) phase = 'deciding';

  const numeric = phase === 'super' || phase === 'tiebreak';
  const serveTurns = numeric ? Math.ceil((current[0] + current[1]) / 2) : 0;
  return {
    phase,
    winner,
    server: winner === null ? (firstServer + gamesPlayed + serveTurns) % 2 : null,
    played,
    deciderStart,
    sets,
    setsWon,
    games,
    points: current.map((p) => (numeric ? String(p) : GAME_POINTS[p])),
  };
}
