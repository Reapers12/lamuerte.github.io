// nav.js — единая шапка для всех страниц
// Подключается как: <script src="nav.js"></script>
// Требует, чтобы в HTML был <header id="siteHeader"></header>

(function() {
  const currentPath = window.location.pathname.split('/').pop() || 'index.html';

  const links = [
    { href: 'index.html', label: 'Главная' },
    { href: 'family.html', label: 'Правила' },
    { href: 'transport.html', label: 'О транспорте' },
    { href: 'contracts.html', label: 'Контракты' },
    { href: 'tables.html', label: 'Таблицы' }
  ];

  const navHtml = links.map(l => {
    const active = currentPath === l.href ? 'active' : '';
    return `<a href="${l.href}" class="${active} nav-link">${l.label}</a>`;
  }).join('');

  const header = document.getElementById('siteHeader');
  if (!header) return;

  header.innerHTML = `
    <a href="index.html" class="logo">LA <span>MUERTE</span></a>
    <div class="header-right">
      <nav>
        ${navHtml}
        <a href="#" onclick="goToProfile(event)" class="profile-btn">👤 Личный кабинет</a>
        <button class="theme-btn" id="themeToggle" title="Сменить тему">
          <svg class="icon-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="12" r="5"/>
            <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
          </svg>
          <svg class="icon-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        </button>
      </nav>
    </div>
  `;

  // Переключение темы
  document.getElementById('themeToggle').addEventListener('click', () => {
    document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  });

  // Переход в ЛК (с проверкой сессии)
  window.goToProfile = async function(e) {
    if (e) e.preventDefault();
    try {
      const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
      const supabase = createClient(
        'https://drumwcypxzwmwmtozrhd.supabase.co',
        'sb_publishable_LUAvDl9YpoCe6ordyuPttQ_tVLal6QY'
      );
      const { data: { session } } = await supabase.auth.getSession();
      window.location.href = session ? 'profile.html' : 'login.html';
    } catch (err) {
      console.error(err);
      window.location.href = 'login.html';
    }
  };
})();