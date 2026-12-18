(function () {
  'use strict';

  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';
  const ALLOWED_PAGES = new Set([
    'index.html', 'tables.html', 'profile.html',
    'login.html', 'register.html', 'reset-password.html'
  ]);
  const basename = (location.pathname.split('/').filter(Boolean).pop() || 'index.html').toLowerCase();

  function readSession() {
    try {
      const keys = Object.keys(localStorage).filter(key =>
        key === 'sb-drumwcypxzwmwmtozrhd-auth-token' ||
        (key.startsWith('sb-') && key.endsWith('-auth-token'))
      );
      for (const key of keys) {
        const value = JSON.parse(localStorage.getItem(key) || 'null');
        if (value && value.access_token && value.user && value.user.id) return value;
      }
    } catch (error) {
      console.warn('[La Muerte guest access] Не удалось прочитать сессию:', error);
    }
    return null;
  }

  function applyGuestNavigation() {
    document.documentElement.classList.add('lm-guest-mode');

    // Оставляем ровно три пункта навигации на всех страницах.
    document.querySelectorAll('.nav-container nav, .nav-row nav').forEach(nav => {
      const link = nav.querySelector('a[href]');
      if (!link) return;
      const href = (link.getAttribute('href') || '').split('?')[0].split('#')[0].toLowerCase();
      const page = href.split('/').pop();
      const isHome = page === 'index.html';
      const isTables = page === 'tables.html';
      const isProfile = page === 'profile.html' ||
        link.classList.contains('profile-btn') ||
        link.classList.contains('logout-btn-profile');

      if (!isHome && !isTables && !isProfile) {
        nav.style.display = 'none';
        return;
      }

      if (isProfile) {
        link.href = 'profile.html';
        link.removeAttribute('onclick');
        link.textContent = 'Личный кабинет';
        link.classList.add('lm-guest-profile-link');
      }
    });

    document.querySelectorAll('.nav-container, .nav-row').forEach(row => {
      const hasVisible = [...row.querySelectorAll('nav')].some(nav => nav.style.display !== 'none');
      if (!hasVisible) row.style.display = 'none';
    });

    // Главная гостя: только поиск, без приветственного блока и описания семьи.
    if (basename === 'index.html') {
      ['.hero', '#family', 'footer', '#joinModal'].forEach(selector => {
        document.querySelectorAll(selector).forEach(el => { el.style.display = 'none'; });
      });
      const search = document.querySelector('#searchSection');
      if (search) {
        search.style.display = 'block';
        search.style.visibility = 'visible';
      }
    }

    // Личный кабинет гостя: оставляем только настройки уведомлений.
    if (basename === 'profile.html') {
      const style = document.createElement('style');
      style.id = 'lm-guest-profile-only-notifications';
      style.textContent = `
        html.lm-guest-mode body > section.block { padding-top: 1.25rem !important; }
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
        html.lm-guest-mode #tab-settings > .settings-accordion:first-child .settings-header {
          cursor:default !important;
        }
        html.lm-guest-mode #tab-settings > .settings-accordion:first-child .settings-header > span:last-child {
          display:none !important;
        }
        html.lm-guest-mode footer { display:none !important; }
      `;
      document.head.appendChild(style);

      const settingsTab = document.querySelector('#tabsHeader [data-tab="tab-settings"]');
      if (settingsTab) settingsTab.classList.add('active');
      document.querySelectorAll('.tab-content').forEach(tab => tab.classList.toggle('active', tab.id === 'tab-settings'));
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
    if (!session) return;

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
      if (!response.ok) return;
      const profiles = await response.json();
      const role = profiles && profiles[0] && profiles[0].role;
      if (role !== 'Гость') return;

      window.__LM_GUEST_MODE = true;
      applyGuestNavigation();

      if (!ALLOWED_PAGES.has(basename)) {
        location.replace('tables.html');
      }
    } catch (error) {
      console.warn('[La Muerte guest access] Проверка роли не выполнена:', error);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
