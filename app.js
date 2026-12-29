'use strict';

const STORAGE_KEY = 'placar:v1';
const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 12;
const SWIPE_PX = 40;
const REPEAT_START_MS = 250;
const REPEAT_MIN_MS = 80;
const REPEAT_ACCEL = 0.85;

const PALETTE = [
  '#e53935', '#fb8c00', '#fdd835', '#43a047', '#00897b',
  '#1e88e5', '#5e35b1', '#d81b60', '#f5f5f5', '#212121',
];

const DEFAULT_STATE = {
  teams: [
    { id: 1, name: 'Time A', color: '#1e88e5' },
    { id: 2, name: 'Time B', color: '#e53935' },
  ],
  playing: [1, 2], // ids dos times em quadra
  swapped: false,
  mode: 'simple', // 'simple', 'volley' ou 'beach'
  simple: { score: [0, 0] },
  // points: sequência de times (0 ou 1) que pontuaram
  volley: { target: 12, points: [], sets: [] },
  // decider: desempate escolhido ('super' ou 'normal'), null enquanto não houver escolha
  beach: { format: 'best3', firstServer: 0, decider: null, points: [] },
  results: [],
};

const VOLLEY_TARGETS = [10, 12, 15, 25];

const MODE_NAMES = { simple: 'Simples', volley: 'Vôlei', beach: 'Beach tennis' };

const BEACH_STATUS = {
  deciding: 'Ponto decisivo',
  tiebreak: 'Tie-break',
  super: 'Super tie-break',
  choose: 'Escolha o desempate',
};

const UNDO_HINT = 'Toque ou arraste para cima para marcar o ponto · arraste para baixo para desfazer o último · segure para ir desfazendo';
const HINTS = {
  simple: 'Toque ou arraste para cima para somar · arraste para baixo para tirar 1 · segure para ir tirando',
  volley: UNDO_HINT,
  beach: UNDO_HINT,
};

const board = document.getElementById('board');
const sections = [...document.querySelectorAll('.team')];
const dialog = document.getElementById('settings');
const deciderDialog = document.getElementById('decider');
const resultsDialog = document.getElementById('results');

let state = load();

// --- Estado ---

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.teams) && saved.teams.length >= 2) return restore(saved);
  } catch {
    // sem armazenamento disponível: segue com o padrão
  }
  return structuredClone(DEFAULT_STATE);
}

// Aceita também o formato antigo: dois times sem id, com a pontuação simples dentro deles.
function restore(saved) {
  const base = structuredClone(DEFAULT_STATE);
  const teams = saved.teams.map((t, i) => {
    const id = t.id ?? i + 1;
    return { id, name: t.name || defaultName(id), color: t.color || PALETTE[i % PALETTE.length] };
  });
  const [a, b] = saved.playing ?? [];
  const known = (id) => teams.some((t) => t.id === id);
  const onlyPoints = (points) => (Array.isArray(points) ? points.filter((p) => p === 0 || p === 1) : []);
  const beach = saved.beach ?? {};
  const volley = saved.volley ?? {};
  return {
    teams,
    playing: known(a) && known(b) && a !== b ? [a, b] : [teams[0].id, teams[1].id],
    swapped: !!saved.swapped,
    mode: Object.hasOwn(MODE_NAMES, saved.mode) ? saved.mode : base.mode,
    simple: { score: saved.simple?.score ?? saved.teams.slice(0, 2).map((t) => t.score || 0) },
    volley: {
      target: VOLLEY_TARGETS.includes(volley.target) ? volley.target : base.volley.target,
      points: onlyPoints(volley.points),
      sets: Array.isArray(volley.sets) ? volley.sets : [],
    },
    beach: {
      // 'best4' e 'set' são os nomes antigos de 'games4' e 'normal'
      format: beach.format === 'best4' ? 'games4'
        : Object.hasOwn(SETS_TO_WIN, beach.format) ? beach.format : base.beach.format,
      firstServer: beach.firstServer === 1 ? 1 : 0,
      decider: { super: 'super', normal: 'normal', set: 'normal' }[beach.decider] ?? null,
      points: onlyPoints(beach.points),
    },
    results: Array.isArray(saved.results) ? saved.results : [],
  };
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignora (modo privado, cota cheia etc.)
  }
}

