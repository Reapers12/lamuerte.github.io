/* Veritas — игровые КД курьера и казино.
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
      id: 'courier', icon: '📦', name: 'Контракт: Курьер', minutes: 90,
      category: 'courier_ready', eventKey: 'courier_ready',
      title: '📦 VERITAS — контракт курьера снова доступен!',
      body: 'Прошло 1 час 30 минут. Теперь снова можно взять контракт курьера.'
    },
    {
      id: 'casino', icon: '🎟️', name: 'Жетон казино', minutes: 240,
      category: 'casino_token_ready', eventKey: 'casino_token_ready',
      title: '🎟️ VERITAS — жетон казино снова доступен!',
      body: 'Прошло 4 часа. Теперь можно забрать новый жетон в казино.'
    },
    {
      id: 'tuning', icon: '🔧', name: 'Контракт: Тюнинг', minutes: 120,
      category: 'tuning_contract_ready', eventKey: 'tuning_contract_ready',
      title: '🔧 VERITAS — Контракт: Тюнинг снова доступен!',
      body: 'Прошло 2 часа. Контракт «Тюнинг» снова можно активировать.'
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
  root.setAttribute('aria-label', 'Игровые таймеры Veritas');

  const css = document.createElement('style');
  css.id = 'lm-activity-cooldowns-styles';
  css.textContent = `
#lm-activity-cooldowns{position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(12px,env(safe-area-inset-bottom));width:min(340px,calc(100vw - 24px));z-index:12000;display:grid;gap:8px;font:600 13px/1.3 Overpass,system-ui,sans-serif;color:var(--text,#eaeaea);box-sizing:border-box}
#lm-activity-cooldowns[hidden],#lm-activity-cooldowns [hidden],#lm-activity-prefs[hidden]{display:none!important}
#lm-activity-cooldowns *{box-sizing:border-box}
#lm-activity-cooldowns .lm-ac-row{position:relative;min-width:0;background:linear-gradient(145deg,#181c25,#14171e);border:1px solid #434f60;border-left:3px solid #699eec;border-radius:10px;box-shadow:0 6px 18px rgba(9,11,14,.35);padding:8px 10px;display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:7px 9px;overflow:hidden}
#lm-activity-cooldowns .lm-ac-title-line{min-width:0;display:flex;align-items:center;gap:5px;grid-column:1/2;padding-right:32px}
#lm-activity-cooldowns .lm-ac-name{min-width:0;flex:1;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f5eeee;font-weight:850}
#lm-activity-cooldowns .lm-ac-config{position:absolute;top:7px;right:7px;z-index:3;flex:0 0 25px;width:25px;min-width:25px;min-height:25px;height:25px;padding:0;display:inline-flex;align-items:center;justify-content:center;border:1px solid #40516c;background:#1c232f;color:#86b0f0;font-size:13px;line-height:1;border-radius:6px;box-shadow:0 2px 6px #0006}
#lm-activity-cooldowns .lm-ac-config:hover{background:#232f46;border-color:#699eec;color:#a0c6ff}
#lm-activity-cooldowns .lm-ac-status{font-variant-numeric:tabular-nums;color:#73a8f7;font-weight:850;font-size:12px;text-align:right;white-space:nowrap}
#lm-activity-cooldowns .lm-ac-status.ready{color:#80cf8c;font-size:11px}
#lm-activity-cooldowns button{border:1px solid #3f5a82;background:#1a212f;color:#a6c9ff;border-radius:7px;padding:6px 9px;font:inherit;font-size:11px;cursor:pointer;min-height:31px;transition:border-color .15s,background .15s}
#lm-activity-cooldowns button:hover,#lm-activity-cooldowns button:focus-visible{border-color:#699eec;outline:none}
#lm-activity-cooldowns .lm-ac-progress{height:4px;background:#28303e;border-radius:5px;overflow:hidden;align-self:center;grid-column:1/2}
#lm-activity-cooldowns .lm-ac-progress i{display:block;height:100%;background:linear-gradient(90deg,#4ba65e,#70c879);width:0;transition:width .25s linear}
#lm-activity-cooldowns .lm-ac-action{grid-column:2/3;grid-row:2/3;justify-self:end;min-width:76px}
#lm-activity-cooldowns .lm-ac-end{display:none;grid-column:1/-1;color:#b9a8a4;font-size:10px}
#lm-activity-cooldowns .lm-ac-error{padding:7px 9px;background:#171b23;border:1px solid rgba(48,115,215,.5);border-radius:7px;font-size:11px;line-height:1.4;color:#77aaf7}
#lm-activity-prefs{padding:.25rem 0;color:var(--text,#eaeaea)}

#lm-ac-duration-dialog{position:fixed;inset:50% auto auto 50%;transform:translate(-50%,-50%);margin:0;box-sizing:border-box;width:min(390px,calc(100vw - 28px));max-width:none;height:auto;min-height:0;max-height:calc(100vh - 32px);overflow:auto;overscroll-behavior:contain;padding:0;border:1px solid #4c607f;border-radius:14px;background:linear-gradient(145deg,#1f242f,#14171e);color:#f3eaea;box-shadow:0 24px 70px #000b}
#lm-ac-duration-dialog::backdrop{background:rgba(9,11,14,.72);backdrop-filter:blur(4px)}
#lm-ac-duration-dialog[open]{display:block!important}
#lm-ac-duration-dialog .lm-ac-duration-form{display:block!important;box-sizing:border-box;width:100%;height:auto;min-height:0;max-height:none;padding:18px;margin:0}
#lm-ac-duration-dialog .lm-ac-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:18px}
#lm-ac-duration-dialog .lm-ac-dialog-head small{color:#699eec;font-size:9px;font-weight:900;letter-spacing:1.5px}
#lm-ac-duration-dialog .lm-ac-dialog-head h3{margin:5px 0 0;font-size:18px;color:#f8e9df}
#lm-ac-duration-dialog .lm-ac-dialog-close{width:30px;min-width:30px;height:30px;min-height:30px;padding:0;border:1px solid #434f60;background:#181c25;color:#d6c6c2;font-size:20px;line-height:1}
#lm-ac-duration-dialog .lm-ac-dialog-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#lm-ac-duration-dialog .lm-ac-dialog-fields label{display:grid;gap:6px;color:#b9a8a4;font-size:12px;font-weight:750}
#lm-ac-duration-dialog .lm-ac-dialog-fields input{width:100%;min-width:0;min-height:43px;padding:9px 11px;border:1px solid #4e5c70;border-radius:8px;background:#101319;color:#fff;font:inherit;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
#lm-ac-duration-dialog .lm-ac-dialog-fields input:focus{outline:2px solid #d5b45f55;border-color:#699eec}
#lm-ac-duration-dialog .lm-ac-dialog-note{margin:13px 0;color:#a99b9b;font-size:11px;line-height:1.45}
#lm-ac-duration-dialog .lm-ac-dialog-error{margin:8px 0;color:#77aaf7;font-size:11px}
#lm-ac-duration-dialog .lm-ac-dialog-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
#lm-ac-duration-dialog .lm-ac-dialog-actions button{min-height:37px;padding:8px 15px;border-radius:8px;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
#lm-ac-duration-dialog .lm-ac-dialog-cancel{border:1px solid #495568;background:#181c25;color:#d8caca}
#lm-ac-duration-dialog .lm-ac-dialog-save{border:1px solid #466aa1;background:#1c283e;color:#98c1ff}
#lm-ac-duration-dialog .lm-ac-dialog-save:hover{background:#273e60;border-color:#699eec}
@media(max-width:480px){#lm-ac-duration-dialog .lm-ac-duration-form{padding:15px}#lm-ac-duration-dialog .lm-ac-dialog-fields{gap:9px}}
/* Обычные внутренние страницы: компактный блок раскрывается наведением, как в Tables. */
@media(min-width:901px) and (hover:hover) and (pointer:fine){
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout){padding:9px;border:1px solid #434f60;border-radius:13px;background:rgba(19,22,29,.97);box-shadow:0 12px 34px rgba(9,11,14,.48)}
  #lm-activity-cooldowns:not(.lm-ac-inside-widget):not(.lm-ac-profile-layout):not(.lm-ac-tables-layout)::before{content:'⏱  ИГРОВЫЕ ТАЙМЕРЫ';display:flex;align-items:center;min-height:30px;padding:0 5px;color:#699eec;font-size:10px;font-weight:900;letter-spacing:1.5px}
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
  border:1px solid #434f60 !important; border-radius:12px !important; background:rgba(19,22,29,.96) !important;
  box-shadow:0 7px 22px rgba(9,11,14,.24) !important; overflow:visible !important;
}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-row {
  min-width:0; min-height:104px; padding:10px !important; display:grid;
  grid-template-columns:minmax(0,1fr); grid-template-rows:auto auto auto 5px auto; align-content:start; gap:6px !important;
  border:1px solid #434f60 !important; border-left:3px solid #699eec !important; border-radius:9px !important;
  background:linear-gradient(145deg,#1f242f,#14171e) !important; box-shadow:none !important;
}
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-title-line { grid-column:1; min-width:0; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-name { font-size:12px; line-height:1.3; white-space:normal; overflow-wrap:normal; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status { font-size:16px; line-height:1.15; text-align:left; white-space:nowrap; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-status.ready { font-size:11px; text-align:left; white-space:normal; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-end { display:block !important; min-height:12px; font-size:10px; color:#b9a8a4; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-progress { grid-column:1/-1; grid-row:4; height:5px; }
#lm-activity-cooldowns.lm-ac-profile-layout .lm-ac-action { grid-column:1/-1; grid-row:5; justify-self:stretch; width:100%; min-width:0; min-height:29px; padding:5px 7px; font-size:10px; }
#lm-activity-cooldowns .lm-ac-row[data-kind="courier"] { border-left-color:#699eec !important; }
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

/* Кулинария: компактная полоса игровых таймеров перед поиском. */
#lmCookingGameTimers { width:100%; max-width:1300px; margin:0 auto 12px; padding:0 2rem; box-sizing:border-box; }
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout {
  position:relative !important; inset:auto !important; width:100% !important; max-width:none !important;
  margin:0 !important; padding:8px !important; display:grid !important;
  grid-template-columns:repeat(3,minmax(0,1fr)) !important; gap:8px !important;
  border:1px solid #434f60 !important; border-radius:12px !important;
  background:linear-gradient(145deg,#171b23,#12151b) !important;
  box-shadow:0 6px 20px rgba(9,11,14,.22) !important;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row {
  min-width:0; min-height:92px !important; max-height:155px !important; margin:0 !important;
  padding:8px !important; border-width:1px 1px 1px 3px !important;
  opacity:1 !important; visibility:visible !important; overflow:hidden !important;
  pointer-events:auto !important; transform:none !important;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-title-line {
  grid-column:1/-1 !important; min-width:0; padding-right:36px !important;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-name {
  white-space:normal; font-size:11px; min-width:0;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-status {
  grid-column:1/-1 !important; justify-self:start; text-align:left !important;
  padding-right:36px; font-size:13px;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-progress {
  grid-column:1/-1 !important; width:100%; align-self:stretch;
}
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-end { display:none; }
#lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-action {
  grid-column:1/-1 !important; grid-row:auto !important; justify-self:stretch;
  width:100%; min-height:29px; font-size:10px;
}
@media(max-width:900px) {
  #lmCookingGameTimers { padding:0 1rem; }
  #lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout { grid-template-columns:1fr !important; }
  #lmCookingGameTimers > #lm-activity-cooldowns.lm-ac-tables-layout .lm-ac-row { min-height:0 !important; }
}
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
      <div class="lm-ac-title-line">
        <span class="lm-ac-name">${d.icon} ${d.name}</span>
        <button class="lm-ac-config" type="button" data-config-timer="${d.id}" aria-label="Изменить оставшееся время: ${d.name}" title="Настроить время таймера">⚙</button>
      </div>
      <span class="lm-ac-status" aria-live="off"></span>
      <span class="lm-ac-end" aria-live="off"></span>
      <div class="lm-ac-progress" aria-hidden="true"><i></i></div>
      <button class="lm-ac-action" type="button" title="Запустить отсчёт после соответствующего действия в игре">Запустить</button>
    </div>`).join('') + '<div class="lm-ac-error" role="status" aria-live="polite" hidden></div>';
  document.body.append(root);

  const durationDialog = document.createElement('dialog');
  durationDialog.id = 'lm-ac-duration-dialog';
  durationDialog.setAttribute('aria-labelledby', 'lmAcDurationTitle');
  durationDialog.innerHTML = `
    <form method="dialog" class="lm-ac-duration-form">
      <div class="lm-ac-dialog-head">
        <div><small>НАСТРОЙКА ИГРОВОГО ТАЙМЕРА</small><h3 id="lmAcDurationTitle">Длительность КД</h3></div>
        <button type="button" class="lm-ac-dialog-close" aria-label="Закрыть" autofocus>×</button>
      </div>
      <div class="lm-ac-dialog-fields">
        <label>Часы<input id="lmAcDurationHours" type="number" min="0" max="168" step="1" inputmode="numeric" value="1"></label>
        <label>Минуты<input id="lmAcDurationMinutes" type="number" min="0" max="59" step="1" inputmode="numeric" value="30"></label>
      </div>
      <p class="lm-ac-dialog-note" id="lmAcDurationNote">Для активного таймера изменится оставшееся время и уведомление о завершении.</p>
      <p class="lm-ac-dialog-error" id="lmAcDurationError" role="alert" hidden></p>
      <div class="lm-ac-dialog-actions">
        <button type="button" class="lm-ac-dialog-cancel">Отмена</button>
        <button type="submit" class="lm-ac-dialog-save">Сохранить</button>
      </div>
    </form>`;
  document.body.append(durationDialog);

  const rows = Object.fromEntries(defs.map(d => [d.id, root.querySelector(`[data-kind="${d.id}"]`)]));
  const prefs = document.getElementById('lm-activity-prefs');
  let editingDurationId = null;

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
          startAt: Number.isFinite(Number(p.startAt)) && Number(p.startAt) > 0 ? Number(p.startAt) : 0,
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
  function formatDurationLabel(totalMinutes) {
    const total = Math.max(1, Math.round(Number(totalMinutes) || 1));
    const hours = Math.floor(total / 60);
    const minutes = total % 60;
    const pluralHours = hours % 10 === 1 && hours % 100 !== 11 ? 'час'
      : hours % 10 >= 2 && hours % 10 <= 4 && !(hours % 100 >= 12 && hours % 100 <= 14) ? 'часа' : 'часов';
    if (hours && minutes) return `${hours} ч ${minutes} мин`;
    if (hours) return `${hours} ${pluralHours}`;
    return `${minutes} мин`;
  }
  // Android WebView can report a collapsed dynamic viewport when a native
  // dialog gains focus. Use actual viewport pixels and keep the form scrollable.
  function durationViewportGeometry(innerWidth, innerHeight, clientWidth, clientHeight, visual) {
    const positive = (...values) => values.find(value => Number.isFinite(value) && value >= 1);
    const layoutWidth = positive(innerWidth, clientWidth, 360);
    const layoutHeight = positive(innerHeight, clientHeight, 480);
    const width = Math.min(layoutWidth, positive(visual?.width, layoutWidth));
    const height = Math.min(layoutHeight, positive(visual?.height, layoutHeight));
    const left = Number.isFinite(visual?.offsetLeft) ? visual.offsetLeft : 0;
    const top = Number.isFinite(visual?.offsetTop) ? visual.offsetTop : 0;
    return {
      width: Math.max(1, Math.floor(Math.min(390, width - 28))),
      maxHeight: Math.max(1, Math.floor(height - 24)),
      left: left + width / 2,
      top: top + height / 2
    };
  }
  function fitDurationDialog() {
    const geometry = durationViewportGeometry(window.innerWidth, window.innerHeight,
      document.documentElement.clientWidth, document.documentElement.clientHeight, window.visualViewport);
    const style = durationDialog.style;
    style.setProperty('position', 'fixed', 'important');
    style.setProperty('inset', 'auto', 'important');
    style.setProperty('top', geometry.top + 'px', 'important');
    style.setProperty('left', geometry.left + 'px', 'important');
    style.setProperty('transform', 'translate(-50%,-50%)', 'important');
    style.setProperty('margin', '0', 'important');
    style.setProperty('box-sizing', 'border-box', 'important');
    style.setProperty('width', geometry.width + 'px', 'important');
    style.setProperty('height', 'auto', 'important');
    style.setProperty('min-height', '0', 'important');
    style.setProperty('max-height', geometry.maxHeight + 'px', 'important');
    style.setProperty('overflow-y', 'auto', 'important');
  }
  function onDurationViewportChange() {
    if (durationDialog.open) fitDurationDialog();
  }
  function openDurationDialog(def) {
    if (!def || typeof durationDialog.showModal !== 'function') return;
    editingDurationId = def.id;
    const item = state[def.id] || {};
    const active = Number(item.end) > Date.now();
    const total = active
      ? Math.max(1, Math.ceil((Number(item.end) - Date.now()) / 60000))
      : Math.max(1, Number(userSettings.durations[def.id]) || def.minutes);
    durationDialog.dataset.mode = active ? 'remaining' : 'next';
    durationDialog.querySelector('#lmAcDurationTitle').textContent = active ? 'Оставшееся время' : 'Длительность следующего запуска';
    durationDialog.querySelector('#lmAcDurationNote').textContent = active
      ? 'Изменится текущий отсчёт и время уведомления. Уже прошедшее время сохранится.'
      : 'Это время будет использоваться при следующем запуске таймера.';
    durationDialog.querySelector('#lmAcDurationHours').value = String(Math.floor(total / 60));
    durationDialog.querySelector('#lmAcDurationMinutes').value = String(total % 60);
    durationDialog.querySelector('#lmAcDurationError').hidden = true;
    durationDialog.querySelector('.lm-ac-dialog-save').textContent = active ? 'Изменить время' : 'Сохранить';
    fitDurationDialog();
    if (!durationDialog.open) durationDialog.showModal();
    // Do not open the soft keyboard before the dialog has been laid out.
    if (!window.matchMedia('(pointer:coarse)').matches && window.innerWidth > 900) {
      durationDialog.querySelector('#lmAcDurationHours').focus({preventScroll:true});
    }
    fitDurationDialog();
    requestAnimationFrame(onDurationViewportChange);
    window.addEventListener('resize', onDurationViewportChange);
    window.visualViewport?.addEventListener('resize', onDurationViewportChange);
    window.visualViewport?.addEventListener('scroll', onDurationViewportChange);
  }
  async function saveDurationFromDialog(event) {
    event.preventDefault();
    if (!editingDurationId) return;
    const hoursInput = durationDialog.querySelector('#lmAcDurationHours');
    const minutesInput = durationDialog.querySelector('#lmAcDurationMinutes');
    const error = durationDialog.querySelector('#lmAcDurationError');
    const saveButton = durationDialog.querySelector('.lm-ac-dialog-save');
    const hours = Number(hoursInput.value);
    const minutes = Number(minutesInput.value);
    if (!Number.isInteger(hours) || hours < 0 || hours > 168 ||
        !Number.isInteger(minutes) || minutes < 0 || minutes > 59) {
      error.textContent = 'Укажи часы от 0 до 168 и минуты от 0 до 59.';
      error.hidden = false;
      return;
    }
    const total = hours * 60 + minutes;
    if (total < 1 || total > 10080) {
      error.textContent = 'Время должно быть от 1 минуты до 7 суток.';
      error.hidden = false;
      return;
    }
    const def = defs.find(item => item.id === editingDurationId);
    const item = state[editingDurationId] || {};
    const active = durationDialog.dataset.mode === 'remaining' && Number(item.end) > Date.now();
    saveButton.disabled = true;
    saveButton.textContent = 'Сохранение…';
    try {
      if (!active) {
        userSettings.durations[editingDurationId] = total;
        if (!persistState()) throw new Error('Не удалось сохранить настройку в браузере.');
        if (prefs) setPrefsStatus(`Для «${def?.name || 'таймера'}» установлено: ${formatDurationLabel(total)}. Применится при следующем запуске.`);
      } else {
        const now = Date.now();
        const oldKey = item.dedupeKey;
        const startAt = Number(item.startAt) > 0 ? Number(item.startAt) : now;
        const newEnd = now + total * 60000;
        const newKey = makeDedupeKey(def, newEnd);
        const elapsed = Math.max(0, now - startAt);
        const durationMs = elapsed + total * 60000;
        const nextItem = { ...item, startAt, end: newEnd, dedupeKey: newKey, durationMs };

        // Update the queued push reminder to match the manually adjusted end time.
        await cancelTimerReminders(def, oldKey);
        if (def.id === 'tuning') {
          await scheduleTuningReminders(def, newEnd, newKey, durationMs, item.testMode === true, false);
        } else {
          await scheduleReadyReminder(def, newEnd, newKey, durationMs, item.testMode === true);
        }
        state[editingDurationId] = nextItem;
        if (!persistState()) throw new Error('Время изменено, но браузер не смог сохранить его локально.');
        if (prefs) setPrefsStatus(`Оставшееся время «${def?.name || 'таймера'}» изменено на ${formatDurationLabel(total)}.`);
      }
      queueMessage = '';
      renderError();
      durationDialog.close();
      editingDurationId = null;
      render();
    } catch (saveError) {
      console.error('[LM activity cooldowns] duration adjustment failed', saveError);
      error.textContent = saveError?.message || 'Не удалось сохранить изменение времени.';
      error.hidden = false;
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = active ? 'Изменить время' : 'Сохранить';
    }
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
    if (window.__LM_SUPABASE_CLIENT__) {
      supabaseClient = window.__LM_SUPABASE_CLIENT__;
      return supabaseClient;
    }
    const shared = await import('./supabase-client.js');
    supabaseClient = shared.supabase;
    window.__LM_SUPABASE_CLIENT__ = supabaseClient;
    return supabaseClient;
  }
  async function scheduleReadyReminder(def, end, dedupeKey, durationMs, isTest = false) {
    if (!uid) throw new Error('Нет авторизованного пользователя. Войдите в аккаунт Veritas.');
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

    const targetUrl = new URL('../../tables.html', window.location.href);
    targetUrl.searchParams.set('lmActivityCooldown', def.id);
    const { error: insertError } = await client.from('push_reminders').insert({
      user_id: uid,
      category: def.category,
      dedupe_key: dedupeKey,
      title: isTest ? `🧪 ТЕСТ — ${def.name}: КД завершён` : def.title,
      body: isTest ? 'Тестовый отсчёт завершён. Проверка доставки уведомлений Veritas.' : `Прошло ${formatDurationLabel(Math.round(durationMs / 60000))}. ${def.id === 'courier' ? 'Теперь снова можно взять контракт курьера.' : 'Теперь можно забрать новый жетон в казино.'}`,
      send_at: new Date(end).toISOString(),
      sent: false,
      link: targetUrl.href
    });
    if (insertError && insertError.code !== '23505') throw insertError;
    return true;
  }
  async function scheduleTuningReminders(def, end, dedupeKey, durationMs, isTest = false, includeStarted = true) {
    if (!uid) throw new Error('Нет авторизованного пользователя. Войдите в аккаунт Veritas.');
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
    const targetUrl = new URL('../../tables.html', window.location.href);
    targetUrl.searchParams.set('lmActivityCooldown', 'tuning');

    const reminders = [
      {
        suffix: 'started',
        category: 'tuning_contract_started',
        title: isTest ? '🧪 ТЕСТ — Контракт: Тюнинг запущен' : '🔧 VERITAS — Контракт: Тюнинг запущен',
        body: isTest
          ? 'Тестовый таймер запущен. Проверка уведомления о начале.'
          : `Запущен КД на ${formatDurationLabel(Math.round(durationMs / 60000))}. Мы напомним за 15 минут до окончания.`,
        sendAt: now
      },
      {
        suffix: 'soon',
        category: 'tuning_contract_soon',
        title: isTest ? '🧪 ТЕСТ — Скоро завершится КД Тюнинга' : '⏳ VERITAS — До окончания КД Тюнинга 15 минут',
        body: isTest
          ? 'Тестовое предупреждение: таймер скоро завершится.'
          : 'До завершения перезарядки контракта «Тюнинг» осталось 15 минут.',
        sendAt: soonAt
      },
      {
        suffix: 'ready',
        category: 'tuning_contract_ready',
        title: isTest ? '🧪 ТЕСТ — Контракт: Тюнинг снова доступен' : '🔧 VERITAS — Контракт: Тюнинг снова доступен!',
        body: isTest
          ? 'Тестовый отсчёт завершён. Контракт снова доступен.'
          : `Прошло ${formatDurationLabel(Math.round(durationMs / 60000))}. Контракт «Тюнинг» снова можно активировать.`,
        sendAt: end
      }
    ];

    for (const reminder of reminders) {
      if (!includeStarted && reminder.suffix === 'started') continue;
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
      else await scheduleReadyReminder(def, end, dedupeKey, durationMs, testMode);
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
      const target = document.getElementById('lmCookingGameTimers');
      if (target) {
        if (root.parentElement !== target || target.firstElementChild !== root) {
          target.insertBefore(root, target.firstChild);
        }
        root.classList.remove('lm-ac-inside-widget', 'lm-ac-profile-layout');
        root.classList.add('lm-ac-tables-layout');
        root.style.position = 'relative';
        root.style.inset = 'auto';
        root.style.left = 'auto';
        root.style.top = 'auto';
        root.style.right = 'auto';
        root.style.bottom = 'auto';
        root.style.width = '100%';
        root.style.maxWidth = 'none';
        root.hidden = !uid || !anyVisible;
        const oldPanel = document.getElementById('lmDesktopGameTimers');
        if (oldPanel) oldPanel.hidden = true;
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
      const button = row.querySelector('.lm-ac-action');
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
    rows[def.id].querySelector('[data-config-timer]')?.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      openDurationDialog(def);
    });
    rows[def.id].querySelector('.lm-ac-action').addEventListener('click', async () => {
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
  durationDialog.querySelector('.lm-ac-dialog-close').addEventListener('click', () => durationDialog.close());
  durationDialog.querySelector('.lm-ac-dialog-cancel').addEventListener('click', () => durationDialog.close());
  durationDialog.querySelector('.lm-ac-duration-form').addEventListener('submit', saveDurationFromDialog);
  durationDialog.addEventListener('close', () => {
    editingDurationId = null;
    window.removeEventListener('resize', onDurationViewportChange);
    window.visualViewport?.removeEventListener('resize', onDurationViewportChange);
    window.visualViewport?.removeEventListener('scroll', onDurationViewportChange);
  });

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
    let next = typeof userId === 'string' && userId ? userId : null;
    if(next){try{const client=await getClient();const {data:allowed,error}=await client.rpc('has_site_access');if(error||allowed!==true)next=null;}catch{next=null;}}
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
            else await scheduleReadyReminder(def, item.end, item.dedupeKey, Number(item.durationMs) || def.minutes * 60000, item.testMode === true);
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
