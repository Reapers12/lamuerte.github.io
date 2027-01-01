// Isolated browser regression and performance comparison. No live backend calls.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { performance } = require('node:perf_hooks');

const roots = { before: path.resolve(process.argv[2]), after: path.resolve(process.argv[3] || '.') };
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    const root = roots[parts.shift()];
    if (!root) { res.writeHead(404); res.end(); return; }
    const file = path.resolve(root, ...parts);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    const content = await fs.readFile(file);
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream','Cache-Control':'no-store'});
    res.end(content);
  } catch { res.writeHead(404); res.end(); }
});
const median = values => values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
async function sample(browser, origin, version, viewport, verify) {
  const context = await browser.newContext({viewport, isMobile:viewport.width < 600, hasTouch:viewport.width < 600, serviceWorkers:'block'});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  // Local checkout only: no API, CDN, notifications, or production mutation.
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const start = performance.now();
  try {
    await page.goto(origin+'/'+version+'/tables.html', {waitUntil:'load', timeout:30000});
    await page.waitForFunction(()=>typeof window.filterRecipes==='function' && document.querySelectorAll('#tablesContainer > .accordion').length===11);
    const initial = await page.evaluate(()=>({
      rows:document.querySelectorAll('#tablesContainer .cook-table tbody tr[data-name]').length,
      cards:document.querySelectorAll('#tablesContainer .recipe-card[data-name]').length,
      dom:document.querySelectorAll('*').length,
      domContentLoadedMs:Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd)
    }));
    const elapsedMs = Math.round(performance.now()-start);
    if (verify) {
      assert.equal(initial.rows, version==='after'?0:72, 'initial desktop recipe rows');
      assert.equal(initial.cards, version==='after'?0:72, 'initial mobile recipe cards');
      // Use the site's real event handlers, including the collapsed category.
      const first = page.locator('#tablesContainer > .accordion').nth(1);
      await first.locator('.accordion-header').click();
      assert.equal(await first.locator('tr[data-name]').count(),9,'first category');
      const recipe = first.locator('tr[data-name]').first();
      const id = await recipe.getAttribute('id');
      const craft = await page.evaluate(rowId=>{
        window.updateCraftQuantity(rowId,2);
        return [document.getElementById('craft-'+rowId).textContent,document.getElementById('mob-craft-'+rowId).textContent];
      },id);
      assert.equal(craft[0],craft[1],'mobile and desktop portion sync');
      assert.match(craft[0],/6/,'doubled portion');
      await first.locator('.accordion-header').click();
      await first.locator('.accordion-header').click();
      assert.equal(await first.locator('tr[data-name]').count(),9,'reopen retains recipes');
      const count = await page.evaluate(()=>window.filterRecipes('картофель'));
      assert.ok(count>0,'search returns results');
      assert.equal(await page.evaluate(()=>window.filterRecipes('')),72,'all recipes searchable');
      if(version==='after'){
        // Guest timers stay hidden; invoke the actual gear handler without auth.
        await page.waitForSelector('#lm-ac-duration-dialog',{state:'attached'});
        await page.evaluate(()=>document.querySelector('#lm-activity-cooldowns [data-config-timer="courier"]').click());
        const dialog=page.locator('#lm-ac-duration-dialog');
        await dialog.waitFor({state:'visible'});
        const rect=await dialog.boundingBox();
        assert.ok(rect && rect.height>100 && rect.width<=viewport.width,'timer dialog has usable size');
        await dialog.locator('.lm-ac-dialog-cancel').click();
        assert.equal(await dialog.evaluate(el=>el.open),false,'timer dialog closes');
      }
    }
    return {...initial, elapsedMs, errors};
  } finally { await context.close(); }
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const results=[];
    for(const viewport of [{width:1366,height:900},{width:390,height:844}]){
      for(const version of ['before','after']){
        const samples=[];
        for(let i=0;i<3;i++) samples.push(await sample(browser,origin,version,viewport,i===0));
        results.push({viewport:viewport.width,version,initialRows:samples[0].rows,initialCards:samples[0].cards,dom:samples[0].dom,medianLoadMs:median(samples.map(x=>x.elapsedMs)),medianDomContentLoadedMs:median(samples.map(x=>x.domContentLoadedMs)),pageErrors:[...new Set(samples.flatMap(x=>x.errors))]});
      }
    }
    console.log(JSON.stringify({scope:'offline chromium, external requests blocked, 3 cold loads per case',results},null,2));
    await fs.writeFile('veritas-performance-results.json',JSON.stringify({results},null,2));
    console.log('PASS: recipe rendering, reopening, quantity sync, search and timer dialog');
  } finally {await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1});
