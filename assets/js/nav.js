
// nav.js — единая шапка Veritas с центром уведомлений
// Требует: <header id="siteHeader"></header>
// Таблица Supabase: public.notifications

(function () {
  'use strict';

  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';

  const currentPath =
    window.location.pathname.split('/').pop() || '../../index.html';

  const links = [
    { href: '../../index.html', label: 'Главная' },
    { href: 'family.html', label: 'Правила' },
    { href: 'transport.html', label: 'О транспорте' },
    { href: 'contracts.html', label: 'Контракты' },
    { href: 'tables.html', label: 'Таблицы' }
  ];

  const navHtml = links.map(link => {
    const active = currentPath === link.href ? 'active' : '';
    return `<a href="${link.href}" class="${active} nav-link">${link.label}</a>`;
  }).join('');

  const header = document.getElementById('siteHeader');
  if (!header) return;

  header.innerHTML = `
    <a href="../../index.html" class="logo">LA <span>MUERTE</span></a>

    <div class="header-right">
      <nav>
        ${navHtml}

        <a href="#" onclick="goToProfile(event)"
           class="profile-btn">👤 Личный кабинет</a>

        <div class="lm-notification-wrap" id="lmNotificationWrap">

          <button class="lm-notification-button"
                  id="lmNotificationButton"
                  type="button"
                  aria-label="Уведомления"
                  aria-expanded="false"
                  aria-controls="lmNotificationPanel"
                  title="Уведомления"
                  hidden>

            <svg viewBox="0 0 24 24" aria-hidden="true"
                 fill="none" stroke="currentColor"
                 stroke-width="1.8"
                 stroke-linecap="round"
                 stroke-linejoin="round">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/>
              <path d="M10 21h4"/>
            </svg>

            <span class="lm-notification-count"
                  id="lmNotificationCount" hidden>0</span>
          </button>

          <section class="lm-notification-panel"
                   id="lmNotificationPanel"
                   aria-label="Центр уведомлений"
                   hidden>

            <div class="lm-notification-head">
              <strong>Уведомления</strong>
              <button type="button"
                      class="lm-notification-read-all"
                      id="lmNotificationReadAll">
                Прочитать все
              </button>
            </div>

            <div class="lm-notification-list"
                 id="lmNotificationList"
                 aria-live="polite">
              <div class="lm-notification-state">Загрузка...</div>
            </div>

            <div class="lm-notification-foot">
              История уведомлений Veritas
            </div>
          </section>
        </div>

        <button class="theme-btn" id="themeToggle"
                type="button" title="Сменить тему">
          <svg class="icon-sun" viewBox="0 0 24 24"
               fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="5"/>
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l-1.42-1.42"/>
          </svg>

          <svg class="icon-moon" viewBox="0 0 24 24"
               fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        </button>
      </nav>
    </div>
  `;

  // Стили центра уведомлений
  if (!document.getElementById('lmNotificationStyles')) {
    const style = document.createElement('style');
    style.id = 'lmNotificationStyles';

    style.textContent = `
      /* Ссылки остаются слева, личный кабинет прижат к колокольчику */
      #siteHeader .header-right {
        flex: 1 1 auto !important;
        min-width: 0;
        margin-left: auto !important;
        display: flex !important;
        justify-content: flex-end !important;
      }

      #siteHeader .header-right > nav {
        display: flex !important;
        align-items: center;
        justify-content: flex-start;
        gap: 2px !important;
        width: 100% !important;
        min-width: 0;
      }

      #siteHeader .header-right > nav > .nav-link:first-child {
        margin-left: 0 !important;
      }

      #siteHeader .header-right > nav > .profile-btn {
        margin-left: auto !important;
        margin-right: 0 !important;
        padding-right: .9rem !important;
        flex: 0 0 auto;
      }

      #siteHeader .header-right > nav > .lm-notification-wrap,
      #siteHeader .header-right > nav > .theme-btn {
        flex: 0 0 auto;
      }

      .lm-notification-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        margin: 0 !important;
      }

      .lm-notification-button {
        position: relative;
        width: 34px;
        height: 40px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 50%;
        background: transparent;
        color: inherit;
        cursor: pointer;
      }

      .lm-notification-button:hover {
        background: rgba(127,127,127,.15);
      }

      .lm-notification-button svg {
        width: 22px;
        height: 22px;
      }

      .lm-notification-count {
        position: absolute;
        top: 0;
        right: -2px;
        min-width: 18px;
        height: 18px;
        padding: 0 5px;
        border-radius: 999px;
        background: #2b7af0;
        color: white;
        font: 700 11px/18px Arial, sans-serif;
        text-align: center;
        box-sizing: border-box;
      }

      .lm-notification-panel {
        position: absolute;
        top: calc(100% + 12px);
        right: 0;
        width: min(370px, calc(100vw - 24px));
        max-height: min(520px, calc(100vh - 110px));
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: var(--notification-bg, #fff);
        color: var(--notification-text, #212632);
        border: 1px solid var(--notification-border, rgba(9,11,14,.12));
        border-radius: 14px;
        box-shadow: 0 12px 40px rgba(9,11,14,.22);
        z-index: 10000;
      }

      html.dark .lm-notification-panel {
        --notification-bg: #1d232d;
        --notification-text: #f2f2f2;
        --notification-border: rgba(255,255,255,.12);
      }

      .lm-notification-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 15px 16px;
        border-bottom: 1px solid var(--notification-border);
        font-size: 15px;
      }

      .lm-notification-read-all {
        border: 0;
        background: transparent;
        color: #3985db;
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        padding: 5px;
      }

      .lm-notification-read-all:disabled {
        opacity: .45;
        cursor: default;
      }

      .lm-notification-list {
        overflow-y: auto;
        min-height: 90px;
      }

      .lm-notification-item {
        display: block;
        width: 100%;
        padding: 13px 16px;
        text-align: left;
        border: 0;
        border-bottom: 1px solid var(--notification-border);
        background: transparent;
        color: inherit;
        cursor: pointer;
      }

      .lm-notification-item:hover {
        background: rgba(127,127,127,.09);
      }

      .lm-notification-item.is-unread {
        background: rgba(56,133,219,.09);
      }

      .lm-notification-item-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 700;
        margin-bottom: 5px;
      }

      .lm-notification-unread-dot {
        width: 7px;
        height: 7px;
        flex: 0 0 7px;
        border-radius: 50%;
        background: #3985db;
      }

      .lm-notification-item-body {
        font-size: 13px;
        line-height: 1.45;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        opacity: .88;
      }

      .lm-notification-item-date {
        display: block;
        margin-top: 7px;
        font-size: 11px;
        opacity: .58;
      }

      .lm-notification-state {
        padding: 26px 16px;
        text-align: center;
        font-size: 13px;
        opacity: .7;
      }

      .lm-notification-foot {
        padding: 10px 16px;
        border-top: 1px solid var(--notification-border);
        font-size: 11px;
        text-align: center;
        opacity: .55;
      }

      @media(max-width:700px) {
        #siteHeader .header-right > nav { gap: 5px; }
        #siteHeader .header-right > nav > .nav-link:first-child { margin-left: 0 !important; }
        #siteHeader .header-right > nav > .profile-btn { margin-left: auto !important; padding-left: .75rem !important; padding-right: .75rem !important; }

        .lm-notification-panel {
          position: fixed;
          top: 70px;
          right: 12px;
          width: min(370px, calc(100vw - 24px));
        }

        .lm-notification-wrap {
          margin: 0 2px;
        }
      }
    `;

    document.head.appendChild(style);
  }

  // Supabase
  let supabaseClientPromise;
  let currentUser = null;
  let realtimeChannel = null;
  let notificationItems = [];
  let panelOpen = false;

  async function getSupabase() {
    if (window.__LM_SUPABASE_CLIENT__) return window.__LM_SUPABASE_CLIENT__;
    if (!supabaseClientPromise) {
      supabaseClientPromise = import('./supabase-client.js').then(({ supabase }) => {
        window.__LM_SUPABASE_CLIENT__ = supabase;
        return supabase;
      });
    }
    return supabaseClientPromise;
  }

  const bellButton =
    document.getElementById('lmNotificationButton');

  const countBadge =
    document.getElementById('lmNotificationCount');

  const panel =
    document.getElementById('lmNotificationPanel');

  const list =
    document.getElementById('lmNotificationList');

  const readAllButton =
    document.getElementById('lmNotificationReadAll');

  // Переключение темы
  document.getElementById('themeToggle')
    .addEventListener('click', () => {
      document.documentElement.classList.toggle('dark');

      localStorage.setItem(
        'theme',
        document.documentElement.classList.contains('dark')
          ? 'dark'
          : 'light'
      );
    });

  function setPanelOpen(open) {
    panelOpen = Boolean(open);
    panel.hidden = !panelOpen;

    bellButton.setAttribute(
      'aria-expanded',
      String(panelOpen)
    );

    if (panelOpen) refreshNotifications();
  }

  function formatNotificationDate(value) {
    if (!value) return '';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '';

    return new Intl.DateTimeFormat('ru-RU', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }

  function safeInternalLink(value) {
    if (!value) return null;

    try {
      const url = new URL(value, window.location.href);

      if (url.origin !== window.location.origin) {
        return null;
      }

      return url.href;
    } catch {
      return null;
    }
  }

  // Отображение уведомлений
  function renderNotifications() {
    list.replaceChildren();

    if (!notificationItems.length) {
      const empty = document.createElement('div');
      empty.className = 'lm-notification-state';
      empty.textContent = 'Пока уведомлений нет';

      list.appendChild(empty);
      readAllButton.disabled = true;
      return;
    }

    readAllButton.disabled =
      !notificationItems.some(item => !item.is_read);

    notificationItems.forEach(item => {
      const button = document.createElement('button');

      button.type = 'button';

      button.className =
        `lm-notification-item${item.is_read ? '' : ' is-unread'}`;

      const title = document.createElement('div');
      title.className = 'lm-notification-item-title';

      if (!item.is_read) {
        const dot = document.createElement('span');
        dot.className = 'lm-notification-unread-dot';
        dot.setAttribute('aria-hidden', 'true');
        title.appendChild(dot);
      }

      const titleText = document.createElement('span');
      titleText.textContent = item.title || 'Уведомление';
      title.appendChild(titleText);

      const body = document.createElement('div');
      body.className = 'lm-notification-item-body';
      body.textContent = item.body || '';

      const date = document.createElement('time');
      date.className = 'lm-notification-item-date';
      date.dateTime = item.created_at || '';
      date.textContent = formatNotificationDate(item.created_at);

      button.append(title, body, date);

      button.addEventListener('click', () => {
        openNotification(item);
      });

      list.appendChild(button);
    });
  }

  // Загрузка уведомлений и счётчика
  async function refreshNotifications() {
    if (!currentUser) return;

    try {
      const supabase = await getSupabase();

      const [itemsResult, countResult] = await Promise.all([
        supabase
          .from('notifications')
          .select('id,user_id,title,body,link,is_read,created_at')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false })
          .limit(30),

        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', currentUser.id)
          .eq('is_read', false)
      ]);

      if (itemsResult.error) throw itemsResult.error;
      if (countResult.error) throw countResult.error;

      notificationItems = itemsResult.data || [];

      const unreadCount = countResult.count || 0;

      countBadge.textContent =
        unreadCount > 99 ? '99+' : String(unreadCount);

      countBadge.hidden = unreadCount === 0;

      renderNotifications();

    } catch (error) {
      console.error('[Veritas notifications]', error);

      list.replaceChildren();

      const message = document.createElement('div');
      message.className = 'lm-notification-state';
      message.textContent = 'Не удалось загрузить уведомления';

      list.appendChild(message);
    }
  }

  // Открытие отдельного уведомления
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

    } catch (error) {
      console.error(
        '[Veritas] Ошибка отметки уведомления:',
        error
      );
    }

    const destination = safeInternalLink(item.link);

    if (destination) {
      window.location.href = destination;
    } else {
      await refreshNotifications();
    }
  }

  // Прочитать все уведомления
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
      console.error(
        '[Veritas] Ошибка отметки всех уведомлений:',
        error
      );

      readAllButton.disabled = false;
    }
  }

  // Управление панелью
  bellButton.addEventListener('click', () => {
    setPanelOpen(!panelOpen);
  });

  readAllButton.addEventListener('click', markAllAsRead);

  document.addEventListener('click', event => {
    if (
      panelOpen &&
      !document.getElementById('lmNotificationWrap')
        .contains(event.target)
    ) {
      setPanelOpen(false);
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && panelOpen) {
      setPanelOpen(false);
    }
  });

  // Подписка на изменения Supabase Realtime
  function subscribeToNotifications(supabase, userId) {
    if (realtimeChannel) {
      supabase.removeChannel(realtimeChannel);
    }

    realtimeChannel = supabase
      .channel(`lm-notifications-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`
        },
        () => refreshNotifications()
      )
      .subscribe();
  }

  // Инициализация центра уведомлений
  async function initializeNotifications() {
    try {
      const supabase = await getSupabase();

      const {
        data: { session },
        error
      } = await supabase.auth.getSession();

      if (error) throw error;

      const {data: accessAllowed}=session?.user ? await supabase.rpc('has_site_access') : {data:false};
      currentUser = accessAllowed===true ? session.user : null;
      bellButton.hidden = !currentUser;

      if (currentUser) {
        await refreshNotifications();

        subscribeToNotifications(
          supabase,
          currentUser.id
        );
      }

      supabase.auth.onAuthStateChange(
        (_event, newSession) => {
          const nextUser = newSession?.user?.id===currentUser?.id ? currentUser : null;

          if (nextUser?.id !== currentUser?.id) {
            currentUser = nextUser;
            notificationItems = [];

            countBadge.hidden = true;
            bellButton.hidden = !currentUser;

            setPanelOpen(false);

            if (realtimeChannel) {
              supabase.removeChannel(realtimeChannel);
              realtimeChannel = null;
            }

            if (currentUser) {
              refreshNotifications();

              subscribeToNotifications(
                supabase,
                currentUser.id
              );
            }
          }
        }
      );

    } catch (error) {
      console.error(
        '[Veritas] Ошибка инициализации уведомлений:',
        error
      );

      bellButton.hidden = true;
    }
  }

  // Переход в личный кабинет
  window.goToProfile = async function (event) {
    if (event) event.preventDefault();

    try {
      const supabase = await getSupabase();

      const {
        data: { session }
      } = await supabase.auth.getSession();

      window.location.href =
        session ? 'profile.html' : 'login.html';

    } catch (error) {
      console.error(error);
      window.location.href = 'login.html';
    }
  };

  initializeNotifications();

})();
