/* VERITAS mobile navigation: independent of legacy desktop header geometry. */
(() => {
  function init() {
    const h = document.querySelector('body > header.lm-unified-header');
    const n = h?.querySelector('.nav-container');
    if (!h || !n || h.dataset.veritasMobileNav === '2') return;
    h.dataset.veritasMobileNav = '2';
    const mq = window.matchMedia('(max-width: 900px)');
    let b = h.querySelector('#lm-mobile-menu-toggle');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.id = 'lm-mobile-menu-toggle';
      h.append(b);
    }
    // Existing pages have an inline click handler. Use only one controller.
    b.removeAttribute('onclick');
    b.onclick = null;
    b.setAttribute('aria-label', 'Меню навигации');
    n.id = n.id || 'lm-mobile-navigation';
    b.setAttribute('aria-controls', n.id);
    const style = document.createElement('style');
    style.id = 'veritas-mobile-nav-v2';
    style.textContent = `
      @media (max-width: 900px) {
        html body > header.lm-unified-header.lm-unified-header.lm-unified-header[data-veritas-mobile-nav="2"] {
          display:grid!important;
          grid-template-columns:minmax(0,1fr) repeat(3,auto)!important;
          grid-template-rows:auto!important;
          grid-auto-rows:auto!important;
          align-content:start!important; align-items:center!important;
          justify-content:stretch!important; justify-items:stretch!important;
          flex:0 0 auto!important;
          box-sizing:border-box!important; width:100%!important;
          height:auto!important; min-height:56px!important; max-height:none!important;
          overflow:visible!important; gap:6px!important; padding:6px 10px!important;
        }
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > .logo.logo.logo {
          grid-column:1!important; grid-row:1!important;
          width:auto!important; min-width:0!important; max-width:100%!important;
          margin:0!important; padding:0!important; align-self:center!important;
        }
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > #notificationWrap,
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > .theme-btn.theme-btn.theme-btn,
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > #lm-mobile-menu-toggle {
          grid-row:1!important; position:relative!important; inset:auto!important; transform:none!important;
          align-self:center!important; justify-self:end!important; margin:0!important;
        }
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > #notificationWrap {grid-column:2!important;}
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > .theme-btn.theme-btn.theme-btn {grid-column:3!important;}
        html body > header.lm-unified-header[data-veritas-mobile-nav="2"] > #lm-mobile-menu-toggle {
          grid-column:4!important; display:grid!important; place-items:center!important;
          width:36px!important; height:36px!important; min-width:36px!important; min-height:36px!important;
          padding:0!important; border:1px solid #42669a; border-radius:8px;
          color:#93c5fd; background:#111e35; font-size:22px; cursor:pointer;
        }
        html body > header.lm-unified-header.lm-unified-header[data-veritas-mobile-nav="2"] > .nav-container.nav-container {
          display:none!important;
        }
        html body > header.lm-unified-header.lm-unified-header.lm-mobile-open[data-veritas-mobile-nav="2"] > .nav-container.nav-container {
          display:grid!important; grid-column:1/-1!important; grid-row:2!important;
          grid-template-columns:repeat(2,minmax(0,1fr))!important;
          grid-template-rows:none!important; grid-auto-rows:minmax(44px,auto)!important;
          align-items:stretch!important; justify-items:stretch!important;
          align-content:start!important; justify-content:stretch!important; align-self:stretch!important;
          position:static!important; inset:auto!important; transform:none!important;
          opacity:1!important; visibility:visible!important;
          box-sizing:border-box!important; width:100%!important; max-width:100%!important; min-width:0!important;
          height:auto!important; min-height:0!important; max-height:60vh!important;
          overflow:auto!important; margin:0!important; padding:4px 0!important; gap:6px!important;
        }
        html body > header.lm-unified-header.lm-mobile-open[data-veritas-mobile-nav="2"] > .nav-container.nav-container .nav-row,
        html body > header.lm-unified-header.lm-mobile-open[data-veritas-mobile-nav="2"] > .nav-container.nav-container nav {
          display:contents!important;
        }
        html body > header.lm-unified-header.lm-mobile-open[data-veritas-mobile-nav="2"] > .nav-container.nav-container a {
          box-sizing:border-box!important; width:100%!important; min-width:0!important; max-width:100%!important;
          min-height:44px!important; height:auto!important; max-height:none!important;
          margin:0!important; padding:8px 5px!important; white-space:normal!important;
          font-size:13px!important; line-height:1.3!important; text-align:center!important;
          align-items:center!important; justify-content:center!important; position:relative!important;
          inset:auto!important; transform:none!important;
        }
      }
    `;
    document.head.append(style);
    function set(open) {
      h.classList.toggle('lm-mobile-open', open && mq.matches);
      const expanded = h.classList.contains('lm-mobile-open');
      b.setAttribute('aria-expanded', String(expanded));
      b.textContent = expanded ? '×' : '☰';
    }
    set(false);
    b.addEventListener('click', e => {
      e.preventDefault();
      set(!h.classList.contains('lm-mobile-open'));
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
    document.addEventListener('click', e => { if (!h.contains(e.target)) set(false); });
    n.addEventListener('click', e => { if (e.target.closest('a')) set(false); });
    mq.addEventListener('change', () => set(false));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
