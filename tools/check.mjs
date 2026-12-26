// Opens the site in Chrome, walks it, reports errors and saves screenshots. Nothing here is part of the site.
//
//   node tools/check.mjs                        every section, 1557x771
//   node tools/check.mjs --phone                every section, 390x844 with touch
//   node tools/check.mjs --single               the same walk on cold-iron.html, opened from disk
//   node tools/check.mjs --size 1280x700 "name::scroll" "name::scroll::code"
//
// scroll is an expression using H (screen height), Y (section positions, see layout() in js/main.js) and S (the scroller).
// code runs there after 1.5 s of simulated time and can use c (window.coldIron), P() and step(n).
// Example, six blows on the ring:  "hit::0::for(let k=0;k<6;k++){P('pointermove',W*.66,H*.32);P('pointerdown',W*.66,H*.32);step(1);P('pointerup',W*.66,H*.32);step(14)}"
//
// Needs Playwright: install it outside this folder (npm i playwright) and set PLAYWRIGHT to that node_modules/playwright.
// CHROME sets the browser's path. OUT sets where the pictures go.
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const load = () => { for (const p of [process.env.PLAYWRIGHT, 'playwright', '/opt/npm-tools/node_modules/playwright']) try { if (p) return require(p); } catch {} throw new Error('Playwright was not found; see the top of tools/check.mjs'); };
const { chromium } = load();

const args = process.argv.slice(2), has = (f) => { const i = args.indexOf(f); if (i >= 0) args.splice(i, 1); return i >= 0; };
const phone = has('--phone'), single = has('--single'), si = args.indexOf('--size'), size = si >= 0 ? args.splice(si, 2)[1] : phone ? '390x844' : '1557x771';
const [width, height] = size.split('x').map(Number), out = process.env.OUT || path.join(os.tmpdir(), 'cold-iron-shots'); mkdirSync(out, { recursive: true });
const shots = args.length ? args : ['hero::0', 'broken::Y.broken+0.15*H', 'wander::Y.wander+0.02*H', ...[0, 1, 2, 3, 4, 5].map((i) => `region${i}::Y.reg[${i}]`),
  'become::Y.become+0.02*H', 'harp::Y.hh+0.35*H', 'die::Y.die+0.02*H', 'drum::Y.dh+0.4*H', 'mend::Y.mh+0.3*H', 'again::Y.again+0.02*H', 'end::Y.end'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer(async (q, r) => {
  const file = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/\/$/, '/index.html'));
  try { const b = await readFile(file); r.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(b); } catch { r.writeHead(404); r.end(); }
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));

const chrome = [process.env.CHROME, '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone }); let problems = 0;
const bad = (...m) => { problems++; console.log('PROBLEM', ...m); };
page.on('pageerror', (e) => bad(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) bad(m.text().slice(0, 600)); });

// #test stops the page from running by itself: time only moves when frame() is called, so a slow machine sees the same picture
await page.goto((single ? pathToFileURL(path.join(ROOT, 'cold-iron.html')).href : `http://127.0.0.1:${server.address().port}/`) + '#test');
await page.waitForFunction('window.ready===true', null, { timeout: 90000 });
for (const s of shots) {
  const [name, scroll, ...rest] = s.split('::');
  const r = await page.evaluate(async ([scroll, code]) => {
    const c = window.coldIron, Y = c.Y, S = c.scroll, H = innerHeight, W = innerWidth, step = (n) => { for (let i = 0; i < n; i++) c.frame(1 / 60, false); };
    const P = (type, x, y) => (document.elementFromPoint(x, y) || document.body).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    S.set(eval(scroll)); step(code ? 90 : 240); const said = code ? await eval(code) : undefined; c.frame(1 / 60); return { gl: c.stage.gl.getError(), y: Math.round(S.y), said };
  }, [scroll, rest.join('::')]).catch((e) => ({ error: e.message.slice(0, 400) }));
  if (r.error || r.gl) bad(name, JSON.stringify(r));
  await page.screenshot({ path: path.join(out, `${single ? 'one-' : ''}${phone ? 'phone-' : ''}${name}.png`) }); console.log(name, JSON.stringify(r));
}
console.log(problems ? `${problems} problem(s)` : 'no problems', '- pictures in', out);
await browser.close(); server.close(); process.exitCode = problems ? 1 : 0;
