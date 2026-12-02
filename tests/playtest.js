// Automated playthrough. Desktop: plays the 10-step slice (starter, gate, wild battle, capture, party,
// healing, rival, evolution, save) then reloads and continues. Phone: touch controls, menus and the Dex.
// Screenshots go to tests/shots/. Exits non-zero if any check fails.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const { start } = require('./serve');
const OUT = path.join(__dirname, 'shots'); fs.mkdirSync(OUT, { recursive: true });
const SLICE = path.join(__dirname, 'slice.browser.js');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const results = [];
const note = line => { results.push(line); console.log(line); };

async function ready(page) { await page.waitForFunction('window.__ready === true', null, { timeout: 240000 }); }

async function desktop(browser, base) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base); await ready(page);
  await page.screenshot({ path: path.join(OUT, 'desktop-title.png') });
  await page.addScriptTag({ path: SLICE });
  const shooter = setInterval(() => page.screenshot({ path: path.join(OUT, 'desktop-latest.png') }).catch(() => {}), 8000);
  const slice = await page.evaluate('runSlice()'); clearInterval(shooter);
  slice.split('\n').forEach(note);
  await page.screenshot({ path: path.join(OUT, 'desktop-after-slice.png') });
  await page.reload(); await ready(page); await page.addScriptTag({ path: SLICE });
  note(await page.evaluate('runContinue()'));
  await page.screenshot({ path: path.join(OUT, 'desktop-continue.png') });
  note((errors.length ? 'FAIL ' : 'PASS ') + `desktop page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
  await ctx.close();
}

async function phone(browser, base) {
  const { defaultBrowserType, ...iphone } = devices['iPhone 13'];
  const ctx = await browser.newContext(iphone);
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(base); await ready(page);
  await page.screenshot({ path: path.join(OUT, 'phone-title.png') });
  await page.tap('#t-new');
  await page.waitForFunction(() => window.__dq.mode === 'play', null, { timeout: 60000 });
  // advance the intro by tapping the dialog
  for (let i = 0; i < 40 && await page.evaluate(() => !document.querySelector('#dialog').classList.contains('hidden')); i++) { await page.tap('#dialog'); await page.waitForTimeout(250); }
  const touchUI = await page.evaluate(() => (() => { const z = document.querySelector('#stick-zone'); return !!z && getComputedStyle(z).display !== 'none' && z.getBoundingClientRect().width > 0; })());
  note((touchUI ? 'PASS ' : 'FAIL ') + 'phone shows the touch stick');
  // drag the stick up and check the explorer moves
  const z0 = await page.evaluate(() => window.__dq.player.position.z);
  const box = await page.locator('#stick-zone').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', cx, cy); await touch('touchMove', cx, cy - 20); await touch('touchMove', cx, cy - 50);
  await page.waitForTimeout(2500); await touch('touchEnd');
  const z1 = await page.evaluate(() => window.__dq.player.position.z);
  note((z1 < z0 - 0.2 ? 'PASS ' : 'FAIL ') + `touch stick moves the explorer (z ${z0.toFixed(2)} -> ${z1.toFixed(2)})`);
  await page.screenshot({ path: path.join(OUT, 'phone-overworld.png') });
  await page.tap('#b-dex'); await page.waitForTimeout(1500);
  const dexOpen = await page.evaluate(() => !!document.querySelector('.dexdev') && !document.querySelector('#modal').classList.contains('hidden'));
  note((dexOpen ? 'PASS ' : 'FAIL ') + 'Doopie Dex opens from the ◉ button');
  await page.screenshot({ path: path.join(OUT, 'phone-dex.png') });
  note((errors.length ? 'FAIL ' : 'PASS ') + `phone page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
  await ctx.close();
}

(async () => {
  const server = await start(0); const base = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch({ args: ARGS, executablePath: process.env.CHROME_PATH || undefined });
  try { if (process.env.ONLY !== 'phone') await desktop(browser, base); if (process.env.ONLY !== 'desktop') await phone(browser, base); }
  catch (e) { note('ERROR ' + e.message); }
  await browser.close(); server.close();
  const checks = results.filter(r => !r.startsWith('INFO'));
  const bad = checks.filter(r => !r.startsWith('PASS'));
  console.log(`\n${checks.length - bad.length}/${checks.length} checks passed. Screenshots in tests/shots/.`);
  process.exit(bad.length ? 1 : 0);
})();
