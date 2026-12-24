/* La Muerte — плавные переходы между внутренними страницами */
(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Плавное появление при открытии страницы.
  if (!reduceMotion) {
    root.classList.add('lm-page-enter');
    window.addEventListener('pageshow', () => {
      root.classList.remove('lm-page-leaving');
      root.classList.add('lm-page-enter');
    });
  }

  // Перехватываем только обычные переходы на страницы этого же сайта.
  document.addEventListener('click', (event) => {
    if (reduceMotion || event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.shiftKey || event.altKey) return;

    const link = event.target.closest('a[href]');
    if (!link) return;

    // Не вмешиваемся в действия с собственной логикой, загрузки и новые вкладки.
    if (link.hasAttribute('download') ||
        link.target && link.target !== '_self' ||
        link.hasAttribute('onclick') ||
        link.getAttribute('href').startsWith('#') ||
        link.getAttribute('href').startsWith('javascript:')) return;

    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin) return;

    // Не анимируем переход на ту же страницу только ради изменения hash.
    if (destination.pathname === window.location.pathname &&
        destination.search === window.location.search) return;

    event.preventDefault();
    root.classList.remove('lm-page-enter');
    root.classList.add('lm-page-leaving');

    // Запасной переход гарантирует навигацию даже при отключённой анимации CSS.
    window.setTimeout(() => {
      window.location.href = destination.href;
    }, 220);
  }, true);
})();
