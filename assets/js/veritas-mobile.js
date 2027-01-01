/* VERITAS mobile menu v3: isolated dialog, independent of header styles. */
(() => {
  function init() {
    const header = document.querySelector('body > header.lm-unified-header');
    const nav = header?.querySelector('.nav-container');
    if (!header || !nav || header.dataset.veritasMobileNav === '3') return;
    header.dataset.veritasMobileNav = '3';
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
    host.style.cssText = 'position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important;display:block!important;';
    const shadow = host.attachShadow({mode:'open'});
    shadow.innerHTML = `
      <style>
        :host {font-family:Overpass,system-ui,sans-serif;color:#e4edff}
        dialog {box-sizing:border-box;position:fixed;inset:0;width:min(460px,calc(100% - 24px));height:max-content;
          max-height:calc(100dvh - 24px);margin:auto;padding:16px;border:1px solid #385986;border-radius:16px;
          color:#e4edff;background:#121b2a;box-shadow:0 12px 50px #0009;overflow:auto;pointer-events:auto;
          font:inherit}
        dialog:not([open]) {display:none}
        dialog::backdrop {background:rgba(3,8,16,.68)}
        .heading {display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
        .heading strong {font-size:16px;letter-spacing:1px;color:#92b9ff}
        .links {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
        button {box-sizing:border-box;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
        .close {width:40px;height:40px;flex:none;border:1px solid #385986;border-radius:10px;background:#1a2b44;color:#b9d5ff;font-size:24px}
        .link {display:flex;align-items:center;justify-content:center;text-align:center;min-height:54px;width:100%;padding:10px 7px;
          border:1px solid #304765;border-radius:10px;background:#1a2940;color:#e4edff;font-size:14px;line-height:1.35;
          overflow-wrap:anywhere}
        .link.active {background:#294d7d;border-color:#659ce6;color:#fff}
        .link:focus-visible,.close:focus-visible {outline:2px solid #92b9ff;outline-offset:2px}
        .fallback-shade {position:fixed;inset:0;background:#030810b3;pointer-events:auto}
        .fallback-shade[hidden] {display:none}
      </style>
      <div class="fallback-shade" hidden></div>
      <dialog aria-label="Меню VERITAS">
        <div class="heading"><strong>МЕНЮ VERITAS</strong><button type="button" class="close" aria-label="Закрыть меню">×</button></div>
        <div class="links"></div>
      </dialog>
    `;
    document.body.append(host);
    const dialog = shadow.querySelector('dialog');
    const links = shadow.querySelector('.links');
    const shade = shadow.querySelector('.fallback-shade');
    const closeButton = shadow.querySelector('.close');
    const previousDisplay = nav.style.getPropertyValue('display');
    const previousPriority = nav.style.getPropertyPriority('display');
    let isOpen = false;
    function setButton(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? '×' : '☰';
      header.classList.remove('lm-mobile-open');
    }
    function finishClose() {
      isOpen = false;
      shade.hidden = true;
      setButton(false);
    }
    function close() {
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      finishClose();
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
      try {
        if (typeof dialog.showModal !== 'function') throw new Error('dialog fallback');
        dialog.showModal();
      } catch (_) {
        shade.hidden = false;
        dialog.setAttribute('open','');
      }
      isOpen = true;
      setButton(true);
      closeButton.focus();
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
    shade.addEventListener('click', close);
    dialog.addEventListener('close', finishClose);
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    });
    document.addEventListener('keydown', e => { if (isOpen && e.key === 'Escape') close(); });
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else mq.addListener(sync);
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
