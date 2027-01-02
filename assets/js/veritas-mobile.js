/* VERITAS mobile menu v4: explicit fixed overlay dimensions for Android WebView. */
(() => {
  function init() {
    const header = document.querySelector('body > header.lm-unified-header');
    const nav = header?.querySelector('.nav-container');
    if (!header || !nav || header.dataset.veritasMobileNav === '5') return;
    header.dataset.veritasMobileNav = '5';
    const mq = window.matchMedia('(max-width: 900px)');
    let toggle = header.querySelector('#lm-mobile-menu-toggle');
    if (!toggle) {
      toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.id = 'lm-mobile-menu-toggle';
      header.append(toggle);
    }
    toggle.removeAttribute('onclick');
    toggle.onclick = null;
    toggle.setAttribute('aria-label', 'Меню навигации');
    toggle.setAttribute('aria-haspopup', 'dialog');
    toggle.setAttribute('aria-controls', 'veritas-mobile-menu-host');
    const host = document.createElement('div');
    host.id = 'veritas-mobile-menu-host';
    host.style.cssText = 'position:fixed!important;inset:auto!important;top:0!important;left:0!important;width:100vw!important;height:100vh!important;z-index:2147483647!important;pointer-events:auto!important;display:none!important;margin:0!important;padding:0!important;';
    const shadow = host.attachShadow({mode:'open'});
    shadow.innerHTML = `
      <style>
        :host {font-family:Overpass,system-ui,sans-serif;color:#e4edff}
        .overlay {box-sizing:border-box;position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
          padding:12px;background:rgba(3,8,16,.68);pointer-events:auto}
        .panel {box-sizing:border-box;position:relative;display:flex;flex-direction:column;flex:0 0 auto;
          width:100%;max-width:460px;min-height:0;margin:0;padding:16px;border:1px solid #385986;border-radius:16px;
          color:#e4edff;background:#121b2a;box-shadow:0 12px 50px #0009;overflow:hidden;font:inherit}
        .heading {display:flex;flex:0 0 40px;height:40px;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
        .heading strong {font-size:16px;letter-spacing:1px;color:#92b9ff}
        .links {display:grid;flex:1 1 auto;min-height:0;grid-template-columns:repeat(2,minmax(0,1fr));
          grid-auto-rows:minmax(54px,auto);align-content:start;gap:8px;overflow-y:auto;overscroll-behavior:contain}
        button {box-sizing:border-box;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
        .close {width:40px;height:40px;flex:none;border:1px solid #385986;border-radius:10px;background:#1a2b44;color:#b9d5ff;font-size:24px}
        .link {display:flex;align-items:center;justify-content:center;text-align:center;min-height:54px;width:100%;padding:10px 7px;
          border:1px solid #304765;border-radius:10px;background:#1a2940;color:#e4edff;font-size:14px;line-height:1.35;
          overflow-wrap:anywhere}
        .link.active {background:#294d7d;border-color:#659ce6;color:#fff}
        .link:focus-visible,.close:focus-visible {outline:2px solid #92b9ff;outline-offset:2px}

      </style>
      <div class="overlay">
        <section class="panel" role="dialog" aria-modal="true" aria-label="Меню VERITAS">
          <div class="heading"><strong>МЕНЮ VERITAS</strong><button type="button" class="close" aria-label="Закрыть меню">×</button></div>
          <div class="links"></div>
        </section>
      </div>
    `;
    document.body.append(host);
    const panel = shadow.querySelector('.panel');
    const links = shadow.querySelector('.links');
    const overlay = shadow.querySelector('.overlay');
    const closeButton = shadow.querySelector('.close');
    const previousDisplay = nav.style.getPropertyValue('display');
    const previousPriority = nav.style.getPropertyPriority('display');
    let isOpen = false;
    function setButton(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '×' : '☰';
      header.classList.remove('lm-mobile-open');
    }
    function close() {
      const wasOpen = isOpen;
      isOpen = false;
      host.style.setProperty('display','none','important');
      setButton(false);
      if (wasOpen) { document.documentElement.classList.remove('veritas-mobile-overlay-open'); toggle.focus({preventScroll:true}); }
    }
    function resizePanel() {
      const rows = Math.ceil(links.children.length / 2);
      const desired = 34 + 40 + 14 + rows * 64 + Math.max(0, rows - 1) * 8;
      const vv = window.visualViewport;
      const width = Math.max(1, Math.min(window.innerWidth, vv?.width || window.innerWidth));
      const height = Math.max(1, Math.min(window.innerHeight, vv?.height || window.innerHeight));
      host.style.setProperty('top', (vv?.offsetTop || 0)+'px','important');
      host.style.setProperty('left', (vv?.offsetLeft || 0)+'px','important');
      host.style.setProperty('width', width+'px','important');
      host.style.setProperty('height', height+'px','important');
      const available = Math.max(1, Math.floor(height - 24));
      panel.style.height = Math.min(desired, available) + 'px';
    }
    function visibleLink(a) {
      for (let e = a; e && e !== nav; e = e.parentElement) {
        if (e.hidden || e.getAttribute('aria-hidden') === 'true' || e.style.display === 'none' ||
            getComputedStyle(e).display === 'none' || getComputedStyle(e).visibility === 'hidden') return false;
      }
      return true;
    }
    function open() {
      if (!mq.matches) return;
      links.replaceChildren();
      for (const original of nav.querySelectorAll('a')) {
        if (!visibleLink(original)) continue;
        const label = original.textContent.trim().replace(/\s+/g,' ');
        if (!label) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'link' + (original.classList.contains('active') ? ' active' : '');
        button.textContent = label;
        if (original.classList.contains('active')) button.setAttribute('aria-current','page');
        button.addEventListener('click', () => { close(); original.click(); });
        links.append(button);
      }
      if (!links.children.length) return;
      resizePanel();
      host.style.setProperty('display','block','important');
      isOpen = true;
      document.documentElement.classList.add('veritas-mobile-overlay-open');
      resizePanel();
      setButton(true);
      closeButton.focus({preventScroll:true});
    }
    function sync() {
      close();
      if (mq.matches) nav.style.setProperty('display','none','important');
      else if (previousDisplay) nav.style.setProperty('display',previousDisplay,previousPriority);
      else nav.style.removeProperty('display');
    }
    toggle.addEventListener('click', e => {
      if (!mq.matches) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (isOpen) close(); else open();
    }, true);
    closeButton.addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    const updateViewport = () => { if (isOpen) resizePanel(); };
    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    document.addEventListener('keydown', e => {
      if (!isOpen) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'Tab') {
        const items = [closeButton, ...links.querySelectorAll('button')];
        const focused = shadow.activeElement;
        if (e.shiftKey && focused === items[0]) { e.preventDefault(); items.at(-1).focus(); }
        else if (!e.shiftKey && focused === items.at(-1)) { e.preventDefault(); items[0].focus(); }
      }
    });
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else mq.addListener(sync);
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