function defaultName(id) {
  return `Time ${id <= 26 ? String.fromCharCode(64 + id) : id}`;
}

function teamById(id) {
  return state.teams.find((t) => t.id === id);
}

// Time em quadra no lado i (0 ou 1).
function teamAt(i) {
  return teamById(state.playing[i]);
}

// --- Renderização ---

function textColorFor(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#111' : '#fff';
}

function render() {
  const views = { simple: simpleView, volley: volleyView, beach: beachView }[state.mode]();
  board.classList.toggle('swapped', state.swapped);
  board.classList.toggle('detailed', state.mode !== 'simple');
  sections.forEach((section, i) => {
    const team = teamAt(i);
    const { main, status = '', cells = [], serving = false } = views[i];
    const score = section.querySelector('.score');
    section.style.setProperty('--bg', team.color);
    section.style.setProperty('--fg', textColorFor(team.color));
    section.querySelector('.name-text').textContent = team.name;
    section.classList.toggle('serving', serving);
    section.querySelector('.status').textContent = status;
    section.querySelector('.sets').replaceChildren(...cells.map(renderCell));
    score.textContent = main;
    score.classList.toggle('long', main >= 100);
  });
}

function renderCell({ text, label, won, current }) {
  const cell = document.createElement('span');
  cell.className = 'set';
  cell.classList.toggle('won', !!won);
  cell.classList.toggle('current', !!current);
  if (label) {
    cell.setAttribute('role', 'img');
    cell.setAttribute('aria-label', label);
  }
  cell.textContent = text;
  return cell;
}

// Cada modo devolve, por lado: main (número grande), status, cells e serving.

function simpleView() {
  return state.simple.score.map((main) => ({ main }));
}

// No vôlei cada set vale uma vitória, então cada um conta como um jogo na classificação.
function volleyGames() {
  return state.results
    .filter((r) => r.mode === 'volley')
    .flatMap(({ teams, sets }) => sets.map((score) => ({ teams, score })));
}

function volleyView() {
  const saved = standings(volleyGames());
  const { points, sets, setsWon } = volleyballScore(state.volley);
  const last = sets.at(-1);
  return [0, 1].map((i) => {
    // Vitórias da equipe: as salvas, contra qualquer adversário, mais as do jogo atual.
    const wins = (saved.find((row) => row.id === teamAt(i).id)?.wins ?? 0) + setsWon[i];
    return {
      main: points[i],
      status: last ? `Último set: ${last[i]} a ${last[1 - i]}` : '',
      cells: [{ text: `${wins} ${wins === 1 ? 'vitória' : 'vitórias'}`, won: true }],
    };
  });
}

function beachScore() {
  const { points, format, firstServer, decider } = state.beach;
  return beachTennisScore(points, format, firstServer, decider);
}

// Resultado final: sets ganhos, ou games se o jogo não for disputado em sets.
function beachFinalScore(beach) {
  return SETS_TO_WIN[state.beach.format] === 1 ? beach.sets[0] : beach.setsWon;
}

function beachView() {
  const beach = beachScore();
  const over = beach.phase === 'over';
  // No desempate por sets não há games em andamento: os pontos já são o número grande.
  const showGames = !over
    && (state.beach.format === 'games4' || !['super', 'choose'].includes(beach.phase));
  return [0, 1].map((i) => {
    const cells = beach.sets.map((set) => ({ text: set[i], won: set[i] > set[1 - i] }));
    if (showGames) cells.push({ text: beach.games[i], current: true });
    cells.forEach((cell, n) => {
      cell.label = state.beach.format === 'games4' ? `Games: ${cell.text}` : `Set ${n + 1}: ${cell.text}`;
    });
    return {
      main: over ? beachFinalScore(beach)[i] : beach.points[i],
      status: over ? (beach.winner === i ? 'Venceu!' : '') : BEACH_STATUS[beach.phase],
      cells,
      serving: beach.server === i,
    };
  });
}

