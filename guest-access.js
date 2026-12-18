
(function () {
  'use strict';

  const SUPABASE_URL = 'https://drumwcypxzwmwmtozrhd.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY';

  const ALLOWED_PAGES = new Set([
    'tables.html',
    'profile.html',
    'login.html',
    'register.html',
    'reset-password.html'
  ]);

  const basename = (
    location.pathname.split('/').filter(Boolean).pop() || 'index.html'
  ).toLowerCase();

  function readSession() {
    try {
      const keys = Object.keys(localStorage).filter(key =>
        key === 'sb-drumwcypxzwmwmtozrhd-auth-token' ||
        (key.startsWith('sb-') && key.endsWith('-auth-token'))
      );

      for (const key of keys) {
        const value = JSON.parse(localStorage.getItem(key) || 'null');
        if (value && value.access_token && value.user && value.user.id) {
          return value;
        }
      }
    } catch (error) {
      console.warn('[La Muerte guest access]', error);
    }
    return null;
  }

  function applyGuestNavigation() {
    document.documentElement.classList.add('lm-guest-mode');

    document.querySelectorAll('.nav-container .nav-row nav').forEach(nav => {
      const link = nav.querySelector('a[href]');
      if (!link) return;

      const href = (link.getAttribute('href') || '')
        .split('?')[0].split('#')[0].toLowerCase();

      const page = href.split('/').pop();

      const keep = page === 'tables.html' ||
        page === 'profile.html' ||
        link.classList.contains('logout-btn-profile');

      if (!keep) nav.style.display = 'none';
    });

    document.querySelectorAll('.nav-container .nav-row').forEach(row => {
      if (![...row.querySelectorAll('nav')].some(
        nav => nav.style.display !== 'none'
      )) {
        row.style.display = 'none';
      }
    });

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
