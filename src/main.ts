import './style.css';
import { AIController } from './game/ai';
import { EMPTY_INPUT, FIXED_DT, JERSEY_PRESETS, MAX_FRAME_DT } from './game/constants';
import { InputManager } from './game/input';
import { createInitialState, startNewMatch, stepSimulation } from './game/physics';
import { GameRenderer } from './game/renderer';
import type { AIDifficulty, GameMode, GraphicsStyle, MatchConfig } from './game/types';

// DOM references
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const hud = document.getElementById('hud') as HTMLElement;
const hudP1Dot = document.getElementById('hud-p1-dot') as HTMLElement;
const hudP2Dot = document.getElementById('hud-p2-dot') as HTMLElement;
const hudP1Name = document.getElementById('hud-p1-name') as HTMLElement;
const hudP2Name = document.getElementById('hud-p2-name') as HTMLElement;
const hudP1Score = document.getElementById('hud-p1-score') as HTMLElement;
const hudP2Score = document.getElementById('hud-p2-score') as HTMLElement;
const hudTimer = document.getElementById('hud-timer') as HTMLElement;
const hudBadge = document.getElementById('hud-badge') as HTMLElement;

const banner = document.getElementById('banner') as HTMLElement;
const bannerTitle = document.getElementById('banner-title') as HTMLElement;
const bannerSub = document.getElementById('banner-sub') as HTMLElement;

const menuOverlay = document.getElementById('menu-overlay') as HTMLElement;
const pauseOverlay = document.getElementById('pause-overlay') as HTMLElement;
const endOverlay = document.getElementById('end-overlay') as HTMLElement;

const modeSelect = document.getElementById('mode-select') as HTMLElement;
const difficultySection = document.getElementById('difficulty-section') as HTMLElement;
const difficultySelect = document.getElementById('difficulty-select') as HTMLElement;
const graphicsSelect = document.getElementById('graphics-select') as HTMLElement;
const pauseGraphicsSelect = document.getElementById('pause-graphics-select') as HTMLElement;
const p2Label = document.getElementById('p2-label') as HTMLElement;
const legendP2 = document.getElementById('legend-p2') as HTMLElement;
const p1Swatches = document.getElementById('p1-swatches') as HTMLElement;
const p2Swatches = document.getElementById('p2-swatches') as HTMLElement;

const btnPlay = document.getElementById('btn-play') as HTMLButtonElement;
const btnPause = document.getElementById('btn-pause') as HTMLButtonElement;
const btnResume = document.getElementById('btn-resume') as HTMLButtonElement;
const btnRestart = document.getElementById('btn-restart') as HTMLButtonElement;
const btnMenuFromPause = document.getElementById('btn-menu-from-pause') as HTMLButtonElement;
const btnRematch = document.getElementById('btn-rematch') as HTMLButtonElement;
const btnMenuFromEnd = document.getElementById('btn-menu-from-end') as HTMLButtonElement;

const endTitle = document.getElementById('end-title') as HTMLElement;
const endP1Score = document.getElementById('end-p1-score') as HTMLElement;
const endP2Score = document.getElementById('end-p2-score') as HTMLElement;

// App state
const config: MatchConfig = {
  mode: '1p',
  difficulty: 'medium',
  graphics: 'cartoon',
  p1JerseyIndex: 0, // Red
  p2JerseyIndex: 1, // Blue
};

const state = createInitialState();
const input = new InputManager();
const ai = new AIController();
const renderer = new GameRenderer(canvas);

input.attach();

let paused = false;
let accumulator = 0;
let lastFrameTime = performance.now();
let bannerHideTimer = 0;

// Build jersey swatches
function renderSwatches(container: HTMLElement, selectedIndex: number, onPick: (idx: number) => void): void {
  container.innerHTML = '';
  JERSEY_PRESETS.forEach((preset, idx) => {
    const btn = document.createElement('button');
    btn.className = 'swatch' + (idx === selectedIndex ? ' active' : '');
    btn.style.background = `linear-gradient(135deg, ${preset.primary} 62%, ${preset.secondary} 100%)`;
    btn.title = preset.name;
    btn.addEventListener('click', () => {
      onPick(idx);
    });
    container.appendChild(btn);
  });
}

function refreshMenuUI(): void {
  difficultySection.classList.toggle('hidden', config.mode !== '1p');
  p2Label.textContent = config.mode === '1p' ? 'AI JERSEY' : 'P2 JERSEY';
  legendP2.style.opacity = config.mode === '1p' ? '0.45' : '1';

  modeSelect.querySelectorAll<HTMLButtonElement>('.pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === config.mode);
  });
  difficultySelect.querySelectorAll<HTMLButtonElement>('.pill-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === config.difficulty);
  });
  for (const grp of [graphicsSelect, pauseGraphicsSelect]) {
    grp.querySelectorAll<HTMLButtonElement>('.pill-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.gfx === config.graphics);
    });
  }

  renderSwatches(p1Swatches, config.p1JerseyIndex, (idx) => {
    config.p1JerseyIndex = idx;
    refreshMenuUI();
  });
  renderSwatches(p2Swatches, config.p2JerseyIndex, (idx) => {
    config.p2JerseyIndex = idx;
    refreshMenuUI();
  });
}