// --- Pontuação ---

function addPoint(i) {
  if (state.mode === 'beach') {
    const { phase } = beachScore();
    if (phase === 'choose') askDecider();
    if (phase === 'over' || phase === 'choose') return;
    state.beach.points.push(i);
  } else if (state.mode === 'volley') {
    addVolleyballPoint(state.volley, i);
  } else {
    state.simple.score[i] += 1;
  }
  commitScore(i, 'bump');
}

function canRemovePoint(i) {
  if (document.querySelector('dialog[open]')) return false;
  if (state.mode === 'simple') return state.simple.score[i] > 0;
  return hasScore(state.mode);
}

// No vôlei e no beach tennis desfaz o último ponto do jogo, seja de quem for.
function removePoint(i) {
  if (!canRemovePoint(i)) return;
  if (state.mode === 'beach') {
    const { played, deciderStart } = beachScore();
    if (state.beach.decider && deciderStart === played) {
      // Desempate ainda sem pontos: desfaz a escolha e pergunta de novo.
      state.beach.decider = null;
      save();
      render();
      askDecider();
      return;
    }
    const points = state.beach.points.slice(0, played);
    const team = points.pop();
    state.beach.points = points;
    commitScore(team, 'drop');
  } else if (state.mode === 'volley') {
    commitScore(removeVolleyballPoint(state.volley), 'drop');
  } else {
    state.simple.score[i] -= 1;
    commitScore(i, 'drop');
  }
}

function hasScore(mode) {
  if (mode === 'simple') return state.simple.score.some((n) => n > 0);
  if (mode === 'volley') return state.volley.points.length > 0 || state.volley.sets.length > 0;
  return state.beach.points.length > 0;
}

function resetScore(mode) {
  if (mode === 'simple') state.simple.score = [0, 0];
  else if (mode === 'volley') Object.assign(state.volley, { points: [], sets: [] });
  else Object.assign(state.beach, { points: [], decider: null });
}

function commitScore(i, cls) {
  save();
  render();

  const score = sections[i].querySelector('.score');
  score.classList.remove('bump', 'drop');
  void score.offsetWidth; // reinicia a animação
  score.classList.add(cls);
  askDecider();
}

// --- Desempate ---

// Ignora toques logo após abrir: podem ser o fim do toque que marcou o ponto.
const DECIDER_GUARD_MS = 500;
let deciderOpenedAt = 0;

function askDecider() {
  if (state.mode !== 'beach' || document.querySelector('dialog[open]')) return;
  const { phase, setsWon, games } = beachScore();
  if (phase !== 'choose') return;
  const short = state.beach.format === 'games4';
  const [a, b] = short ? games : setsWon;
  document.getElementById('decider-title').textContent = `Empate em ${a} a ${b}`;
  document.getElementById('decider-normal').textContent = short ? 'Game normal' : 'Set normal';
  document.getElementById('decider-normal-hint').textContent = short ? '15, 30, 40' : 'até 6 games';
  deciderDialog.showModal();
  deciderOpenedAt = performance.now();
}

deciderDialog.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || performance.now() - deciderOpenedAt < DECIDER_GUARD_MS) return;
  deciderDialog.close();
  if (button.value === 'undo') {
    removePoint(0);
    return;
  }
  state.beach.decider = button.value;
  save();
  render();
});

// --- Gestos ---
// toque ou arrastar para cima = +1, arrastar para baixo = -1,
// segurar = vai tirando pontos até soltar ou chegar a 0
// (no vôlei e no beach tennis, tirar = desfazer o último ponto)

