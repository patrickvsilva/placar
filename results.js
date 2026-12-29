'use strict';

// Classificação a partir dos resultados salvos. Cada resultado tem
// { teams: [{ id, name }, { id, name }], score: [a, b] }; placar igual é empate.
// Ordem: vitórias, saldo (`won - lost`), menos derrotas e nome.
function standings(results) {
  const table = new Map();
  for (const { teams, score } of results) {
    teams.forEach(({ id, name }, i) => {
      const row = table.get(id) ?? { id, played: 0, wins: 0, draws: 0, losses: 0, won: 0, lost: 0 };
      const diff = score[i] - score[1 - i];
      row.name = name; // o nome mais recente
      row.played += 1;
      if (diff > 0) row.wins += 1;
      else if (diff < 0) row.losses += 1;
      else row.draws += 1;
      row.won += score[i];
      row.lost += score[1 - i];
      table.set(id, row);
    });
  }
  return [...table.values()].sort((a, b) =>
    b.wins - a.wins
    || (b.won - b.lost) - (a.won - a.lost)
    || a.losses - b.losses
    || a.name.localeCompare(b.name, 'pt-BR'));
}
