// notifications.js — единый центр уведомлений Veritas для всех страниц
// Показывает колокольчик только авторизованным пользователям.
// Таблица: public.notifications
(function () {
  'use strict';

  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';

  console.info('[LM_BELL_DIAG] notifications.js started', location.pathname);
  const header = document.querySelector('header') || document.querySelector('.top-bar');
  if (!header) {
    console.error('[LM_BELL_DIAG] Header not found; notification center not mounted');
    return;
  }

  // Если на странице уже есть колокольчик (например, index.html), используем его.
  // На остальных страницах создаём такой же интерфейс, не заменяя существующую шапку.
  let wrap = document.getElementById('notificationWrap');

  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'notification-wrap';
    wrap.id = 'notificationWrap';
    wrap.innerHTML = `
      <button class="notification-btn" id="notificationBtn" type="button"
              title="Уведомления" aria-label="Уведомления"
              aria-expanded="false" aria-controls="notificationPanel" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
             aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
          <path d="M10 21h4"/>
        </svg>
        <span class="notification-count" id="notificationCount" hidden>0</span>
      </button>
      <section class="notification-panel" id="notificationPanel"
               aria-label="Центр уведомлений" hidden>
        <div class="notification-head">
          <strong>Уведомления</strong>
          <button class="notification-read-all" id="notificationReadAll" type="button">
            Прочитать все
          </button>
        </div>
        <div class="notification-list" id="notificationList" aria-live="polite">
          <div class="notification-empty">Загрузка...</div>
        </div>
      </section>
    `;

    const themeButton = header.querySelector('#themeToggle, .theme-btn');
    if (themeButton && themeButton.parentNode) {
      themeButton.parentNode.insertBefore(wrap, themeButton);
    } else {
      header.appendChild(wrap);
    }
  }

  const bellButton = wrap.querySelector('#notificationBtn') ||
                     wrap.querySelector('.notification-btn');
  const panel = wrap.querySelector('#notificationPanel') ||
                wrap.querySelector('.notification-panel');
  const countBadge = wrap.querySelector('#notificationCount') ||
                     wrap.querySelector('.notification-count');
  const list = wrap.querySelector('#notificationList') ||
               wrap.querySelector('.notification-list');
  const readAllButton = wrap.querySelector('#notificationReadAll') ||
                        wrap.querySelector('.notification-read-all');

  if (!bellButton || !panel || !countBadge || !list || !readAllButton) {
    console.error('[Veritas] Не найдены элементы центра уведомлений.');
    return;
  }

  // Public bot address only. Account linking still uses the personal link in Settings.
  if (!panel.querySelector('.notification-telegram-card')) {
    const telegram = document.createElement('details');
    telegram.className = 'notification-telegram-card';
    telegram.innerHTML = `
      <summary><span aria-hidden="true">✈</span> <strong>Telegram · VERITAS</strong><span class="notification-telegram-chevron" aria-hidden="true">⌄</span></summary>
      <div class="notification-telegram-body">
        <img class="notification-telegram-qr" width="148" height="148" decoding="async" alt="QR-код @VeritasControlBot">
        <span class="notification-telegram-name">@VeritasControlBot</span>
        <a class="notification-telegram-link" href="https://t.me/VeritasControlBot">Открыть бота</a>
        <a class="notification-telegram-settings" href="./profile.html#telegram-connect">Привязать аккаунт в настройках</a>
      </div>`;
    telegram.addEventListener('toggle', () => {
      if (!telegram.open || window.matchMedia('(max-width: 700px)').matches) return;
      const image = telegram.querySelector('img');
      if (!image.hasAttribute('src')) image.src = './assets/images/veritas-telegram-qr.svg';
    });
    panel.insertBefore(telegram, list);
  }

  // Добавляем кнопку «Удалить все» в шапку панели.
  let actions = panel.querySelector('.notification-actions');
  if (!actions) {
    actions = document.createElement('div');
    actions.className = 'notification-actions';
    readAllButton.parentNode.insertBefore(actions, readAllButton);
    actions.appendChild(readAllButton);
  }

  let deleteAllButton = panel.querySelector('#notificationDeleteAll');
  if (!deleteAllButton) {
    deleteAllButton = document.createElement('button');
    deleteAllButton.type = 'button';
    deleteAllButton.id = 'notificationDeleteAll';
    deleteAllButton.className = 'notification-delete-all';
    deleteAllButton.textContent = 'Удалить все';
    actions.appendChild(deleteAllButton);
  }

  if (!document.getElementById('notificationSharedStyles')) {
    const style = document.createElement('style');
    style.id = 'notificationSharedStyles';
    style.textContent = `
      .notification-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        flex: 0 0 auto;
        margin: 0 7px;
        z-index: 10001;
      }
      .notification-btn {
        position: relative;
        width: 40px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--border, rgba(150,150,150,.45));
        border-radius: 50%;
        background: transparent;
        color: inherit;
        cursor: pointer;
      }
      .notification-btn:hover { border-color: var(--accent, #558ce0); }
      .notification-btn svg { width: 21px; height: 21px; }
      .notification-count {
        position: absolute;
        top: -4px;
        right: -4px;
        min-width: 18px;
        height: 18px;
        padding: 0 4px;
        border-radius: 20px;
        background: #3073d7;
        color: #fff;
        font: 700 11px/18px Arial, sans-serif;
        text-align: center;
      }
      .notification-panel {
        position: absolute;
        top: calc(100% + 10px);
        right: 0;
        width: min(370px, calc(100vw - 24px));
        max-height: min(520px, calc(100vh - 100px));
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: var(--panel, #fff);
        color: var(--text, #1f2530);
        border: 1px solid var(--border, rgba(9,11,14,.15));
        border-radius: 13px;
        box-shadow: 0 12px 38px rgba(9,11,14,.25);
        z-index: 10002;
      }
      .notification-panel[hidden], .notification-btn[hidden],
      .notification-count[hidden] { display: none !important; }
      html.dark .notification-panel {
        --panel: #181c25;
        --text: #f1f1f1;
        --border: rgba(255,255,255,.15);
      }
      .notification-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 13px 14px;
        border-bottom: 1px solid var(--border, rgba(9,11,14,.12));
      }
      .notification-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 8px;
      }
      .notification-read-all, .notification-delete-all {
        border: 0;
        background: transparent;
        color: var(--accent, #3d78d0);
        cursor: pointer;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 2px;
        white-space: nowrap;
      }
      .notification-read-all:disabled, .notification-delete-all:disabled {
        opacity: .4;
        cursor: default;
      }
      .notification-telegram-card {flex:0 0 auto;margin:8px 10px 0;border:1px solid var(--border,#405879);border-radius:8px;background:rgba(48,115,215,.07);font-size:12px}
      .notification-telegram-card summary {display:flex;align-items:center;gap:7px;cursor:pointer;padding:9px 10px;list-style:none;color:inherit}
      .notification-telegram-card summary::-webkit-details-marker {display:none}
      .notification-telegram-card summary strong {flex:1}
      .notification-telegram-chevron {color:var(--accent,#3073d7);font-size:16px}
      .notification-telegram-card[open] .notification-telegram-chevron {transform:rotate(180deg)}
      .notification-telegram-body {display:grid;justify-items:center;gap:7px;padding:4px 10px 10px}
      .notification-telegram-qr {display:block;width:148px;height:148px;max-width:100%;border-radius:8px;background:white}
      .notification-telegram-name {font-weight:700;overflow-wrap:anywhere}
      .notification-telegram-link {display:block;width:100%;box-sizing:border-box;padding:8px 10px;text-align:center;border-radius:7px;border:1px solid #456da6;background:#264b7c;color:#fff!important;text-decoration:none}
      .notification-telegram-settings {color:var(--accent,#3073d7);text-align:center;text-decoration:underline}
      @media(max-width:700px){.notification-telegram-qr {display:none!important}}
      .notification-list { overflow-y: auto; min-height: 75px; }
      .notification-row {
        display: flex;
        align-items: stretch;
        gap: 4px;
        padding: 0 8px 0 0;
        border-bottom: 1px solid var(--border, rgba(9,11,14,.1));
      }
      .notification-item {
        flex: 1 1 auto;
        min-width: 0;
        display: block;
        width: 100%;
        padding: 12px 13px;
        border: 0;
        background: transparent;
        color: inherit;
        text-align: left;
        cursor: pointer;
      }
      .notification-item:hover { background: rgba(127,127,127,.09); }
      .notification-item.unread { background: rgba(48,115,215,.07); }
      .notification-item strong { display: block; margin-bottom: 4px; font-size: 13px; }
      .notification-item p { margin: 0; font-size: 13px; line-height: 1.4; opacity: .82; overflow-wrap: anywhere; }
      .notification-item small { display: block; margin-top: 6px; font-size: 11px; opacity: .6; }
      .notification-delete {
        align-self: flex-start;
        flex: 0 0 30px;
        width: 30px;
        height: 30px;
        margin: 8px 0 0;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: inherit;
        opacity: .6;
        font-size: 20px;
        line-height: 1;
        cursor: pointer;
      }
      .notification-delete:hover { background: rgba(48,115,215,.13); color: #5a99f7; opacity: 1; }
      .notification-empty {
        padding: 24px 14px;
        text-align: center;
        font-size: 13px;
        opacity: .65;
      }
      @media(max-width:700px) {
        .notification-panel {
          position: fixed;
          top: 72px;
          right: 12px;
          width: min(370px, calc(100vw - 24px));
        }
        .notification-wrap { margin: 0 3px; }
        .notification-head { gap: 6px; }
        .notification-actions { gap: 5px; }
        .notification-read-all, .notification-delete-all { font-size: 10px; }
      }

      /* Централизованное подтверждение действий */
      .lm-confirm-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        background: rgba(9,11,14,.72);
        backdrop-filter: blur(4px);
      }
      .lm-confirm-overlay[hidden] { display: none !important; }
      .lm-confirm-dialog {
        width: min(390px, 100%);
        padding: 25px;
        border: 1px solid rgba(255,255,255,.12);
        border-radius: 14px;
        background: #14181f;
        color: #f5f5f5;
        box-shadow: 0 18px 60px rgba(9,11,14,.55);
        text-align: center;
        animation: lmConfirmIn .18s ease-out both;
      }
      @keyframes lmConfirmIn {
        from { opacity: 0; transform: translateY(8px) scale(.98); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      .lm-confirm-dialog h2 { margin: 0 0 10px; font-size: 19px; }
      .lm-confirm-dialog p { margin: 0; color: #aaa; line-height: 1.5; font-size: 14px; }
      .lm-confirm-actions { display: flex; gap: 10px; margin-top: 24px; }
      .lm-confirm-actions button {
        flex: 1; min-height: 42px; border-radius: 7px; cursor: pointer;
        font-weight: 700; font-size: 13px;
      }
      .lm-confirm-cancel { background: transparent; color: #eee; border: 1px solid #2a3241; }
      .lm-confirm-accept { background: #3474d4; color: #fff; border: 1px solid #3474d4; }
      .lm-confirm-actions button:focus-visible { outline: 2px solid #d5bd65; outline-offset: 3px; }
      @media(prefers-reduced-motion:reduce) {
        .lm-confirm-dialog { animation: none; }
      }
    `;
    document.head.appendChild(style);
  }

  // Собственное модальное окно вместо браузерного confirm().
  const confirmOverlay = document.createElement('div');
  confirmOverlay.className = 'lm-confirm-overlay';
  confirmOverlay.hidden = true;
  confirmOverlay.innerHTML = `
    <section class="lm-confirm-dialog" role="dialog" aria-modal="true"
             aria-labelledby="lmConfirmTitle" aria-describedby="lmConfirmMessage">
      <h2 id="lmConfirmTitle">Подтвердите действие</h2>
      <p id="lmConfirmMessage"></p>
      <div class="lm-confirm-actions">
        <button type="button" class="lm-confirm-cancel">Отменить удаление</button>
        <button type="button" class="lm-confirm-accept">Да, удалить уведомления</button>
      </div>
    </section>`;
  document.body.appendChild(confirmOverlay);

  function showDeleteConfirmation({ title, message, cancelText, confirmText }) {
    return new Promise(resolve => {
      const cancel = confirmOverlay.querySelector('.lm-confirm-cancel');
      const accept = confirmOverlay.querySelector('.lm-confirm-accept');
      confirmOverlay.querySelector('#lmConfirmTitle').textContent = title;
      confirmOverlay.querySelector('#lmConfirmMessage').textContent = message;
      cancel.textContent = cancelText;
      accept.textContent = confirmText;
      confirmOverlay.hidden = false;
      document.body.style.overflow = 'hidden';

      const finish = value => {
        confirmOverlay.hidden = true;
        document.body.style.overflow = '';
        cancel.removeEventListener('click', onCancel);
        accept.removeEventListener('click', onAccept);
        document.removeEventListener('keydown', onKey);
        resolve(value);
      };
      const onCancel = () => finish(false);
      const onAccept = () => finish(true);
      const onKey = event => {
        if (event.key === 'Escape') finish(false);
      };
      cancel.addEventListener('click', onCancel);
      accept.addEventListener('click', onAccept);
      document.addEventListener('keydown', onKey);
      accept.focus();
    });
  }

  let supabasePromise = null;
  let currentUser = null;
  let realtimeChannel = null;
  let items = [];
  let panelOpen = false;

  function getSupabase() {
    // Reuse the page's primary client so auth state and realtime channels share
    // one GoTrueClient. This avoids duplicate clients warning in Chrome.
    if (window.__LM_SUPABASE_CLIENT__) return Promise.resolve(window.__LM_SUPABASE_CLIENT__);
    if (!supabasePromise) {
      supabasePromise = import('./supabase-client.js').then(({ supabase }) => {
        window.__LM_SUPABASE_CLIENT__ = supabase;
        return supabase;
      });
    }
    return supabasePromise;
  }

  function setPanelOpen(open) {
    panelOpen = Boolean(open);
    console.info('[LM_BELL_DIAG] setPanelOpen', panelOpen, 'button=', !!bellButton, 'panel=', !!panel);

    if (panelOpen) {
      // Render the popup directly under <body>. This escapes header/WebView
      // clipping and transformed stacking contexts that can hide fixed children.
      if (panel.parentElement !== document.body) {
        document.body.appendChild(panel);
      }
      const bellRect = bellButton.getBoundingClientRect();
      const top = Math.max(12, Math.min(bellRect.bottom + 8, window.innerHeight - 160));
      // On narrow screens the bell is centered in the header. Anchoring the
      // popup's right edge to the bell would push half of a 370px panel off-screen.
      // Keep 12px gutters and center the popup across the viewport instead.
      const mobileViewport = window.matchMedia('(max-width: 700px)').matches;
      const right = mobileViewport ? 12 : Math.max(12, window.innerWidth - bellRect.right);
      panel.style.setProperty('position', 'fixed', 'important');
      panel.style.setProperty('top', `${top}px`, 'important');
      panel.style.setProperty('right', `${right}px`, 'important');
      panel.style.setProperty('left', mobileViewport ? '12px' : 'auto', 'important');
      panel.style.setProperty('bottom', 'auto', 'important');
      panel.style.setProperty('width', mobileViewport ? 'calc(100vw - 24px)' : 'min(370px, calc(100vw - 24px))', 'important');
      panel.style.setProperty('max-width', 'calc(100vw - 24px)', 'important');
      panel.style.setProperty('height', 'auto', 'important');
      panel.style.setProperty('min-height', '180px', 'important');
      panel.style.setProperty('max-height', `min(520px, calc(100dvh - ${top + 16}px))`, 'important');
      panel.style.setProperty('box-sizing', 'border-box', 'important');
      panel.style.setProperty('align-items', 'stretch', 'important');
      panel.style.setProperty('flex-shrink', '0', 'important');
      const panelHead = panel.querySelector('.notification-head');
      const panelList = panel.querySelector('.notification-list');
      if (panelHead) {
        panelHead.style.setProperty('display', 'flex', 'important');
        panelHead.style.setProperty('flex', '0 0 auto', 'important');
        panelHead.style.setProperty('min-height', '48px', 'important');
      }
      if (panelList) {
        panelList.style.setProperty('display', 'block', 'important');
        panelList.style.setProperty('flex', '1 1 auto', 'important');
        panelList.style.setProperty('min-height', '120px', 'important');
        panelList.style.setProperty('max-height', '420px', 'important');
        panelList.style.setProperty('overflow-y', 'auto', 'important');
      }
      panel.style.setProperty('overflow-y', 'auto', 'important');
      panel.style.setProperty('z-index', '2147483000', 'important');
      panel.style.setProperty('display', 'flex', 'important');
      panel.style.setProperty('visibility', 'visible', 'important');
      panel.style.setProperty('opacity', '1', 'important');
      panel.hidden = false;
      console.info('[LM_BELL_DIAG] panel portaled to body', 'rect=', JSON.stringify({
        top, right, left: panel.getBoundingClientRect().left,
        viewportWidth: window.innerWidth,
        width: panel.getBoundingClientRect().width,
        height: panel.getBoundingClientRect().height,
        display: getComputedStyle(panel).display,
        visibility: getComputedStyle(panel).visibility,
        minHeight: getComputedStyle(panel).minHeight,
        inlineHeight: panel.style.height,
        headHeight: panelHead?.getBoundingClientRect().height,
        listHeight: panelList?.getBoundingClientRect().height
      }));
      refreshNotifications();
    } else {
      panel.hidden = true;
      if (panel.parentElement === document.body) {
        wrap.appendChild(panel);
      }
      panel.removeAttribute('style');
    }

    bellButton.setAttribute('aria-expanded', String(panelOpen));
  }

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
    }).format(date);
  }

  function safeInternalLink(value) {
    if (!value) return null;
    try {
      const url = new URL(value, window.location.href);
      return url.origin === window.location.origin ? url.href : null;
    } catch {
      return null;
    }
  }

  function renderNotifications() {
    list.replaceChildren();

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'notification-empty';
      empty.textContent = 'Пока уведомлений нет';
      list.appendChild(empty);
      readAllButton.disabled = true;
      deleteAllButton.disabled = true;
      return;
    }

    readAllButton.disabled = !items.some(item => !item.is_read);
    deleteAllButton.disabled = false;

    items.forEach(item => {
      const row = document.createElement('div');
      row.className = 'notification-row';

      const openButton = document.createElement('button');
      openButton.type = 'button';
      openButton.className = 'notification-item' + (item.is_read ? '' : ' unread');

      const title = document.createElement('strong');
      title.textContent = item.title || 'Уведомление';

      const body = document.createElement('p');
      body.textContent = item.body || '';

      const date = document.createElement('small');
      date.textContent = formatDate(item.created_at);

      openButton.append(title, body, date);
      openButton.addEventListener('click', () => openNotification(item));

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'notification-delete';
      deleteButton.title = 'Удалить уведомление';
      deleteButton.setAttribute('aria-label', 'Удалить уведомление');
      deleteButton.textContent = '×';
      deleteButton.addEventListener('click', event => {
        event.stopPropagation();
        deleteNotification(item.id, deleteButton);
      });

      row.append(openButton, deleteButton);
      list.appendChild(row);
    });
  }

  async function refreshNotifications() {
    if (!currentUser) return;

    try {
      const supabase = await getSupabase();
      const { data, error } = await supabase
        .from('notifications')
        .select('id,user_id,title,body,link,is_read,created_at')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      items = data || [];
      const unreadCount = items.filter(item => !item.is_read).length;
      countBadge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
      countBadge.hidden = unreadCount === 0;
      renderNotifications();
    } catch (error) {
      console.error('[Veritas notifications]', error);
      list.replaceChildren();
      const message = document.createElement('div');
      message.className = 'notification-empty';
      message.textContent = 'Не удалось загрузить уведомления';
      list.appendChild(message);
    }
  }

  async function openNotification(item) {
    try {
      if (!item.is_read) {
        const supabase = await getSupabase();
        const { error } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', item.id)
          .eq('user_id', currentUser.id);
        if (error) throw error;
      }
      const destination = safeInternalLink(item.link);
      if (destination) {
        window.location.href = destination;
      } else {
        await refreshNotifications();
      }
    } catch (error) {
      console.error('[Veritas] Не удалось открыть уведомление:', error);
    }
  }

  async function deleteNotification(id, button) {
    if (!currentUser) return;
    const confirmed = await showDeleteConfirmation({
      title: 'Удалить уведомление?',
      message: 'Вы уверены, что хотите удалить это уведомление? Это действие нельзя отменить.',
      cancelText: 'Отменить удаление',
      confirmText: 'Да, удалить'
    });
    if (!confirmed) return;
    button.disabled = true;
    try {
      const supabase = await getSupabase();
      // RPC атомарно удаляет уведомление и помечает связанное push_reminders.sent = true.
      const { error } = await supabase.rpc('delete_notification_and_cancel_reminder', {
        p_notification_id: id
      });
      if (error) throw error;
      await refreshNotifications();
    } catch (error) {
      console.error('[Veritas] Ошибка удаления уведомления:', error);
      button.disabled = false;
      alert('Не удалось удалить уведомление. Сначала выполните notifications-delete-and-cancel.sql в Supabase SQL Editor.');
    }
  }

  async function deleteAllNotifications() {
    if (!currentUser || !items.length) return;
    const confirmed = await showDeleteConfirmation({
      title: 'Удалить все уведомления?',
      message: 'Вы уверены, что хотите удалить все уведомления? Это действие нельзя отменить.',
      cancelText: 'Отменить удаление',
      confirmText: 'Да, удалить уведомления'
    });
    if (!confirmed) return;

    deleteAllButton.disabled = true;
    try {
      const supabase = await getSupabase();
      // RPC отменяет все связанные напоминания пользователя и удаляет его уведомления.
      const { error } = await supabase.rpc('delete_all_notifications_and_cancel_reminders');
      if (error) throw error;
      await refreshNotifications();
    } catch (error) {
      console.error('[Veritas] Ошибка удаления всех уведомлений:', error);
      deleteAllButton.disabled = false;
      alert('Не удалось удалить уведомления. Сначала выполните notifications-delete-and-cancel.sql в Supabase SQL Editor.');
    }
  }

  async function markAllAsRead() {
    if (!currentUser || readAllButton.disabled) return;
    readAllButton.disabled = true;
    try {
      const supabase = await getSupabase();
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', currentUser.id)
        .eq('is_read', false);
      if (error) throw error;
      await refreshNotifications();
    } catch (error) {
      console.error('[Veritas] Ошибка отметки всех уведомлений:', error);
      readAllButton.disabled = false;
    }
  }

  bellButton.addEventListener('click', event => {
    console.info('[LM_BELL_DIAG] bell click received', event.target?.tagName);
    setPanelOpen(!panelOpen);
  });
  bellButton.addEventListener('touchend', event => {
    console.info('[LM_BELL_DIAG] bell touchend received', event.target?.tagName);
  }, { passive: true });
  readAllButton.addEventListener('click', markAllAsRead);
  deleteAllButton.addEventListener('click', deleteAllNotifications);

  document.addEventListener('click', event => {
    if (panelOpen && !wrap.contains(event.target) && !panel.contains(event.target)) {
      setPanelOpen(false);
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panelOpen) setPanelOpen(false);
  });

  function subscribeToNotifications(supabase, userId) {
    if (realtimeChannel) supabase.removeChannel(realtimeChannel);
    realtimeChannel = supabase
      .channel(`lm-notifications-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${userId}`
      }, refreshNotifications)
      .subscribe();
  }

  async function recordSiteVisit(supabase, user) {
    if (!user?.id) return;

    const key = `lm_site_visit_${user.id}`;
    const now = Date.now();
    try {
      const previous = Number(localStorage.getItem(key) || 0);
      if (previous && now - previous < 2 * 60 * 1000) return;
    } catch (_) {}

    const { error } = await supabase.rpc('record_site_visit');
    if (error) {
      console.warn('[Veritas] Не удалось записать посещение сайта:', error.message);
      return;
    }

    try { localStorage.setItem(key, String(now)); } catch (_) {}
  }

  async function initialize() {
    try {
      const supabase = await getSupabase();
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;

      const {data: accessAllowed}=session?.user ? await supabase.rpc('has_site_access') : {data:false};
      currentUser = accessAllowed===true ? session.user : null;
      console.info('[LM_BELL_DIAG] Supabase session loaded', !!currentUser, currentUser?.id || 'no-user');
      bellButton.hidden = !currentUser;

      if (currentUser) {
        await recordSiteVisit(supabase, currentUser);
        await refreshNotifications();
        subscribeToNotifications(supabase, currentUser.id);
      }

      supabase.auth.onAuthStateChange((_event, sessionNow) => {
        const nextUser = sessionNow?.user?.id===currentUser?.id ? currentUser : null;
        if (nextUser?.id === currentUser?.id) return;

        currentUser = nextUser;
        items = [];
        countBadge.hidden = true;
        bellButton.hidden = !currentUser;
        setPanelOpen(false);

        if (realtimeChannel) {
          supabase.removeChannel(realtimeChannel);
          realtimeChannel = null;
        }

        if (currentUser) {
          recordSiteVisit(supabase, currentUser).catch(error =>
            console.warn('[Veritas] Ошибка записи посещения:', error)
          );
          refreshNotifications();
          subscribeToNotifications(supabase, currentUser.id);
        } else {
          list.replaceChildren();
        }
      });
    } catch (error) {
      console.error('[LM_BELL_DIAG] initialization failed', error?.message || error, error);
      console.error('[Veritas] Ошибка инициализации центра уведомлений:', error);
      bellButton.hidden = true;
    }
  }

  initialize();
})();
