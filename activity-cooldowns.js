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
    },
    {
      id: 'tuning', icon: '🔧', name: 'Контракт: Тюнинг', minutes: 120,
      category: 'tuning_contract_ready', eventKey: 'tuning_contract_ready',
      title: '🔧 LA MUERTE — Контракт: Тюнинг снова доступен!',
      body: 'Два часа прошли. Контракт «Тюнинг» снова можно активировать.'
    }
  ];

  let uid = null;
  let state = {};
  let userSettings = { allowResize: true, hideActiveTimers: false, durations: { courier: 90, casino: 240, tuning: 120 } };
  let storageKey = null;
  let supabaseClient = null;
  let clientReady = false;
  let queueMessage = '';
  let authSubscription = null;
  let initialized = false;
  const testMode = new URLSearchParams(location.search).get('lmCooldownTest') === '1';
  const isProfilePage = /(?:^|\/)profile\.html$/i.test(location.pathname);
  const isTablesPage = /(?:^|\/)tables\.html$/i.test(location.pathname);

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
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout){padding:9px;border:1px solid #493638;border-radius:13px;background:rgba(15,12,13,.97);box-shadow:0 12px 34px rgba(0,0,0,.48)}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout)::before{content:'⏱  ИГРОВЫЕ ТАЙМЕРЫ';display:flex;align-items:center;min-height:30px;padding:0 5px;color:#d5b45f;font-size:10px;font-weight:900;letter-spacing:1.5px}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout) .lm-ac-row{max-height:0;min-height:0;margin:0;padding:0;border-width:0;opacity:0;visibility:hidden;transform:translateY(7px);pointer-events:none;transition:max-height .42s ease,opacity .25s ease,transform .38s ease,margin .25s ease,padding .25s ease,visibility 0s linear .42s}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout):hover .lm-ac-row,
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout):focus-within .lm-ac-row{max-height:120px;margin-bottom:7px;padding:8px 10px;border-width:1px;opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:max-height .42s ease,opacity .25s ease .03s,transform .38s ease,margin .25s ease,padding .25s ease,visibility 0s}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout) .lm-ac-row:last-of-type{margin-bottom:0}
}
/* Личный кабинет: компактная встроенная панель на 3 и более таймера. */
#lm-activity-cooldowns.lm-ac-profile-layout {
  grid-area:timers !important; grid-column:2 !important; grid-row:2 !important; align-self:start !important; justify-self:stretch !important;
  position:relative !important; inset:auto !important; left:auto !important; right:auto !important; top:auto !important; bottom:auto !important;
  width:100% !important; min-width:0 !important; max-width:none !important; margin:0 !important; padding:8px !important;
  display:grid !important; grid-template-columns:repeat(3,minmax(0,1fr)) !important; align-items:stretch !important; gap:8px !important;
  border:1px solid #493638 !important; border-radius:12px !important; background:rgba(15,12,13,.96) !important;
  box-shadow:0 7px 22px rgba(0,0,0,.24) !important; overflow:visible !important;
}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row {
  min-width:0; min-height:104px; padding:10px !important; display:grid;
  grid-template-columns:minmax(0,1fr); grid-template-rows:auto auto auto 5px auto; align-content:start; gap:6px !important;
  border:1px solid #49373a !important; border-left:3px solid #d5b45f !important; border-radius:9px !important;
  background:linear-gradient(145deg,#211719,#100d0e) !important; box-shadow:none !important;
}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-name { font-size:12px; line-height:1.3; white-space:normal; overflow-wrap:normal; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status { font-size:16px; line-height:1.15; text-align:left; white-space:nowrap; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status.ready { font-size:11px; text-align:left; white-space:normal; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-end { display:block !important; min-height:12px; font-size:10px; color:#b9a8a4; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-progress { grid-column:1/-1; grid-row:4; height:5px; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-action { grid-column:1/-1; grid-row:5; justify-self:stretch; width:100%; min-width:0; min-height:29px; padding:5px 7px; font-size:10px; }
#lm-activity-cooldowns .lm-ac-row[data-kind="courier"] { border-left-color:#d5b45f !important; }
#lm-activity-cooldowns .lm-ac-row[data-kind="casino"] { border-left-color:#b18bd8 !important; }
#lm-activity-cooldowns .lm-ac-row[data-kind="tuning"] { border-left-color:#76a9d8 !important; }
#lm-activity-cooldowns .lm-ac-row[data-kind="casino"] .lm-ac-progress i { background:linear-gradient(90deg,#8c65c7,#b18bd8) !important; }
#lm-activity-cooldowns .lm-ac-row[data-kind="tuning"] .lm-ac-progress i { background:linear-gradient(90deg,#4f83c2,#86b8f1) !important; }

/* Tables: три карточки раскрываются одновременно при наведении на общую область. */
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout {
  position:relative !important; inset:auto !important; width:100% !important; max-width:none !important;
  margin:0 !important; padding:0 !important; display:grid !important;
  grid-template-columns:repeat(3,minmax(0,1fr)) !important; gap:8px !important;
  border:0 !important; border-radius:0 !important; background:transparent !important; box-shadow:none !important;
  overflow:visible !important;
}
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row {
  min-width:0; max-height:0 !important; min-height:0 !important; margin:0 !important; padding:0 !important;
  border-width:0 !important; opacity:0; visibility:hidden; overflow:hidden !important; pointer-events:none;
  transform:translateY(-7px);
  transition:max-height .42s cubic-bezier(.22,.8,.25,1),opacity .25s ease,transform .38s ease,padding .25s ease,visibility 0s linear .42s;
}
#lmDesktopGameTimers:hover > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row,
#lmDesktopGameTimers:focus-within > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row {
  max-height:155px !important; min-height:92px !important; margin:0 !important; padding:8px !important;
  border-width:1px 1px 1px 3px !important; opacity:1; visibility:visible; overflow:hidden !important;
  pointer-events:auto; transform:translateY(0);
  transition:max-height .44s cubic-bezier(.22,.8,.25,1),opacity .25s ease .03s,transform .38s ease,padding .25s ease,visibility 0s;
}
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-name { white-space:normal; font-size:11px; }
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-status { font-size:13px; }
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-end { display:none; }
#lmDesktopGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-action { min-height:29px; font-size:10px; }
#lmTimerDock > #lm-activity-cooldowns.lm-ac-tables-layout {
  position:relative !important; inset:auto !important; width:100% !important; max-width:none !important;
  margin:0 !important; padding:0 !important; display:grid !important; grid-template-columns:1fr !important; gap:6px !important;
  border:0 !important; border-radius:0 !important; background:transparent !important; box-shadow:none !important;
}
#lmTimerDock > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row { min-height:0; }
@media(max-width:900px) {
  #lm-activity-cooldowns.lm-ac-profile-layout { grid-template-columns:1fr !important; }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row { min-height:0; }
}
#lm-activity-cooldowns.lm-ac-inside-widget{position:relative;inset:auto;width:auto;max-width:none;z-index:auto;margin:0;padding:8px 8px 0;box-shadow:none;border-radius:0}
@media(max-width:900px){
  #lm-activity-cooldowns:not(.lm-ac-profile-layout):not(.lm-ac-tables-layout){right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));width:min(340px,calc(100vw - 16px))}
}

/* FINAL PROFILE TIMER LAYOUT OVERRIDE — keep cards readable at every viewport. */
@media (min-width:1100px) {
  #lm-activity-cooldowns.lm-ac-profile-layout {
    grid-area:timers !important;
    grid-column:2 !important;
    grid-row:2 !important;
    width:100% !important;
    min-width:0 !important;
    grid-template-columns:repeat(3,minmax(0,1fr)) !important;
  }
}
@media (max-width:1099px) {
  #lm-activity-cooldowns.lm-ac-profile-layout {
    grid-area:auto !important;
    grid-column:auto !important;
    grid-row:auto !important;
    width:100% !important;
    min-width:0 !important;
    grid-template-columns:1fr !important;
    gap:8px !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row {
    min-height:0 !important;
    grid-template-columns:minmax(0,1fr) auto !important;
    grid-template-rows:auto auto auto !important;
    align-items:center !important;
    padding:11px 13px !important;
    gap:5px 10px !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-name {
    grid-column:1;
    grid-row:1;
    font-size:13px !important;
    white-space:normal !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status {
    grid-column:2;
    grid-row:1;
    font-size:15px !important;
    text-align:right !important;
    white-space:nowrap !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-end {
    grid-column:1/-1;
    grid-row:2;
    font-size:10px !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-progress {
    grid-column:1/-1;
    grid-row:3;
    height:5px !important;
  }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-action {
    grid-column:1/-1;
    grid-row:4;
    width:100%;
  }
}
@media (min-width:1100px) and (max-width:1350px) {
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-name { font-size:11px !important; }
  #lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status { font-size:13px !important; }
}

`;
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
  async function scheduleTuningReminders(def, end, dedupeKey, durationMs, isTest = false) {
    if (!uid) throw new Error('Нет авторизованного пользователя. Войдите в аккаунт La Muerte.');
    const client = await getClient();
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData?.session?.user?.id || sessionData.session.user.id !== uid) {
      throw new Error('Сессия аккаунта изменилась. Обновите страницу и повторите запуск.');
    }

    const now = Date.now();
    const soonLeadMs = isTest
      ? Math.min(60 * 1000, Math.max(1000, Math.floor(durationMs / 2)))
      : 15 * 60 * 1000;
    const soonAt = Math.max(now, end - soonLeadMs);
    const targetUrl = new URL('./tables.html', window.location.href);
    targetUrl.searchParams.set('lmActivityCooldown', 'tuning');

    const reminders = [
      {
        suffix: 'started',
        category: 'tuning_contract_started',
        title: isTest ? '🧪 ТЕСТ — Контракт: Тюнинг запущен' : '🔧 LA MUERTE — Контракт: Тюнинг запущен',
        body: isTest
          ? 'Тестовый таймер запущен. Проверка уведомления о начале.'
          : 'Запущен КД на 2 часа. Мы напомним за 15 минут до окончания.',
        sendAt: now
      },
      {
        suffix: 'soon',
        category: 'tuning_contract_soon',
        title: isTest ? '🧪 ТЕСТ — Скоро завершится КД Тюнинга' : '⏳ LA MUERTE — До окончания КД Тюнинга 15 минут',
        body: isTest
          ? 'Тестовое предупреждение: таймер скоро завершится.'
          : 'До завершения перезарядки контракта «Тюнинг» осталось 15 минут.',
        sendAt: soonAt
      },
      {
        suffix: 'ready',
        category: 'tuning_contract_ready',
        title: isTest ? '🧪 ТЕСТ — Контракт: Тюнинг снова доступен' : '🔧 LA MUERTE — Контракт: Тюнинг снова доступен!',
        body: isTest
          ? 'Тестовый отсчёт завершён. Контракт снова доступен.'
          : 'Два часа прошли. Контракт «Тюнинг» снова можно активировать.',
        sendAt: end
      }
    ];

    for (const reminder of reminders) {
      const reminderKey = `${dedupeKey}-${reminder.suffix}`;
      const { data: existing, error: lookupError } = await client.from('push_reminders')
        .select('id,sent,send_at')
        .eq('user_id', uid)
        .eq('category', reminder.category)
        .eq('dedupe_key', reminderKey)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (existing) continue;

      const { error: insertError } = await client.from('push_reminders').insert({
        user_id: uid,
        category: reminder.category,
        dedupe_key: reminderKey,
        title: reminder.title,
        body: reminder.body,
        send_at: new Date(reminder.sendAt).toISOString(),
        sent: false,
        link: targetUrl.href
      });
      if (insertError && insertError.code !== '23505') throw insertError;
    }
    return true;
  }
  async function cancelTimerReminders(def, dedupeKey) {
    if (!uid || !dedupeKey) return true;
    const client = await getClient();
    let query = client.from('push_reminders').delete().eq('user_id', uid).eq('sent', false);
    if (def.id === 'tuning') {
      query = query.in('category', ['tuning_contract_started', 'tuning_contract_soon', 'tuning_contract_ready'])
        .in('dedupe_key', [`${dedupeKey}-started`, `${dedupeKey}-soon`, `${dedupeKey}-ready`]);
    } else {
      query = query.eq('category', def.category).eq('dedupe_key', dedupeKey);
    }
    const { error } = await query;
    if (error) throw error;
    return true;
  }
  async function startTimer(def) {
    const configuredMinutes = Math.max(1, Number(userSettings.durations[def.id]) || def.minutes);
    const durationMs = testMode
      ? (def.id === 'courier' ? 1 : def.id === 'casino' ? 2 : 3) * 60000
      : configuredMinutes * 60000;
    const startAt = Date.now();
    const end = startAt + durationMs;
    const dedupeKey = makeDedupeKey(def, end);
    state[def.id] = { ...state[def.id], startAt, end, dedupeKey, durationMs, testMode };
    persistState();
    render();
    queueMessage = 'Сохраняем уведомление…';
    renderError();
    try {
      if (def.id === 'tuning') await scheduleTuningReminders(def, end, dedupeKey, durationMs, testMode);
      else await scheduleReadyReminder(def, end, dedupeKey, testMode);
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
      await cancelTimerReminders(def, oldKey);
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
      // Keep the timer strip inside the currently visible tab panel.
      // The profile's legacy grid overrides place all direct children in the
      // same grid row, so an external grid item is pushed below the content.
      const activeTab = document.querySelector('.profile-grid > .stats-card > .tab-content.active');
      const fallbackTab = document.querySelector('.profile-grid > .stats-card > .tab-content');
      const target = activeTab || fallbackTab;
      if (target && (root.parentElement !== target || target.firstElementChild !== root)) {
        target.insertBefore(root, target.firstChild);
      }
      root.classList.remove('lm-ac-inside-widget', 'lm-ac-tables-layout');
      root.classList.add('lm-ac-profile-layout');
      root.style.position = 'relative';
      root.style.inset = 'auto';
      root.style.left = 'auto';
      root.style.top = 'auto';
      root.style.right = 'auto';
      root.style.bottom = 'auto';
      root.style.width = '100%';
      root.style.maxWidth = 'none';
      return;
    }
    if (isTablesPage) {
      const desktop = window.matchMedia('(min-width: 901px)').matches;
      const panel = document.getElementById('lmDesktopGameTimers');
      const dock = document.getElementById('lmTimerDock');
      const target = desktop ? panel : dock;
      if (target) {
        if (root.parentElement !== target) {
          const secondary = document.getElementById('lmSecondaryTimer');
          if (!desktop && secondary && secondary.parentElement === target) target.insertBefore(root, secondary);
          else target.append(root);
        }
        root.classList.remove('lm-ac-inside-widget', 'lm-ac-profile-layout');
        root.classList.add('lm-ac-tables-layout');
        root.style.right = ''; root.style.bottom = ''; root.style.width = '';
        if (panel) panel.hidden = !desktop || !uid;
        return;
      }
    }
    root.classList.remove('lm-ac-profile-layout', 'lm-ac-tables-layout');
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

  function migrateLegacyTableTimers() {
    if (!storageKey) return false;
    let legacy = {};
    try { legacy = JSON.parse(localStorage.getItem('lm_game_timers_v1') || '{}') || {}; } catch (_) {}
    let changed = false;
    for (const id of ['courier', 'casino']) {
      const old = legacy?.[id];
      const current = state[id] || {};
      const end = Number(old?.endAt);
      if (old?.status !== 'running' || !Number.isFinite(end) || end <= Date.now() || Number(current.end) > Date.now()) continue;
      const startAt = Number(old.startAt) > 0 ? Number(old.startAt) : Math.max(0, end - (id === 'courier' ? 90 : 240) * 60000);
      state[id] = {
        ...current,
        visible: current.visible !== false,
        startAt,
        end,
        durationMs: Math.max(60000, end - startAt),
        dedupeKey: null,
        testMode: false
      };
      changed = true;
    }
    if (changed) persistState();
    return changed;
  }

  async function applyUser(userId) {
    const next = typeof userId === 'string' && userId ? userId : null;
    if (next === uid && initialized) return;
    uid = next;
    storageKey = uid ? STORAGE_PREFIX + uid : null;
    state = defaultState();
    userSettings = defaultUserSettings();
    queueMessage = '';
    if (storageKey) { readState(); migrateLegacyTableTimers(); }
    else dispatchSettingsChanged();
    clientReady = false;
    render();
    if (!uid) {
      if (isTablesPage) {
        const panel = document.getElementById('lmDesktopGameTimers');
        if (panel) panel.hidden = true;
      }
      return;
    }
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
          try {
            if (def.id === 'tuning') await scheduleTuningReminders(def, item.end, item.dedupeKey, Number(item.durationMs) || def.minutes * 60000, item.testMode === true);
            else await scheduleReadyReminder(def, item.end, item.dedupeKey, item.testMode === true);
          }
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
