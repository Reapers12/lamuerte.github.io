(function () {
  'use strict';
  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';
  const ALLOWED_PAGES = new Set(['index.html', 'tables.html', 'profile.html', 'login.html', 'register.html', 'reset-password.html']);
  const basename = (location.pathname.split('/').filter(Boolean).pop() || 'index.html').toLowerCase();

  function readSession() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (key !== 'sb-drumwcypxzwmwmtozrhd-auth-token' &&
            !(key.startsWith('sb-') && key.endsWith('-auth-token'))) continue;
        const value = JSON.parse(localStorage.getItem(key) || 'null');
        if (value?.access_token && value?.user?.id) return value;
      }
    } catch (error) {
      console.warn('[La Muerte guest access] Не удалось прочитать сессию:', error);
    }
    return null;
  }

  function revealPage() {
    document.documentElement.classList.remove('lm-guest-checking');
  }

  function applyGuestNavigation() {
    document.documentElement.classList.add('lm-guest-mode');
    document.documentElement.classList.remove('lm-guest-checking');

    // В навигации гостя остаются только Главная, Таблицы и Личный кабинет.
    document.querySelectorAll('.nav-container nav, .nav-row nav').forEach(nav => {
      const link = nav.querySelector('a[href]');
      if (!link) return;
      const rawHref = (link.getAttribute('href') || '').split('?')[0].split('#')[0].toLowerCase();
      const page = rawHref.split('/').pop();
      const isHome = page === 'index.html';
      const isTables = page === 'tables.html';
      const isProfile = page === 'profile.html' ||
        link.classList.contains('profile-btn') ||
        link.classList.contains('logout-btn-profile');

      nav.style.display = (isHome || isTables || isProfile) ? '' : 'none';
      if (isProfile) {
        link.href = 'profile.html';
        link.removeAttribute('onclick');
        link.textContent = 'Личный кабинет';
      }
    });

    document.querySelectorAll('.nav-container, .nav-row').forEach(row => {
      const visibleNavs = [...row.querySelectorAll('nav')].filter(nav => getComputedStyle(nav).display !== 'none');
      row.style.display = visibleNavs.length ? '' : 'none';
    });

    if (basename === 'index.html') {
      // Главная гостя: приветствие, описание и заявка остаются вместе с поиском.
      // Скрываем только отдельный информационный блок «О семье» и подвал.
      ['#family', 'footer'].forEach(selector => {
        document.querySelectorAll(selector).forEach(el => { el.style.display = 'none'; });
      });

      const hero = document.querySelector('.hero, #home');
      if (hero) hero.style.display = '';

      const joinButton = document.querySelector('.hero .btn');
      if (joinButton) {
        joinButton.style.display = 'inline-block';
        joinButton.setAttribute('href', '#joinModal');
        joinButton.setAttribute('role', 'button');
        // Сохраняем существующий обработчик openModal(), который открывает форму заявки.
      }

      const search = document.querySelector('#searchSection');
      if (search) {
        search.style.display = 'block';
        search.style.visibility = 'visible';
      }
    }

    if (basename === 'profile.html') {
      const style = document.createElement('style');
      style.id = 'lm-guest-profile-only-notifications';
      style.textContent = `
        html.lm-guest-mode #mainProfileCard { display:none !important; }
        html.lm-guest-mode .profile-grid { display:block !important; }
        html.lm-guest-mode .stats-card { width:100% !important; }
        html.lm-guest-mode #tabsHeader .tab-btn:not([data-tab="tab-settings"]) { display:none !important; }
        html.lm-guest-mode #tab-settings { display:block !important; }
        html.lm-guest-mode .tab-content:not(#tab-settings) { display:none !important; }
        html.lm-guest-mode #tab-settings > .settings-accordion:not(:first-child) { display:none !important; }
        html.lm-guest-mode #tab-settings > .settings-accordion:first-child .settings-body {
          display:block !important; max-height:none !important; height:auto !important;
          overflow:visible !important; padding:0 1rem 1rem !important;
        }
        html.lm-guest-mode #tab-settings > .settings-accordion:first-child .settings-header { cursor:default !important; }
        html.lm-guest-mode #tab-settings > .settings-accordion:first-child .settings-header > span:last-child { display:none !important; }
        html.lm-guest-mode footer { display:none !important; }
      `;
      document.head.appendChild(style);

      const settingsTab = document.querySelector('#tabsHeader [data-tab="tab-settings"]');
      if (settingsTab) settingsTab.classList.add('active');
      document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.toggle('active', tab.id === 'tab-settings');
      });
      const firstAccordion = document.querySelector('#tab-settings > .settings-accordion:first-child');
      if (firstAccordion) {
        firstAccordion.classList.add('active', 'open');
        const body = firstAccordion.querySelector('.settings-body');
        if (body) body.style.display = 'block';
      }
    }
    window.dispatchEvent(new CustomEvent('lm-guest-mode'));
  }

  async function init() {
    const session = readSession();
    if (!session) {
      revealPage();
      return;
    }
    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/profiles?select=role&id=eq.${encodeURIComponent(session.user.id)}&limit=1`,
        {
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${session.access_token}`,
            Accept: 'application/json'
          },
          cache: 'no-store'
        }
      );
      if (!response.ok) {
        revealPage();
        return;
      }
      const profiles = await response.json();
      const role = profiles?.[0]?.role;
      if (role !== 'Гость') {
        revealPage();
        return;
      }

      window.__LM_GUEST_MODE = true;
      if (!ALLOWED_PAGES.has(basename)) {
        // Не показываем запрещённую страницу даже на долю секунды.
        location.replace('tables.html');
        return;
      }
      applyGuestNavigation();
    } catch (error) {
      console.warn('[La Muerte guest access] Проверка роли не выполнена:', error);
      revealPage();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
