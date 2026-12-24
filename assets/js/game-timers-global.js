/* LA MUERTE — общие игровые таймеры. Внешний вид и поведение повторяют Tables. */
(() => {
  'use strict';

  if (
    location.pathname.endsWith('/index.html') ||
    location.pathname === '/' ||
    document.getElementById('lmDesktopGameTimers') ||
    document.getElementById('lm-activity-cooldowns')
  ) return;

  const STATE_KEY = 'lm_game_timers_v1';
  const CONFIG = {
    courier: { duration: 90 * 60 * 1000, title: 'Контракт курьера', icon: '📦' },
    casino: { duration: 4 * 60 * 60 * 1000, title: 'Жетон казино', icon: '🎟' }
  };
  const WARNING_MS = 15 * 60 * 1000;
  let state = { courier: null, casino: null };
  let tickHandle = null;

  function readState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STATE_KEY) || '{}');
      if (parsed && typeof parsed === 'object') state = { ...state, ...parsed };
    } catch (_) {}
  }

  function persistState() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch (_) {}
  }

  function clock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function endLabel(timestamp) {
    if (!Number.isFinite(Number(timestamp))) return '—';
    return new Date(Number(timestamp)).toLocaleString('ru-RU', {
      day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    });
  }

  function createCard(id, config) {
    const prefix = id === 'courier' ? 'lmCourier' : 'lmCasino';
    return `
      <section class="lm-game-timer collapsed lm-game-idle" id="${prefix}Timer" data-game-timer="${id}">
        <div class="lm-game-head">
          <span class="lm-game-name">${config.icon} ${config.title}</span>
          <span class="lm-game-head-right">
            <span id="${prefix}Mini">Готов к запуску</span>
            <span class="lm-game-chevron" id="${prefix}Chevron" aria-hidden="true">⌄</span>
          </span>
        </div>
        <div class="lm-game-mini-progress"><span id="${prefix}MiniProgress"></span></div>
        <div class="lm-game-body">
          <div class="lm-game-detail"><span>Окончание</span><strong id="${prefix}End">—</strong></div>
          <div class="lm-game-progress"><span id="${prefix}Progress"></span></div>
          <button type="button" class="lm-game-action" id="${prefix}Action">Запустить</button>
        </div>
      </section>`;
  }

  function createWidget() {
    const panel = document.createElement('aside');
    panel.id = 'lmDesktopGameTimers';
    panel.setAttribute('aria-label', 'Игровые таймеры La Muerte');
    panel.innerHTML = `
      <div class="lm-global-timers-cards" id="lmGlobalTimersCards">
        ${createCard('courier', CONFIG.courier)}
        ${createCard('casino', CONFIG.casino)}
      </div>
      <div class="lm-global-timers-trigger">
        <span class="lm-global-timers-trigger-icon">⏱</span>
        <span>ИГРОВЫЕ ТАЙМЕРЫ</span>
        <span class="lm-global-timers-trigger-arrow" aria-hidden="true">⌃</span>
      </div>
    `;
    document.body.appendChild(panel);

    Object.keys(CONFIG).forEach(id => {
      const prefix = id === 'courier' ? 'lmCourier' : 'lmCasino';
      const action = document.getElementById(`${prefix}Action`);
      action.addEventListener('click', () => {
        const current = state[id];
        const running = current?.status === 'running' && Number(current.endAt) > Date.now();
        if (running) {
          state[id] = null;
        } else {
          const now = Date.now();
          state[id] = { status: 'running', startAt: now, endAt: now + CONFIG[id].duration };
        }
        persistState();
        render();
      });
    });
  }

  function renderOne(id) {
    const config = CONFIG[id];
    const prefix = id === 'courier' ? 'lmCourier' : 'lmCasino';
    const card = document.getElementById(`${prefix}Timer`);
    if (!card) return;

    let current = state[id];
    const now = Date.now();

    if (current?.status === 'running' && Number(current.endAt) <= now) {
      current = state[id] = { status: 'done', endAt: null, completedAt: now };
      persistState();
    }

    const running = current?.status === 'running' && Number(current.endAt) > now;
    const done = current?.status === 'done';
    const remaining = running ? Math.max(0, Number(current.endAt) - now) : 0;
    const percent = running
      ? Math.max(0, Math.min(100, (1 - remaining / config.duration) * 100))
      : done ? 100 : 0;

    card.classList.toggle('done', Boolean(done));
    card.classList.toggle('lm-game-idle', !running && !done);
    card.classList.toggle('lm-game-warning', running && remaining <= WARNING_MS);
    card.classList.toggle('lm-game-quiet', running && remaining > WARNING_MS);

    const mini = document.getElementById(`${prefix}Mini`);
    const end = document.getElementById(`${prefix}End`);
    const progress = document.getElementById(`${prefix}Progress`);
    const miniProgress = document.getElementById(`${prefix}MiniProgress`);
    const action = document.getElementById(`${prefix}Action`);

    if (mini) mini.textContent = running ? clock(remaining) : done ? 'Готово' : 'Готов к запуску';
    if (end) end.textContent = running ? endLabel(current.endAt) : '—';
    if (progress) progress.style.width = `${percent}%`;
    if (miniProgress) miniProgress.style.width = `${percent}%`;
    if (action) action.textContent = running ? 'Сбросить таймер' : done ? 'Запустить снова' : 'Запустить';
  }

  function render() {
    renderOne('courier');
    renderOne('casino');
  }

  function init() {
    if (!document.body || document.getElementById('lmDesktopGameTimers')) return;
    readState();
    createWidget();
    render();
    if (tickHandle) clearInterval(tickHandle);
    tickHandle = setInterval(render, 1000);
  }

  window.addEventListener('storage', event => {
    if (event.key === STATE_KEY) {
      readState();
      render();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