sections.forEach((section, i) => {
  let press = null;

  function end() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
    section.classList.remove('pressing');
  }

  function repeatDecrement(delay) {
    press.repeating = true;
    removePoint(i);
    if (!canRemovePoint(i)) {
      navigator.vibrate?.(120);
      clearTimeout(press.timer);
      return;
    }
    navigator.vibrate?.(15);
    const next = Math.max(REPEAT_MIN_MS, delay * REPEAT_ACCEL);
    press.timer = setTimeout(() => repeatDecrement(next), delay);
  }

  section.addEventListener('pointerdown', (e) => {
    if (press) return;
    try {
      section.setPointerCapture(e.pointerId);
    } catch {
      // ponteiro já inativo: segue sem captura
    }
    press = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      repeating: false,
      timer: setTimeout(() => {
        if (canRemovePoint(i)) repeatDecrement(REPEAT_START_MS);
      }, LONG_PRESS_MS),
    };
    section.classList.add('pressing');
    keepAwake();
  });

  section.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id || press.repeating) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE_PX) {
      clearTimeout(press.timer);
    }
  });

  section.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { repeating, x, y } = press;
    end();
    if (repeating) return;

    const dx = e.clientX - x;
    const dy = e.clientY - y;
    if (Math.abs(dy) >= SWIPE_PX && Math.abs(dy) > Math.abs(dx)) {
      if (dy < 0) addPoint(i);
      else removePoint(i);
    } else if (Math.hypot(dx, dy) <= MOVE_TOLERANCE_PX) {
      addPoint(i);
    }
  });

  section.addEventListener('pointercancel', end);
  section.addEventListener('contextmenu', (e) => e.preventDefault());
});

// --- Controles ---

document.getElementById('btn-reset').addEventListener('click', () => {
  if (!confirm(currentResult() ? 'Zerar o placar sem salvar o resultado?' : 'Zerar o placar?')) return;
  resetScore(state.mode);
  save();
  render();
});

document.getElementById('btn-swap').addEventListener('click', () => {
  state.swapped = !state.swapped;
  save();
  render();
});

document.getElementById('btn-settings').addEventListener('click', openSettings);
document.getElementById('btn-results').addEventListener('click', openResults);

// --- Configuração do placar ---

// Liga um grupo de opções a um campo do estado.
function bindOptions(name, get, set) {
  const inputs = [...dialog.querySelectorAll(`input[name="${name}"]`)];
  inputs.forEach((input) => input.addEventListener('change', () => {
    set(input.value);
    save();
    render();
    syncSettings();
  }));
  return () => inputs.forEach((input) => (input.checked = input.value === String(get())));
}

const syncOptions = [
  bindOptions('mode', () => state.mode, (v) => (state.mode = v)),
  bindOptions('target', () => state.volley.target, (v) => (state.volley.target = Number(v))),
  bindOptions('format', () => state.beach.format, (v) => Object.assign(state.beach, { format: v, decider: null })),
  bindOptions('server', () => state.beach.firstServer, (v) => (state.beach.firstServer = Number(v))),
];

function syncSettings() {
  syncOptions.forEach((sync) => sync());
  syncServerNames();
  document.getElementById('volley-config').hidden = state.mode !== 'volley';
  document.getElementById('beach-config').hidden = state.mode !== 'beach';
  document.getElementById('rules-link').hidden = state.mode === 'simple';
  document.getElementById('hint').textContent = HINTS[state.mode];
}

function syncServerNames() {
  dialog.querySelectorAll('input[name="server"]').forEach((input, i) => {
    input.nextElementSibling.textContent = teamAt(i).name;
  });
}

function openSettings() {
  syncSettings();
  renderTeams();
  dialog.showModal();
}

dialog.addEventListener('close', askDecider);

// --- Times ---

const teamList = document.getElementById('team-list');

function createButton(className, text, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  if (label) button.setAttribute('aria-label', label);
  return button;
}

function renderTeams() {
  teamList.replaceChildren(...state.teams.map(renderTeamConfig));
  document.getElementById('teams-hint').hidden = state.teams.length <= 2;
}

