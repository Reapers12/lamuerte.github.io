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
  let userSettings = { allowResize: true, hideActiveTimers: false, durations: { courier: 90, casino: 240 } };
  let storageKey = null;
  let supabaseClient = null;
  let clientReady = false;
  let queueMessage = '';
  let authSubscription = null;
  let initialized = false;
  const testMode = new URLSearchParams(location.search).get('lmCooldownTest') === '1';
  const isProfilePage = /(?:^|\/)profile\.html$/i.test(location.pathname);

  const root = document.createElement('aside');
  root.id = 'lm-activity-cooldowns';
  root.hidden = true;
  root.setAttribute('aria-label', 'Игровые таймеры La Muerte');

  const css = document.createElement('style');
  css.id = 'lm-activity-cooldowns-styles';
  css.textContent = `
#lm-activity-cooldowns{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));width:min(340px,calc(100vw - 24px));z-index:12000;display:grid;gap:8px;font:600 13px/1.3 Overpass,system-ui,sans-serif;color:var(--text,#eaeaea);box-sizing:border-box}
#lm-activity-cooldowns[hidden],#lm-activity-cooldowns [hidden],#lm-activity-prefs[hidden]{display:none!important}
#lm-activity-cooldowns *{box-sizing:border-box}
#lm-activity-cooldowns .lm-ac-row{min-width:0;background:linear-gradient(145deg,#171314,#100d0e);border:1px solid #49373a;border-left:3px solid #d5b45f;border-radius:10px;box-shadow:0 6px 18px rgba(0,0,0,.35);padding:8px 10px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:7px 9px;overflow:hidden}
#lm-activity-cooldowns .lm-ac-name{min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f5eeee;font-weight:850}
#lm-activity-cooldowns .lm-ac-status{font-variant-numeric:tabular-nums;color:#e0bd68;font-weight:850;font-size:12px;text-align:right;white-space:nowrap}
#lm-activity-cooldowns .lm-ac-status.ready{color:#80cf8c;font-size:11px}
#lm-activity-cooldowns button{border:1px solid #6b5934;background:#211a12;color:#f0d99c;border-radius:7px;padding:6px 9px;font:inherit;font-size:11px;cursor:pointer;min-height:31px;transition:border-color .15s,background .15s}
#lm-activity-cooldowns button:hover,#lm-activity-cooldowns button:focus-visible{border-color:#d5b45f;outline:none}
#lm-activity-cooldowns .lm-ac-progress{height:4px;background:#302a2a;border-radius:5px;overflow:hidden;align-self:center;grid-column:1/2}
#lm-activity-cooldowns .lm-ac-progress i{display:block;height:100%;background:linear-gradient(90deg,#4ba65e,#70c879);width:0;transition:width .25s linear}
#lm-activity-cooldowns .lm-ac-action{grid-column:2/3;grid-row:2/3;justify-self:end;min-width:76px}
#lm-activity-cooldowns .lm-ac-end{display:none;grid-column:1/-1;color:#b9a8a4;font-size:10px}
#lm-activity-cooldowns .lm-ac-error{padding:7px 9px;background:#151112;border:1px solid rgba(192,57,43,.5);border-radius:7px;font-size:11px;line-height:1.4;color:#e0786c}
#lm-activity-prefs{padding:.25rem 0;color:var(--text,#eaeaea)}
/* Обычные внутренние страницы: компактный блок раскрывается наведением, как в Tables. */
@media(min-width:901px) and (hover:hover) and (pointer:fine){
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout){padding:9px;border:1px solid #493638;border-radius:13px;background:rgba(15,12,13,.97);box-shadow:0 12px 34px rgba(0,0,0,.48)}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout)::before{content:'⏱  ИГРОВЫЕ ТАЙМЕРЫ';display:flex;align-items:center;min-height:30px;padding:0 5px;color:#d5b45f;font-size:10px;font-weight:900;letter-spacing:1.5px}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout) .lm-ac-row{max-height:0;min-height:0;margin:0;padding:0;border-width:0;opacity:0;visibility:hidden;transform:translateY(7px);pointer-events:none;transition:max-height .42s ease,opacity .25s ease,transform .38s ease,margin .25s ease,padding .25s ease,visibility 0s linear .42s}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):hover .lm-ac-row,
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):focus-within .lm-ac-row{max-height:120px;margin-bottom:7px;padding:8px 10px;border-width:1px;opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:max-height .42s ease,opacity .25s ease .03s,transform .38s ease,margin .25s ease,padding .25s ease,visibility 0s}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout) .lm-ac-row:last-of-type{margin-bottom:0}
}
/* Личный кабинет: две постоянно видимые карточки рядом, без раскрытия и без сброса активного КД. */
#lm-activity-cooldowns.lm-ac-profile-layout{position:fixed;right:max(20px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));left:auto;top:auto;width:min(620px,calc(100vw - 40px));max-width:620px;z-index:12000;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;gap:10px;padding:10px;border:1px solid #493638;border-radius:14px;background:rgba(15,12,13,.98);box-shadow:0 12px 34px rgba(0,0,0,.5)}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto auto auto;align-content:start;gap:9px;min-height:148px;padding:12px;border:1px solid #49373a;border-left:3px solid #d5b45f;border-radius:11px;background:linear-gradient(145deg,#211719,#100d0e)}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-name{font-size:13px;white-space:normal;line-height:1.35}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status{font-size:23px;line-height:1.15;text-align:left;letter-spacing:.3px}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status.ready{font-size:12px;text-align:left}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-end{display:block;min-height:13px;font-size:10px;color:#b9a8a4}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-progress{grid-column:1/-1;height:6px}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-action{grid-column:1/-1;grid-row:auto;justify-self:stretch;width:100%;min-height:34px}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row:has(.lm-ac-action[hidden]){border-left-color:#d5b45f}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row[data-kind="courier"]{border-left-color:#d5b45f}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row[data-kind="casino"]{border-left-color:#b18bd8}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row[data-kind="courier"] .lm-ac-progress i{background:linear-gradient(90deg,#4ba65e,#70c879)}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row[data-kind="casino"] .lm-ac-progress i{background:linear-gradient(90deg,#8c65c7,#b18bd8)}
#lm-activity-cooldowns.lm-ac-inside-widget{position:relative;inset:auto;width:auto;max-width:none;z-index:auto;margin:0;padding:8px 8px 0;box-shadow:none;border-radius:0}
@media(max-width:900px){
  #lm-activity-cooldowns{right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:min(340px,calc(100vw - 16px))}
  #lm-activity-cooldowns.lm-ac-profile-layout{width:min(620px,calc(100vw - 16px));right:8px;bottom:8px;gap:7px;padding:7px}
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row{min-height:130px;padding:9px;gap:7px}
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status{font-size:19px}
}
@media(max-width:520px){
  #lm-activity-cooldowns.lm-ac-profile-layout{grid-template-columns:1fr;width:min(340px,calc(100vw - 16px))}
}
`;
  document.head.append(css);
  document.head.append(css);

  root.innerHTML = defs.map(d => `
    <div class="lm-ac-row" data-kind="${d.id}">
      <span class="lm-ac-name">${d.icon} ${d.name}</span>
      <span class="lm-ac-status" aria-live="off"></span>
      <span class="lm-ac-end" aria-live="off"></span>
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
    return { allowResize: true, hideActiveTimers: false, durations: Object.fromEntries(defs.map(d => [d.id, d.minutes])) };
  }
  function dispatchSettingsChanged() {
    window.dispatchEvent(new CustomEvent('lm-activity-settings-changed', {
      detail: { allowResize: userSettings.allowResize !== false, hideActiveTimers: userSettings.hideActiveTimers === true }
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
    const hideActive = prefs.querySelector('[data-lm-hide-active-timers]');
    if (hideActive) hideActive.checked = userSettings.hideActiveTimers === true;
  }
  function readState() {
    if (!storageKey) return;
    try {
      const raw = JSON.parse(localStorage.getItem(storageKey) || '{}');
      const savedSettings = raw?.__settings || {};
      const defaults = defaultUserSettings();
      userSettings = {
        allowResize: savedSettings.allowResize !== false,
        hideActiveTimers: savedSettings.hideActiveTimers === true,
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
  function endLabel(timestamp) {
    if (!Number.isFinite(Number(timestamp)) || Number(timestamp) <= 0) return '';
    return 'Окончание: ' + new Date(Number(timestamp)).toLocaleString('ru-RU', {
      day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
    });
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
    const anyVisible = defs.some(d => state[d.id]?.visible && !rows[d.id]?.hidden);
    if (isProfilePage) {
      if (root.parentElement !== document.body) document.body.append(root);
      root.classList.remove('lm-ac-inside-widget');
      root.classList.add('lm-ac-profile-layout');
      root.style.right = ''; root.style.bottom = ''; root.style.width = '';
      return;
    }
    root.classList.remove('lm-ac-profile-layout');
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
      const hideUntilSoon = userSettings.hideActiveTimers === true && running && remaining > 15 * 60 * 1000;
      row.hidden = !item.visible || hideUntilSoon;
      const status = row.querySelector('.lm-ac-status');
      status.textContent = running ? fmt(remaining) : item.end ? 'ГОТОВО К ЗАПУСКУ' : 'ГОТОВ К ЗАПУСКУ';
      status.classList.toggle('ready', !running);
      const end = row.querySelector('.lm-ac-end');
      if (end) end.textContent = running ? endLabel(item.end) : item.end ? 'Отсчёт завершён' : 'Можно запустить отсчёт';
      const durationMs = Number(item.durationMs) > 0 ? Number(item.durationMs) : def.minutes * 60000;
      const progress = item.end ? Math.min(100, Math.max(0, 100 * (1 - remaining / durationMs))) : 0;
      row.querySelector('.lm-ac-progress i').style.width = `${progress}%`;
      const button = row.querySelector('button');
      button.textContent = running ? (isProfilePage ? 'АКТИВЕН' : 'Сбросить') : item.end ? 'Запустить снова' : 'Запустить';
      button.hidden = isProfilePage && running;
      button.disabled = !clientReady;
    }
    if (prefs) prefs.hidden = !!(new URLSearchParams(location.search).get('view_id') && new URLSearchParams(location.search).get('view_id') !== uid);
    const anyRendered = defs.some(def => !rows[def.id].hidden);
    root.hidden = !uid || !anyRendered;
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
  prefs?.querySelector('[data-lm-hide-active-timers]')?.addEventListener('change', event => {
    userSettings.hideActiveTimers = event.target.checked;
    const saved = persistState();
    render();
    setPrefsStatus(saved
      ? (event.target.checked
          ? 'Активные таймеры скрываются и появятся за 15 минут до окончания.'
          : 'Активные таймеры всегда отображаются.')
      : 'Не удалось сохранить настройку в браузере.', !saved);
  });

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
    getSettings: () => ({ allowResize: userSettings.allowResize !== false, hideActiveTimers: userSettings.hideActiveTimers === true, durations: { ...userSettings.durations } })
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
