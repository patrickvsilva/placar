'use strict';

// Regras do vôlei: ganha o set quem chegar à pontuação combinada (`target`) com
// 2 de diferença. Não há limite de sets.
//
// Cada set guarda seus pontos (0 ou 1 = time que pontuou) e a pontuação com que foi
// jogado. Assim dá para desfazer um set fechado e mudar a pontuação entre os sets.

function countPoints(points) {
  const b = points.filter((team) => team === 1).length;
  return [points.length - b, b];
}

function volleyballScore({ points, sets }) {
  const results = sets.map((set) => countPoints(set.points));
  const setsWon = [0, 0];
  results.forEach(([a, b]) => (setsWon[a > b ? 0 : 1] += 1));
  return { points: countPoints(points), sets: results, setsWon };
}

function addVolleyballPoint(match, team) {
  match.points.push(team);
  const score = countPoints(match.points);
  if (score[team] >= match.target && score[team] - score[1 - team] >= 2) {
    match.sets.push({ target: match.target, points: match.points });
    match.points = [];
  }
}

// Desfaz o último ponto, reabrindo o set anterior se preciso. Retorna o time do ponto.
function removeVolleyballPoint(match) {
  if (match.points.length === 0 && match.sets.length > 0) {
    const { target, points } = match.sets.pop();
    match.target = target;
    match.points = points;
  }
  return match.points.pop();
}
