/* La Muerte — игровые КД курьера и казино.
 * Отсчёт отображается на всех страницах. В разделе «Таблицы» карточки
 * встраиваются в общий виджет кулинарии/мастерской и подстраиваются под его ширину.
 * По завершении создаётся push_reminders запись: действующий send-push Cron
 * доставляет её в центр уведомлений, Web Push, Android и Telegram согласно настройкам.
 */
(() => {
  'use strict';
  if (window.LMActivityCooldowns) return;

  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';
  const STORAGE_PREFIX = 'lm_activity_cooldowns_v1:';
  const defs = [
    {
      id: 'courier', icon: '📦', name: 'Контракт курьера', minutes: 90,
      category: 'courier_ready', eventKey: 'courier_ready',
      title: '📦 LA MUERTE — контракт курьера снова доступен!',
      body: 'Прошло 1 час 30 минут. Теперь снова можно взять контракт курьера.'
    },
    {
      id: 'casino', icon: '🎟️', name: 'Жетон казино', minutes: 240,
      category: 'casino_token_ready', eventKey: 'casino_token_ready',
      title: '🎟️ LA MUERTE — жетон казино снова доступен!',
      body: 'Прошло 4 часа. Теперь можно забрать новый жетон в казино.'
    }
  ];

  let uid = null;
  let state = {};
  let userSettings = { allowResize: true, durations: { courier: 90, casino: 240 } };
  let storageKey = null;
  let supabaseClient = null;
  let clientReady = false;
  let queueMessage = '';
  let authSubscription = null;
  let initialized = false;
  const testMode = new URLSearchParams(location.search).get('lmCooldownTest') === '1';

  const root = document.createElement('aside');
  root.id = 'lm-activity-cooldowns';
  root.hidden = true;
  root.setAttribute('aria-label', 'Игровые таймеры La Muerte');

  const css = document.createElement('style');
  css.id = 'lm-activity-cooldowns-styles';
  css.textContent = `
#lm-activity-cooldowns{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));width:min(280px,calc(100vw - 24px));z-index:990;display:grid;gap:5px;font:600 13px/1.3 Overpass,system-ui,sans-serif;color:var(--text,#eaeaea);box-sizing:border-box}
#lm-activity-cooldowns[hidden],#lm-activity-cooldowns [hidden],#lm-activity-prefs[hidden]{display:none!important}
#lm-activity-cooldowns *{box-sizing:border-box}
#lm-activity-cooldowns.lm-ac-inside-widget{position:relative;inset:auto;width:auto;max-width:none;z-index:auto;margin:0;padding:8px 8px 0;box-shadow:none;border-radius:0}
#lm-activity-cooldowns .lm-ac-row{min-width:0;background:var(--panel,#111);border:1px solid var(--border,#333);border-left:3px solid var(--gold,#d4af37);border-radius:8px;box-shadow:0 3px 12px rgba(0,0,0,.12);padding:6px 8px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px 8px;overflow:hidden}
#lm-activity-cooldowns .lm-ac-name{min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text,#eaeaea)}
#lm-activity-cooldowns .lm-ac-status{font-variant-numeric:tabular-nums;color:var(--gold,#d4af37);font-weight:800;font-size:12px;text-align:right;white-space:nowrap}
#lm-activity-cooldowns .lm-ac-status.ready{color:var(--green,#4caf50);font-size:11px}
#lm-activity-cooldowns button{border:1px solid var(--border,#444);background:var(--bg,transparent);color:var(--text,#eaeaea);border-radius:5px;padding:4px 8px;font:inherit;font-size:11px;cursor:pointer;min-height:29px;transition:border-color .15s,background .15s}
#lm-activity-cooldowns button:hover,#lm-activity-cooldowns button:focus-visible{border-color:var(--accent,#c0392b);outline:none}
#lm-activity-cooldowns .lm-ac-progress{height:3px;background:var(--border,#333);border-radius:4px;overflow:hidden;align-self:center;grid-column:1/2}
#lm-activity-cooldowns .lm-ac-progress i{display:block;height:100%;background:var(--green,#4caf50);width:0;transition:width .25s linear}
#lm-activity-cooldowns .lm-ac-action{grid-column:2/3;grid-row:2/3;justify-self:end;min-width:76px}
#lm-activity-cooldowns .lm-ac-error{padding:7px 9px;background:var(--panel,#111);border:1px solid rgba(192,57,43,.5);border-radius:7px;font-size:11px;line-height:1.4;color:var(--accent,#c0392b)}
#lm-activity-prefs{padding:.25rem 0;color:var(--text,#eaeaea)}
@media(max-width:850px){#lm-activity-cooldowns{right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:min(280px,calc(100vw - 16px))}#lm-activity-cooldowns.lm-ac-inside-widget{width:100%;padding:7px 7px 0}}
`;
  document.head.append(css);

  root.innerHTML = defs.map(d => `
    <div class="lm-ac-row" data-kind="${d.id}">
      <span class="lm-ac-name">${d.icon} ${d.name}</span>
      <span class="lm-ac-status" aria-live="off"></span>
      <div class="lm-ac-progress" aria-hidden="true"><i></i></div>
      <button class="lm-ac-action" type="button" title="Запустить отсчёт после соответствующего действия в игре">Запустить</button>
    </div>`).join('') + '<div class="lm-ac-error" role="status" aria-live="polite" hidden></div>';
  document.body.append(root);

  const rows = Object.fromEntries(defs.map(d => [d.id, root.querySelector(`[data-kind="${d.id}"]`)]));
  const prefs = document.getElementById('lm-activity-prefs');

  function defaultState() {
    return Object.fromEntries(defs.map(d => [d.id, { visible: true, end: 0, dedupeKey: null }]));
  }
  function defaultUserSettings() {
    return { allowResize: true, durations: Object.fromEntries(defs.map(d => [d.id, d.minutes])) };
  }
  function dispatchSettingsChanged() {
    window.dispatchEvent(new CustomEvent('lm-activity-settings-changed', {
      detail: { allowResize: userSettings.allowResize !== false }
    }));
  }
  function syncPrefsUI() {
    if (!prefs) return;
    for (const def of defs) {
      const item = state[def.id] || {};
      const visibility = prefs.querySelector(`[data-lm-cooldown-pref="${def.id}"]`);
      if (visibility) visibility.checked = item.visible !== false;
      const total = Math.max(1, Number(userSettings.durations[def.id]) || def.minutes);
      const hours = prefs.querySelector(`[data-lm-duration-hours="${def.id}"]`);
      const minutes = prefs.querySelector(`[data-lm-duration-minutes="${def.id}"]`);
      if (hours && document.activeElement !== hours && hours.dataset.dirty !== 'true') hours.value = String(Math.floor(total / 60));
      if (minutes && document.activeElement !== minutes && minutes.dataset.dirty !== 'true') minutes.value = String(total % 60);
    }
    const resize = prefs.querySelector('[data-lm-resize-pref]');
    if (resize) resize.checked = userSettings.allowResize !== false;
  }
  function readState() {
    if (!storageKey) return;
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const savedSettings = raw?.__settings || {};
      const defaults = defaultUserSettings();
      userSettings = {
        allowResize: savedSettings.allowResize !== false,
        durations: Object.fromEntries(defs.map(d => {
          const value = Number(savedSettings?.durations?.[d.id]);
          return [d.id, Number.isFinite(value) && value >= 1 && value <= 10080 ? Math.round(value) : defaults.durations[d.id]];
        }))
      };
      state = Object.fromEntries(defs.map(d => {
        const p = raw?.[d.id] || {};
        const end = Number.isFinite(Number(p.end)) && Number(p.end) > 0 ? Number(p.end) : 0;
        return [d.id, {
          visible: p.visible !== false,
          end,
          dedupeKey: typeof p.dedupeKey === 'string' && p.dedupeKey ? p.dedupeKey : null,
          durationMs: Number.isFinite(Number(p.durationMs)) && Number(p.durationMs) > 0 ? Number(p.durationMs) : d.minutes * 60000,
          testMode: p.testMode === true
        }];
      }));
      syncPrefsUI();
      dispatchSettingsChanged();
    } catch (error) {
      state = defaultState();
      userSettings = defaultUserSettings();
      queueMessage = 'Не удалось прочитать локальные настройки таймеров. Проверьте хранилище браузера.';
      console.warn('[LM activity cooldowns] localStorage read failed', error);
      syncPrefsUI();
      dispatchSettingsChanged();
    }
  }
  function persistState() {
    if (!storageKey) return false;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...state, __settings: userSettings }));
      return true;
    } catch (error) {
      queueMessage = 'Браузер не разрешил сохранить таймер. Проверьте настройки хранения сайта.';
      console.error('[LM activity cooldowns] localStorage write failed', error);
      return false;
    }
  }
  function saveDurationSettings() {
    if (!prefs) return;
    const next = {};
    for (const def of defs) {
      const hoursInput = prefs.querySelector(`[data-lm-duration-hours="${def.id}"]`);
      const minutesInput = prefs.querySelector(`[data-lm-duration-minutes="${def.id}"]`);
      const hours = Number(hoursInput?.value);
      const minutes = Number(minutesInput?.value);
      if (!Number.isInteger(hours) || hours < 0 || hours > 168 || !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
        setPrefsStatus('Проверь часы и минуты: часы от 0 до 168, минуты от 0 до 59.', true);
        return;
      }
      const total = hours * 60 + minutes;
      if (total < 1 || total > 10080) {
        setPrefsStatus('Длительность должна быть от 1 минуты до 7 суток.', true);
        return;
      }
      next[def.id] = total;
    }
    userSettings.durations = next;
    const saved = persistState();
    if (saved) prefs.querySelectorAll('[data-lm-duration-hours],[data-lm-duration-minutes]').forEach(input => { delete input.dataset.dirty; });
    syncPrefsUI();
    setPrefsStatus(saved ? 'Длительность сохранена. Новые значения применятся при следующем запуске.' : 'Не удалось сохранить настройки в браузере.', !saved);
  }
  function setPrefsStatus(message, isError = false) {
    const status = prefs?.querySelector('#lmActivityPrefsStatus');
    if (!status) return;
    status.textContent = message;
    status.style.color = isError ? 'var(--accent)' : 'var(--green)';
  }
  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
      .map(v => String(v).padStart(2, '0')).join(':');
  }
  function makeDedupeKey(def, end) {
    return `activity-cooldown-${def.id}-${Math.trunc(end)}`;
  }
  async function getClient() {
    if (supabaseClient) return supabaseClient;
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.102.0/+esm');
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
    });
    return supabaseClient;
  }
  async function scheduleReadyReminder(def, end, dedupeKey, isTest = false) {
    if (!uid) throw new Error('Нет авторизованного пользователя. Войдите в аккаунт La Muerte.');
    const client = await getClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData?.session?.user?.id || sessionData.session.user.id !== uid) {
      throw new Error('Сессия аккаунта изменилась. Обновите страницу и повторите запуск.');
    }
    const { data: existing, error: lookupError } = await client.from('push_reminders')
      .select('id,sent,send_at')
      .eq('user_id', uid)
      .eq('category', def.category)
      .eq('dedupe_key', dedupeKey)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) return true;

    const targetUrl = new URL('./tables.html', window.location.href);
    targetUrl.searchParams.set('lmActivityCooldown', def.id);
    const { error: insertError } = await client.from('push_reminders').insert({
      user_id: uid,
      category: def.category,
      dedupe_key: dedupeKey,
      title: isTest ? `🧪 ТЕСТ — ${def.name}: КД завершён` : def.title,
      body: isTest ? 'Тестовый отсчёт завершён. Проверка доставки уведомлений La Muerte.' : def.body,
      send_at: new Date(end).toISOString(),
      sent: false,
      link: targetUrl.href
    });
    if (insertError && insertError.code !== '23505') throw insertError;
    return true;
  }
  async function cancelReadyReminder(def, dedupeKey) {
    if (!uid || !dedupeKey) return true;
    const client = await getClient();
    const { error } = await client.from('push_reminders').delete()
      .eq('user_id', uid)
      .eq('category', def.category)
      .eq('dedupe_key', dedupeKey)
      .eq('sent', false);
    if (error) throw error;
    return true;
  }
  async function startTimer(def) {
    const configuredMinutes = Math.max(1, Number(userSettings.durations[def.id]) || def.minutes);
    const durationMs = testMode ? (def.id === 'courier' ? 1 : 2) * 60000 : configuredMinutes * 60000;
    const end = Date.now() + durationMs;
    const dedupeKey = makeDedupeKey(def, end);
    state[def.id] = { ...state[def.id], end, dedupeKey, durationMs, testMode };
    persistState();
    render();
    queueMessage = 'Сохраняем уведомление…';
    renderError();
    try {
      await scheduleReadyReminder(def, end, dedupeKey, testMode);
      queueMessage = '';
      console.info('[LM activity cooldowns] scheduled', { id: def.id, end: new Date(end).toISOString(), dedupeKey });
    } catch (error) {
      queueMessage = `Отсчёт запущен, но уведомление не поставлено в очередь: ${error.message || error}`;
      console.error('[LM activity cooldowns] reminder scheduling failed', error);
    }
    renderError();
    render();
  }
  async function resetTimer(def) {
    const oldKey = state[def.id]?.dedupeKey;
    state[def.id] = { ...state[def.id], end: 0, dedupeKey: null };
    persistState();
    render();
    try {
      await cancelReadyReminder(def, oldKey);
      queueMessage = '';
    } catch (error) {
      queueMessage = `Таймер сброшен, но ожидающее уведомление не удалось отменить: ${error.message || error}`;
      console.error('[LM activity cooldowns] reminder cancellation failed', error);
    }
    renderError();
  }
  function renderError() {
    const el = root.querySelector('.lm-ac-error');
    el.hidden = !queueMessage;
    el.textContent = queueMessage;
  }
  function position() {
    const widget = document.getElementById('timerWidget');
    const rect = widget?.getBoundingClientRect();
    const style = widget ? getComputedStyle(widget) : null;
    const visible = !!(
      widget && widget.classList.contains('active') &&
      !widget.classList.contains('timer-hidden-by-tab') &&
      rect?.width && rect?.height && style?.display !== 'none' && style?.visibility !== 'hidden'
    );
    const anyVisible = defs.some(d => state[d.id]?.visible);
    root.hidden = !uid || !anyVisible;
    if (visible) {
      if (root.parentElement !== widget || widget.firstElementChild !== root) widget.insertBefore(root, widget.firstChild);
      root.classList.add('lm-ac-inside-widget');
      root.style.right = ''; root.style.bottom = ''; root.style.width = '';
    } else {
      if (root.parentElement !== document.body) document.body.append(root);
      root.classList.remove('lm-ac-inside-widget');
      root.style.right = ''; root.style.bottom = ''; root.style.width = '';
    }
  }
  function render() {
    if (!uid) { root.hidden = true; if (prefs) prefs.hidden = true; return; }
    const now = Date.now();
    for (const def of defs) {
      const item = state[def.id] || { visible: true, end: 0 };
      const row = rows[def.id];
      const remaining = Math.max(0, item.end - now);
      const running = remaining > 0;
      row.hidden = !item.visible;
      const status = row.querySelector('.lm-ac-status');
      status.textContent = running ? fmt(remaining) : item.end ? def.ready : 'Не запущен';
      status.classList.toggle('ready', !running && !!item.end);
      const durationMs = Number(item.durationMs) > 0 ? Number(item.durationMs) : def.minutes * 60000;
      const progress = item.end ? Math.min(100, Math.max(0, 100 * (1 - remaining / durationMs))) : 0;
      row.querySelector('.lm-ac-progress i').style.width = `${progress}%`;
      const button = row.querySelector('button');
      button.textContent = running ? 'Сбросить' : item.end ? 'Запустить снова' : 'Запустить';
      button.disabled = !clientReady;
    }
    if (prefs) prefs.hidden = !!(new URLSearchParams(location.search).get('view_id') && new URLSearchParams(location.search).get('view_id') !== uid);
    syncPrefsUI();
    renderError();
    position();
  }

  for (const def of defs) {
    rows[def.id].querySelector('button').addEventListener('click', async () => {
      if (!uid || !clientReady) return;
      const running = (state[def.id]?.end || 0) > Date.now();
      if (running) {
        if (window.confirm(`Сбросить таймер «${def.name}»?`)) await resetTimer(def);
      } else {
        await startTimer(def);
      }
    });
    prefs?.querySelector(`[data-lm-cooldown-pref="${def.id}"]`)?.addEventListener('change', event => {
      state[def.id] = { ...state[def.id], visible: event.target.checked };
      persistState();
      render();
    });
  }
  prefs?.querySelectorAll('[data-lm-duration-hours],[data-lm-duration-minutes]').forEach(input => {
    input.addEventListener('input', () => { input.dataset.dirty = 'true'; });
  });
  prefs?.querySelector('#lmSaveActivityPrefs')?.addEventListener('click', saveDurationSettings);
  prefs?.querySelector('[data-lm-resize-pref]')?.addEventListener('change', event => {
    userSettings.allowResize = event.target.checked;
    const saved = persistState();
    dispatchSettingsChanged();
    setPrefsStatus(saved
      ? (event.target.checked ? 'Изменение размера разрешено.' : 'Изменение размера запрещено. Используется стандартный размер.')
      : 'Не удалось сохранить настройку в браузере.', !saved);
  });

  async function applyUser(userId) {
    const next = typeof userId === 'string' && userId ? userId : null;
    if (next === uid && initialized) return;
    uid = next;
    storageKey = uid ? STORAGE_PREFIX + uid : null;
    state = defaultState();
    userSettings = defaultUserSettings();
    queueMessage = '';
    if (storageKey) readState();
    else dispatchSettingsChanged();
    clientReady = false;
    render();
    if (!uid) return;
    try {
      const { data: sessionData, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      if (sessionData?.session?.user?.id !== uid) throw new Error('Не удалось подтвердить сессию пользователя.');
      clientReady = true;
      // Миграция активных локальных КД v3: если очередь ещё не создавалась,
      // ставим напоминание на сохранённое время окончания.
      for (const def of defs) {
        const item = state[def.id];
        if (item.end > Date.now()) {
          if (!item.dedupeKey) {
            item.dedupeKey = makeDedupeKey(def, item.end);
            persistState();
          }
          try { await scheduleReadyReminder(def, item.end, item.dedupeKey, item.testMode === true); }
          catch (error) {
            queueMessage = `Не удалось восстановить уведомление для «${def.name}»: ${error.message || error}`;
            console.error('[LM activity cooldowns] migration scheduling failed', error);
          }
        }
      }
      initialized = true;
      dispatchSettingsChanged();
      render();
    } catch (error) {
      clientReady = false;
      queueMessage = `Не удалось подключить игровые таймеры к уведомлениям Supabase: ${error.message || error}`;
      console.error('[LM activity cooldowns] auth initialization failed', error);
      render();
    }
  }

  async function init() {
    try {
      const client = await getClient();
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      await applyUser(data?.session?.user?.id || null);
      const result = client.auth.onAuthStateChange((_event, session) => {
        // Не выполнять Supabase-запросы непосредственно внутри auth callback.
        queueMicrotask(() => applyUser(session?.user?.id || null));
      });
      authSubscription = result?.data?.subscription || null;
    } catch (error) {
      clientReady = false;
      queueMessage = `Не удалось загрузить игровые таймеры: ${error.message || error}`;
      console.error('[LM activity cooldowns] initialization failed', error);
      renderError();
    }
  }

  window.LMActivityCooldowns = Object.freeze({
    refresh: render,
    getSettings: () => ({ allowResize: userSettings.allowResize !== false, durations: { ...userSettings.durations } })
  });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) { readState(); render(); }
  });
  window.addEventListener('resize', position);
  window.addEventListener('pageshow', () => { if (uid) { readState(); render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && uid) { readState(); render(); } });
  const widget = document.getElementById('timerWidget');
  if (widget) {
    new MutationObserver(position).observe(widget, { attributes: true, attributeFilter: ['class', 'style'] });
    if (window.ResizeObserver) new ResizeObserver(position).observe(widget);
  }
  setInterval(render, 1000);
  init();
})();
