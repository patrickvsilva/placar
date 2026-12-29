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
    { name: 'Time A', color: '#1e88e5', score: 0 },
    { name: 'Time B', color: '#e53935', score: 0 },
  ],
  swapped: false,
  mode: 'simple', // 'simple' ou 'beach'
  // points: sequência de times que pontuaram
  // decider: desempate escolhido ('super' ou 'set'), null enquanto não houver escolha
  beach: { format: 'best3', firstServer: 0, decider: null, points: [] },
};

const BEACH_STATUS = {
  deciding: 'Ponto decisivo',
  tiebreak: 'Tie-break',
  super: 'Super tie-break',
  choose: 'Escolha o desempate',
};

const HINTS = {
  simple: 'Toque ou arraste para cima para somar · arraste para baixo para tirar 1 · segure para ir tirando',
  beach: 'Toque ou arraste para cima para marcar o ponto · arraste para baixo para desfazer o último · segure para ir desfazendo',
};

const board = document.getElementById('board');
const sections = [...document.querySelectorAll('.team')];
const dialog = document.getElementById('settings');
const deciderDialog = document.getElementById('decider');

let state = load();

// --- Estado ---

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.teams) && saved.teams.length === 2) {
      return {
        swapped: !!saved.swapped,
        mode: saved.mode === 'beach' ? 'beach' : 'simple',
        beach: {
          format: Object.hasOwn(SETS_TO_WIN, saved.beach?.format) ? saved.beach.format : 'best3',
          firstServer: saved.beach?.firstServer === 1 ? 1 : 0,
          decider: ['super', 'set'].includes(saved.beach?.decider) ? saved.beach.decider : null,
          points: Array.isArray(saved.beach?.points)
            ? saved.beach.points.filter((p) => p === 0 || p === 1)
            : [],
        },
        teams: saved.teams.map((t, i) => ({ ...DEFAULT_STATE.teams[i], ...t })),
      };
    }
  } catch {
    // sem armazenamento disponível: segue com o padrão
  }
  return structuredClone(DEFAULT_STATE);
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignora (modo privado, cota cheia etc.)
  }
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
  const beach = state.mode === 'beach' ? beachScore() : null;
  board.classList.toggle('beach', !!beach);
  board.classList.toggle('swapped', state.swapped);
  sections.forEach((section, i) => {
    const team = state.teams[i];
    const score = section.querySelector('.score');
    section.style.setProperty('--bg', team.color);
    section.style.setProperty('--fg', textColorFor(team.color));
    section.querySelector('.name-text').textContent = team.name;
    score.textContent = beach ? beachMainScore(beach, i) : team.score;
    score.classList.toggle('long', !beach && team.score >= 100);
    section.classList.toggle('serving', beach?.server === i);
    renderBeachDetails(section, beach, i);
  });
}

// --- Beach tennis ---

function beachScore() {
  const { points, format, firstServer, decider } = state.beach;
  return beachTennisScore(points, format, firstServer, decider);
}

// Número grande: pontos do game; no fim do jogo, o resultado (sets, ou games se for set único).
function beachMainScore(beach, i) {
  if (beach.phase !== 'over') return beach.points[i];
  return state.beach.format === 'set1' ? beach.sets[0][i] : beach.setsWon[i];
}

function renderBeachDetails(section, beach, i) {
  const status = section.querySelector('.status');
  const sets = section.querySelector('.sets');
  if (!beach) {
    status.textContent = '';
    sets.replaceChildren();
    return;
  }

  status.textContent = beach.phase === 'over'
    ? (beach.winner === i ? 'Venceu!' : '')
    : BEACH_STATUS[beach.phase] ?? '';

  const cells = beach.sets.map((set) => ({ value: set[i], won: set[i] > set[1 - i] }));
  // No super tie-break não há games: os pontos já são o número grande.
  if (!['over', 'super', 'choose'].includes(beach.phase)) {
    cells.push({ value: beach.games[i], current: true });
  }
  sets.replaceChildren(...cells.map(({ value, won, current }, n) => {
    const cell = document.createElement('span');
    cell.className = 'set';
    cell.classList.toggle('won', !!won);
    cell.classList.toggle('current', !!current);
    cell.setAttribute('role', 'img');
    cell.setAttribute('aria-label', `Set ${n + 1}: ${value}`);
    cell.textContent = value;
    return cell;
  }));
}