function updateHud(): void {
  const j1 = JERSEY_PRESETS[config.p1JerseyIndex];
  const j2 = JERSEY_PRESETS[config.p2JerseyIndex];
  hudP1Dot.style.background = j1.primary;
  hudP2Dot.style.background = j2.primary;
  hudP1Name.textContent = j1.name;
  hudP2Name.textContent = config.mode === '1p' ? `AI` : j2.name;
  hudP1Score.textContent = String(state.scores[0]);
  hudP2Score.textContent = String(state.scores[1]);

  if (state.goldenGoal) {
    hudTimer.textContent = 'GG';
    hudBadge.classList.remove('hidden');
  } else {
    hudTimer.textContent = String(Math.ceil(state.timeRemaining));
    hudBadge.classList.add('hidden');
  }
}

function showBanner(title: string, sub: string, duration: number): void {
  bannerTitle.textContent = title;
  bannerSub.textContent = sub;
  bannerSub.classList.toggle('hidden', !sub);
  banner.classList.remove('hidden');
  bannerHideTimer = duration;
}

function hideBanner(): void {
  banner.classList.add('hidden');
  bannerHideTimer = 0;
}

function startMatch(): void {
  paused = false;
  accumulator = 0;
  ai.reset();
  renderer.resetEffects();
  startNewMatch(state);
  hideBanner();
  menuOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  btnPause.classList.remove('hidden');
  updateHud();
}

function goToMenu(): void {
  paused = false;
  state.phase = 'menu';
  hideBanner();
  hud.classList.add('hidden');
  btnPause.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  endOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  renderer.resetEffects();
}

function setPaused(nextPaused: boolean): void {
  if (state.phase === 'menu' || state.phase === 'ended') return;
  paused = nextPaused;
  pauseOverlay.classList.toggle('hidden', !paused);
}

function showEndScreen(): void {
  const j1 = JERSEY_PRESETS[config.p1JerseyIndex];
  const j2 = JERSEY_PRESETS[config.p2JerseyIndex];
  const winnerName =
    state.winner === 0 ? j1.name : config.mode === '1p' ? 'AI' : j2.name;
  endTitle.textContent = `${winnerName} WINS!`;
  endP1Score.textContent = String(state.scores[0]);
  endP2Score.textContent = String(state.scores[1]);
  endOverlay.classList.remove('hidden');
  hideBanner();
}

// Wire UI listeners
modeSelect.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.pill-btn');
  if (!target?.dataset.mode) return;
  config.mode = target.dataset.mode as GameMode;
  refreshMenuUI();
});

difficultySelect.addEventListener('click', (e) => {
  const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.pill-btn');
  if (!target?.dataset.diff) return;
  config.difficulty = target.dataset.diff as AIDifficulty;
  refreshMenuUI();
});

for (const grp of [graphicsSelect, pauseGraphicsSelect]) {
  grp.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.pill-btn');
    if (!target?.dataset.gfx) return;
    config.graphics = target.dataset.gfx as GraphicsStyle;
    refreshMenuUI();
  });
}

btnPlay.addEventListener('click', startMatch);
btnRematch.addEventListener('click', startMatch);
btnRestart.addEventListener('click', startMatch);
btnPause.addEventListener('click', () => setPaused(!paused));
btnResume.addEventListener('click', () => setPaused(false));
btnMenuFromPause.addEventListener('click', goToMenu);
btnMenuFromEnd.addEventListener('click', goToMenu);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state.phase !== 'menu' && state.phase !== 'ended') {
      setPaused(!paused);
    }
  }
});

// Initialize menu
refreshMenuUI();

// Main fixed-timestep loop
function frame(now: number): void {
  const rawDt = (now - lastFrameTime) / 1000;
  lastFrameTime = now;
  const frameDt = Math.min(rawDt, MAX_FRAME_DT);

  if (!paused) {
    if (bannerHideTimer > 0) {
      bannerHideTimer -= frameDt;
      if (bannerHideTimer <= 0) {
        hideBanner();
      }
    }

    accumulator += frameDt;
    while (accumulator >= FIXED_DT) {
      const p1Input =
        state.phase === 'menu'
          ? EMPTY_INPUT
          : input.sampleP1(config.mode === '1p');
      const p2Input =
        state.phase === 'menu'
          ? EMPTY_INPUT
          : config.mode === '1p'
          ? ai.compute(state, config.difficulty, FIXED_DT)
          : input.sampleP2();

      stepSimulation(state, [p1Input, p2Input], FIXED_DT);
      renderer.consumeEvents(state.events, config);

      for (const ev of state.events) {
        if (ev.type === 'goal') {
          const j1 = JERSEY_PRESETS[config.p1JerseyIndex];
          const j2 = JERSEY_PRESETS[config.p2JerseyIndex];
          const scorerName =
            ev.scorer === 0 ? j1.name : config.mode === '1p' ? 'AI' : j2.name;
          showBanner('GOAL!', `${scorerName} SCORES`, 1.7);
          updateHud();
        } else if (ev.type === 'golden_goal') {
          showBanner('GOLDEN GOAL', 'NEXT GOAL WINS', 1.6);
          updateHud();
        } else if (ev.type === 'match_end') {
          showEndScreen();
        }
      }

      accumulator -= FIXED_DT;
    }

    renderer.updateEffects(state, frameDt);
    if (state.phase !== 'menu') {
      updateHud();
    }
  }

  renderer.render(state, config);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