function renderTeamConfig(team) {
  const item = document.createElement('div');
  item.className = 'team-config';

  const row = document.createElement('div');
  row.className = 'team-row';

  const color = createButton('swatch', '', 'Mudar a cor');
  color.style.background = team.color;
  color.setAttribute('aria-expanded', 'false');

  const input = document.createElement('input');
  input.type = 'text';
  input.maxLength = 16;
  input.autocomplete = 'off';
  input.placeholder = 'Nome do time';
  input.setAttribute('aria-label', 'Nome do time');
  input.value = team.name;
  input.addEventListener('input', () => {
    team.name = input.value.trim() || defaultName(team.id);
    save();
    render();
    syncServerNames();
  });

  row.append(color, input);
  if (!state.playing.includes(team.id)) {
    const remove = createButton('remove', '×', `Excluir ${team.name}`);
    remove.addEventListener('click', () => {
      if (!confirm(`Excluir ${team.name}? Os resultados salvos continuam no registro.`)) return;
      state.teams = state.teams.filter((t) => t !== team);
      save();
      renderTeams();
    });
    row.append(remove);
  }

  const palette = document.createElement('div');
  palette.className = 'palette';
  palette.setAttribute('role', 'radiogroup');
  palette.setAttribute('aria-label', 'Cor');
  palette.hidden = true;
  PALETTE.forEach((value) => {
    const swatch = createButton('swatch', '', value);
    swatch.setAttribute('role', 'radio');
    swatch.setAttribute('aria-checked', String(value === team.color));
    swatch.style.background = value;
    swatch.addEventListener('click', () => {
      team.color = value;
      save();
      render();
      color.style.background = value;
      palette.querySelectorAll('.swatch').forEach((s) => {
        s.setAttribute('aria-checked', String(s === swatch));
      });
    });
    palette.append(swatch);
  });

  color.addEventListener('click', () => {
    palette.hidden = !palette.hidden;
    color.setAttribute('aria-expanded', String(!palette.hidden));
  });

  item.append(row, palette);
  return item;
}

document.getElementById('btn-add-team').addEventListener('click', () => {
  // Não reaproveita ids de times excluídos: eles podem estar nos resultados salvos.
  const used = [...state.teams, ...state.results.flatMap((r) => r.teams)].map((t) => t.id);
  const id = Math.max(...used) + 1;
  const color = PALETTE.find((c) => !state.teams.some((t) => t.color === c)) ?? PALETTE[id % PALETTE.length];
  state.teams.push({ id, name: defaultName(id), color });
  save();
  renderTeams();
  // Já deixa o nome selecionado para trocar.
  const input = teamList.lastElementChild.querySelector('input');
  input.focus();
  input.select();
});

// --- Resultados ---

const courtSelects = [...document.querySelectorAll('#court select')];

// Resultado do jogo atual, ou null se ainda não há o que salvar.
function currentResult() {
  if (state.mode === 'simple') {
    return hasScore('simple') ? { score: [...state.simple.score] } : null;
  }
  if (state.mode === 'volley') {
    const { sets, setsWon } = volleyballScore(state.volley);
    return sets.length > 0 ? { score: setsWon, sets } : null;
  }
  const beach = beachScore();
  return beach.winner === null ? null : { score: beachFinalScore(beach), sets: beach.sets };
}

function saveResult(result) {
  state.results.push({
    date: new Date().toISOString(),
    mode: state.mode,
    teams: [0, 1].map((i) => ({ id: teamAt(i).id, name: teamAt(i).name })),
    ...result,
  });
}

function describe({ teams, score }) {
  return `${teams[0].name} ${score[0]} × ${score[1]} ${teams[1].name}`;
}

function describeCurrent(result) {
  return describe({ teams: [teamAt(0), teamAt(1)], ...result });
}

// Trocar um time começa outro jogo: salva o resultado, se houver, e zera os placares.
function changeTeam(side, id) {
  const result = currentResult();
  const anyScore = Object.keys(MODE_NAMES).some(hasScore);
  const question = result
    ? `Salvar ${describeCurrent(result)} e começar um jogo novo?`
    : 'O jogo atual não tem resultado para salvar. Zerar o placar e começar um jogo novo?';
  if (anyScore && !confirm(question)) return;
  if (result) saveResult(result);
  Object.keys(MODE_NAMES).forEach(resetScore);
  state.playing[side] = id;
  save();
  render();
}