// --- Pontuação ---

function addPoint(i) {
  if (state.mode === 'beach') {
    const { phase } = beachScore();
    if (phase === 'choose') askDecider();
    if (phase === 'over' || phase === 'choose') return;
    state.beach.points.push(i);
  } else {
    state.teams[i].score += 1;
  }
  commitScore(i, 'bump');
}

function canRemovePoint(i) {
  if (state.mode === 'beach') return state.beach.points.length > 0 && !deciderDialog.open;
  return state.teams[i].score > 0;
}

// No beach tennis desfaz o último ponto do jogo, seja de quem for.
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
  } else {
    state.teams[i].score -= 1;
    commitScore(i, 'drop');
  }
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
  if (state.mode !== 'beach' || dialog.open || deciderDialog.open) return;
  const { phase, setsWon } = beachScore();
  if (phase !== 'choose') return;
  document.getElementById('decider-title').textContent = `Empate em ${setsWon[0]} a ${setsWon[1]}`;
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
// (no beach tennis, tirar = desfazer o último ponto)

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
  if (!confirm('Zerar o placar?')) return;
  if (state.mode === 'beach') Object.assign(state.beach, { points: [], decider: null });
  else state.teams.forEach((t) => (t.score = 0));
  save();
  render();
});

document.getElementById('btn-swap').addEventListener('click', () => {
  state.swapped = !state.swapped;
  save();
  render();
});

document.getElementById('btn-settings').addEventListener('click', openSettings);

// --- Configuração ---

const modeInputs = [...dialog.querySelectorAll('input[name="mode"]')];
const formatInputs = [...dialog.querySelectorAll('input[name="format"]')];
const serverInputs = [...dialog.querySelectorAll('input[name="server"]')];

modeInputs.forEach((input) => input.addEventListener('change', () => {
  state.mode = input.value;
  save();
  render();
  syncMode();
}));

formatInputs.forEach((input) => input.addEventListener('change', () => {
  state.beach.format = input.value;
  state.beach.decider = null;
  save();
  render();
}));

serverInputs.forEach((input) => input.addEventListener('change', () => {
  state.beach.firstServer = Number(input.value);
  save();
  render();
}));

function syncServerNames() {
  serverInputs.forEach((input, i) => {
    input.nextElementSibling.textContent = state.teams[i].name;
  });
}

function syncMode() {
  modeInputs.forEach((input) => (input.checked = input.value === state.mode));
  formatInputs.forEach((input) => (input.checked = input.value === state.beach.format));
  serverInputs.forEach((input) => (input.checked = Number(input.value) === state.beach.firstServer));
  syncServerNames();
  document.getElementById('beach-config').hidden = state.mode !== 'beach';
  document.getElementById('hint').textContent = HINTS[state.mode];
}

const configs = [...dialog.querySelectorAll('.team-config')];

configs.forEach((fieldset, i) => {
  const input = fieldset.querySelector('input');
  const palette = fieldset.querySelector('.palette');

  PALETTE.forEach((color) => {
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'swatch';
    swatch.role = 'radio';
    swatch.dataset.color = color;
    swatch.style.background = color;
    swatch.setAttribute('aria-label', color);
    swatch.addEventListener('click', () => {
      state.teams[i].color = color;
      save();
      render();
      syncSwatches(palette, color);
    });
    palette.appendChild(swatch);
  });

  input.addEventListener('input', () => {
    state.teams[i].name = input.value.trim() || DEFAULT_STATE.teams[i].name;
    save();
    render();
    syncServerNames();
  });
});

function syncSwatches(palette, selected) {
  palette.querySelectorAll('.swatch').forEach((s) => {
    s.setAttribute('aria-checked', String(s.dataset.color === selected));
  });
}

dialog.addEventListener('close', askDecider);

function openSettings() {
  syncMode();
  configs.forEach((fieldset, i) => {
    fieldset.querySelector('input').value = state.teams[i].name;
    syncSwatches(fieldset.querySelector('.palette'), state.teams[i].color);
  });
  dialog.showModal();
}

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