function renderResults() {
  const results = state.results.filter((r) => r.mode === state.mode);
  document.getElementById('results-mode').textContent = MODE_NAMES[state.mode];

  courtSelects.forEach((select, side) => {
    select.replaceChildren(...state.teams
      .filter((t) => t.id !== state.playing[1 - side])
      .map((t) => new Option(t.name, t.id, false, t.id === state.playing[side])));
  });
  document.getElementById('court-hint').hidden = state.teams.length > 2;

  const result = currentResult();
  document.getElementById('current-result').textContent = result
    ? describeCurrent(result)
    : { simple: 'Nenhum ponto marcado.', volley: 'Nenhum set terminado.', beach: 'O jogo ainda não terminou.' }[state.mode];
  document.getElementById('unfinished-set').hidden = !(result && state.mode === 'volley' && state.volley.points.length > 0);
  document.getElementById('btn-save-result').disabled = !result;

  document.getElementById('no-results').hidden = results.length > 0;
  document.getElementById('saved-results').hidden = results.length === 0;
  renderStandings(state.mode === 'volley' ? volleyGames() : results);
  document.getElementById('history').replaceChildren(...results.toReversed().map(renderResult));
}

function renderStandings(results) {
  // No beach tennis o placar pode ser em sets ou games, então não há total para mostrar.
  const showPoints = state.mode !== 'beach';
  const showDraws = state.mode === 'simple'; // só o modo simples pode terminar empatado
  document.getElementById('standings-points').hidden = !showPoints;
  document.getElementById('standings-draws').hidden = !showDraws;
  document.querySelector('#standings tbody').replaceChildren(...standings(results).map((row) => {
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = teamById(row.id)?.name ?? row.name;
    tr.append(name);
    [row.played, row.wins, ...(showDraws ? [row.draws] : []), row.losses]
      .forEach((n) => (tr.insertCell().textContent = n));
    if (showPoints) tr.insertCell().textContent = `${row.won}–${row.lost}`;
    return tr;
  }));
}

function renderResult(result) {
  const item = document.createElement('li');
  const text = document.createElement('div');
  const detail = document.createElement('small');
  const when = new Date(result.date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  const sets = result.sets?.map(([a, b]) => `${a}–${b}`).join(', ');
  detail.textContent = sets ? `${when} · ${sets}` : when;
  text.append(describe(result), detail);

  const remove = createButton('remove', '×', `Excluir ${describe(result)}`);
  remove.addEventListener('click', () => {
    if (!confirm(`Excluir o resultado ${describe(result)}?`)) return;
    state.results = state.results.filter((r) => r !== result);
    save();
    render();
    renderResults();
  });
  item.append(text, remove);
  return item;
}

courtSelects.forEach((select, side) => select.addEventListener('change', () => {
  changeTeam(side, Number(select.value));
  renderResults();
}));

document.getElementById('btn-save-result').addEventListener('click', () => {
  const result = currentResult();
  if (!result) return;
  saveResult(result);
  resetScore(state.mode);
  save();
  render();
  renderResults();
});

document.getElementById('btn-clear-results').addEventListener('click', () => {
  if (!confirm(`Apagar todos os resultados de ${MODE_NAMES[state.mode]}?`)) return;
  state.results = state.results.filter((r) => r.mode !== state.mode);
  save();
  render();
  renderResults();
});

function openResults() {
  renderResults();
  resultsDialog.showModal();
}

resultsDialog.addEventListener('close', askDecider);

// --- Manter a tela acesa ---

let wakeLock = null;

async function keepAwake() {
  if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => (wakeLock = null));
  } catch {
    wakeLock = null;
  }
}

document.addEventListener('visibilitychange', keepAwake);

// --- Início ---

render();
askDecider();
keepAwake();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
