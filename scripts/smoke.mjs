// Smoke tests for src/index.html using headless Edge/Chrome over CDP.
// No npm dependencies: run `node scripts/smoke.mjs`.
// Requires a local Chromium browser and internet for Leaflet CDN/tiles.
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, extname, join } from "node:path";
import { spawn } from "node:child_process";

const ROOT = resolve(import.meta.dirname, "..");
const SRC = resolve(ROOT, "src");
const EDGE_CANDIDATES = [
  process.env.TRIPMAPS_EDGE,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].filter(Boolean);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json",
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
export const assert = (cond, label) => {
  results.push({ ok: !!cond, label });
  console.log(`${cond ? "PASS" : "FAIL"} ${label}`);
  if (!cond) process.exitCode = 1;
};

function browserPath() {
  const found = EDGE_CANDIDATES.find((p) => existsSync(p));
  if (!found) throw new Error("No Edge/Chromium found. Set TRIPMAPS_EDGE.");
  return found;
}

async function startServer() {
  const server = createServer((req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const rel = decodeURIComponent(url.pathname) === "/" ? "index.html" : decodeURIComponent(url.pathname).slice(1);
    const file = resolve(SRC, rel);
    if (!file.startsWith(SRC) || !existsSync(file)) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, port: server.address().port };
}

export async function withBrowser(fn, { width = 1280, height = 900 } = {}) {
  const { server, port } = await startServer();
  const base = `http://127.0.0.1:${port}`;
  const profile = mkdtempSync(join(tmpdir(), "nltrip-edge-"));
  const debugPort = 9300 + Math.floor(Math.random() * 500);
  const child = spawn(browserPath(), [
    "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
    `--window-size=${width},${height}`, "--remote-debugging-port=" + debugPort,
    `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });

  let ws;
  for (let i = 0; i < 80 && !ws; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
      const target = list.find((t) => t.type === "page");
      if (target) {
        ws = new WebSocket(target.webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
      }
    } catch { /* browser starting */ }
    if (!ws) await sleep(250);
  }
  if (!ws) {
    child.kill();
    server.close();
    throw new Error("headless browser did not expose a DevTools target");
  }

  let seq = 0;
  const pending = new Map();
  const exceptions = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === "Runtime.exceptionThrown") {
      const d = msg.params?.exceptionDetails;
      exceptions.push(d?.exception?.description || d?.text || "exception");
    }
  };
  const send = (method, params = {}) =>
    new Promise((res) => { const id = ++seq; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); });

  await send("Page.enable");
  await send("Runtime.enable");

  const api = {
    base, exceptions, send,
    async navigate(path = "/") {
      exceptions.length = 0;
      await send("Page.navigate", { url: `${base}${path}` });
      await this.waitFor("document.readyState === 'complete'", 15000);
    },
    async evalJs(expression) {
      const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) throw new Error(`eval failed: ${expression}`);
      return r.result?.result?.value;
    },
    async click(selector) {
      return this.evalJs(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    },
    async waitFor(expression, timeoutMs = 5000) {
      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        try { if (await this.evalJs(expression)) return true; } catch { /* page mid-navigation */ }
        await sleep(100);
      }
      return false;
    },
    async blockUrls(patterns) {
      await send("Network.enable");
      await send("Network.setBlockedURLs", { urls: patterns });
    },
    async unblockUrls() { await send("Network.setBlockedURLs", { urls: [] }); },
    async setViewport(w, h, isMobile = false, deviceScaleFactor = 1) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor, mobile: isMobile });
    },
    async clearViewport() { await send("Emulation.clearDeviceMetricsOverride"); },
    sleep,
  };

  try {
    await fn(api);
  } finally {
    try { ws.close(); } catch { /* closed */ }
    child.kill();
    server.close();
  }
}

async function openMarker(b, selector, placeId) {
  await b.evalJs(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  return b.waitFor(`!!document.querySelector('.leaflet-popup .pop[data-place="${placeId}"]')`, 5000);
}

async function testMap(b) {
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 12000), "map: 6 markers render");
  assert((await b.evalJs("document.title")).includes("Netherlands"), "page: title mentions Netherlands");
  assert((await b.evalJs("document.getElementById('title')?.textContent || ''")).includes("Netherlands"), "top bar: title pill shows Netherlands");
  const dates = await b.evalJs("document.getElementById('dates')?.textContent || ''");
  assert(dates.includes("6–15 Sep 2027") && dates.includes("9 nights"), "top bar: dates pill shows 6–15 Sep 2027 and 9 nights");
  const totalPill = await b.evalJs("document.getElementById('total-pill')?.textContent || ''");
  assert(totalPill.includes("$2,926") && totalPill.includes("student"), `top bar: total pill shows $2,926 / student by default in English (got "${totalPill.trim()}")`);
  assert((await b.evalJs("!!document.getElementById('cur-vnd') || !!document.getElementById('cur-usd') || !!document.querySelector('.currency-switch')")) === false, "top bar: currency toggle is removed; currency follows language");
  const logoEn = JSON.parse(await b.evalJs("JSON.stringify((() => { const p = document.querySelector('.logo-pill'); const i = document.getElementById('site-logo'); if (!p || !i) return null; const r = p.getBoundingClientRect(); return {src: i.getAttribute('src'), loaded: i.complete && i.naturalWidth > 0, left: r.left, right: r.right, top: r.top, w: r.width, h: r.height, innerWidth: window.innerWidth}; })())"));
  assert(logoEn && logoEn.loaded && logoEn.src === "img/uebsite-logo-en.png" && logoEn.w > 60 && logoEn.h > 20, "logo: UEB-SITE logo loads in the top bar (English variant)");
  assert(logoEn.right >= logoEn.innerWidth - 30 && logoEn.left > logoEn.innerWidth / 2 && logoEn.top < 80, `logo: sits in the upper-right corner (right ${Math.round(logoEn.right)} of ${logoEn.innerWidth}, top ${Math.round(logoEn.top)})`);

  // Language switch: translates the whole map experience to Vietnamese
  assert((await b.evalJs("document.getElementById('lang-en')?.getAttribute('aria-pressed')")) === "true" && (await b.evalJs("document.getElementById('lang-vi')?.getAttribute('aria-pressed')")) === "false", "language switch: EN is selected by default");
  assert(await b.click("#lang-vi"), "language switch: VI button exists");
  assert(await b.waitFor("document.documentElement.lang === 'vi' && (document.getElementById('total-pill')?.textContent || '').includes('76.956.808 ₫')", 3000), "language switch: VI sets lang=vi and Vietnamese number formatting");
  assert(await b.waitFor("(() => { const i = document.getElementById('site-logo'); return i && i.getAttribute('src') === 'img/uebsite-logo-vi.png' && i.complete && i.naturalWidth > 0; })()", 3000), "logo: switches to the Vietnamese UEB-SITE lockup in VI mode");
  assert((await b.evalJs("document.getElementById('title')?.textContent")) === "Study Tour Hà Lan" && (await b.evalJs("document.title")).includes("Study Tour Hà Lan"), "language switch: page and top-bar title are translated");
  assert((await b.evalJs("document.getElementById('dates')?.textContent")) === "6–15 tháng 9, 2027 · 9 đêm tại The Hague", "language switch: dates line is translated");
  assert((await b.evalJs("document.getElementById('view-itin')?.textContent")) === "Hành trình" && (await b.evalJs("document.getElementById('view-budget')?.textContent")) === "Ngân sách" && (await b.evalJs("document.getElementById('view-about')?.textContent")) === "Về ISS", "language switch: view buttons become Hành trình / Ngân sách / Về ISS");
  const legendVi = await b.evalJs("document.querySelector('.legend')?.textContent || ''");
  assert(legendVi.includes("Cách đọc bản đồ") && legendVi.includes("Bắt buộc: The Hague, Amsterdam, Rotterdam") && legendVi.includes("Giá là ước tính"), "language switch: map legend is translated");
  assert(await openMarker(b, ".mk-leiden", "leiden"), "language switch: Leiden marker still opens after switching to VI");
  const leidenVi = await b.evalJs("document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')?.textContent || ''");
  assert(leidenVi.includes("TỰ CHỌN") && leidenVi.includes("NỬA NGÀY") && leidenVi.includes("Dự toán (ước tính)") && leidenVi.includes("Hoạt động") && leidenVi.includes("Cách di chuyển") && leidenVi.includes("Xem Ngày 8 →") && leidenVi.includes("277.340 ₫"), "language switch: city popup content is fully translated (badges, headings, estimate, button)");
  assert(!/What you'll do|Budgeted \(estimate\)|See Day 8/.test(leidenVi), "language switch: no English popup labels remain in VI");
  await b.evalJs("document.querySelector('.leaflet-popup-close-button')?.click()");
  await b.sleep(150);
  await b.click("#lang-en");
  assert(await b.waitFor("document.documentElement.lang === 'en' && (document.getElementById('view-itin')?.textContent || '') === 'Itinerary' && (document.getElementById('total-pill')?.textContent || '').includes('$2,926')", 3000), "language switch: switching back to EN restores English and USD currency");
  assert(await b.waitFor("(() => { const i = document.getElementById('site-logo'); return i && i.getAttribute('src') === 'img/uebsite-logo-en.png' && i.complete && i.naturalWidth > 0; })()", 3000), "logo: switches back to the English UEB-SITE lockup in EN mode");
  const legendEn = await b.evalJs("document.querySelector('.legend')?.textContent || ''");
  assert(legendEn.includes("How to read the map") && legendEn.includes("Mandatory: The Hague, Amsterdam, Rotterdam"), "language switch: legend returns to English");

  assert((await b.evalJs("document.querySelectorAll('#map .stop.base').length")) === 1, "map: one home marker");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.full').length")) === 3, "map: three full-day markers");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.half').length")) === 1, "map: one half-day marker");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.airport').length")) === 1, "map: one airport marker");
  assert((await b.evalJs("document.querySelectorAll('.mk-the-hague, .mk-amsterdam, .mk-rotterdam, .mk-leiden, .mk-utrecht, .mk-schiphol').length")) === 6, "map: all six place markers carry data selection classes");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.optional').length")) === 2 && (await b.evalJs("!!document.querySelector('.mk-leiden .stop.optional') && !!document.querySelector('.mk-utrecht .stop.optional')")), "map: Leiden and Utrecht markers are green optional");
  assert((await b.evalJs("!!document.querySelector('.mk-amsterdam .stop.optional') || !!document.querySelector('.mk-rotterdam .stop.optional') || !!document.querySelector('.mk-the-hague .stop.optional')")) === false, "map: The Hague, Amsterdam and Rotterdam are not marked optional");

  const paths = await b.evalJs("document.querySelectorAll('path.leaflet-interactive').length");
  assert(paths === 5, `map: 5 rail routes drawn (got ${paths})`);
  const dashed = await b.evalJs("[...document.querySelectorAll('path.leaflet-interactive')].filter(p => p.getAttribute('stroke-dasharray') === '8 7' || p.getAttribute('stroke-dasharray') === '8 8').length");
  assert(dashed === 4, `map: 4 dashed day-trip routes (got ${dashed})`);
  const dotted = await b.evalJs("[...document.querySelectorAll('path.leaflet-interactive')].filter(p => p.getAttribute('stroke-dasharray') === '2 9').length");
  assert(dotted === 1, `map: 1 dotted airport route (got ${dotted})`);
  const strokes = await b.evalJs("[...new Set([...document.querySelectorAll('path.leaflet-interactive')].map(p => p.getAttribute('stroke')))]");
  assert(strokes.includes("#d6336c") && strokes.includes("#2f9e44") && strokes.includes("#7048e8"), `map: mandatory routes are red, optional routes green and the airport route purple (${strokes.join(",")})`);
  const greenPaths = await b.evalJs("[...document.querySelectorAll('path.leaflet-interactive')].filter(p => p.getAttribute('stroke') === '#2f9e44').length");
  assert(greenPaths === 2, `map: exactly the Leiden and Utrecht routes are green (got ${greenPaths})`);

  const layers = await b.evalJs("!!document.querySelector('.leaflet-control-layers')");
  assert(layers === false, "map: floating layer switcher is removed");
  const tiles = await b.evalJs("[...document.querySelectorAll('.leaflet-tile-pane img')].map(i => i.src).join(' ')");
  assert(tiles.includes("rastertiles/voyager"), "map: Clean CARTO Voyager is the default (and only) base layer");
  assert((await b.evalJs("!!document.querySelector('.legend')")) === true, "map: legend is present");
  const legendText = await b.evalJs("document.querySelector('.legend')?.textContent || ''");
  assert(legendText.includes("Optional suggestion") && legendText.includes("Mandatory: The Hague, Amsterdam, Rotterdam") && legendText.includes("1 EUR = 28,300 ₫") && legendText.includes("1 USD = 26,300 ₫"), "legend: explains green optional suggestions and the VND FX rates");

  assert(await openMarker(b, ".mk-the-hague", "the-hague"), "popup: clicking The Hague opens its card");
  const popText = await b.evalJs("document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || ''");
  assert(popText.includes("BASE") && popText.includes("What you'll do") && popText.includes("Budgeted (estimate)") && popText.includes("$43"), "popup: The Hague card has badge, activities and $43 estimate in English");
  assert(popText.includes("$30") && popText.includes("not yet booked") && popText.includes("$270"), "popup: The Hague card explains the unbooked $270 bed allowance ($30/night)");
  const popSize = JSON.parse(await b.evalJs("JSON.stringify((() => { const c = document.querySelector('.leaflet-popup-content').getBoundingClientRect(); const car = document.querySelector('.leaflet-popup .car').getBoundingClientRect(); return {w: Math.round(c.width), h: Math.round(car.height)}; })())"));
  assert(popSize.w === 420 && popSize.h === 224, `popup: city window is 40% bigger than the old 300×160 (now ${popSize.w}×${popSize.h})`);
  const photosOk = await b.waitFor("[...document.querySelectorAll('.leaflet-popup .trk img')].length === 10 && [...document.querySelectorAll('.leaflet-popup .trk img')].every(i => i.complete && i.naturalWidth > 0)", 15000);
  assert(photosOk, "popup: ten The Hague photos load at local paths");
  assert((await b.evalJs("document.querySelector('.leaflet-popup .ct')?.textContent")) === "1/10", "carousel: starts at 1/10");
  await b.click(".leaflet-popup .nx");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .ct')?.textContent === '2/10'", 3000), "carousel: next arrow moves to 2/10");
  await b.evalJs("document.querySelector('.leaflet-popup .pv')?.click()");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .ct')?.textContent === '1/10'", 3000), "carousel: previous arrow returns to 1/10");

  // Language toggle live-updates an open city popup and its currency
  await b.click("#lang-vi");
  assert(await b.waitFor("(document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || '').includes('1.132.000 ₫') && (document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || '').includes('789.000 ₫')", 3000), "language switch: open popup re-renders in Vietnamese with VND amounts");
  await b.click("#lang-en");
  assert(await b.waitFor("(document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || '').includes('$43') && (document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || '').includes('$270')", 3000), "language switch: open popup returns to English with USD amounts");

  await b.evalJs("[...document.querySelectorAll('.leaflet-popup .trk img')].forEach(img => window.tripImgFail(img))");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .car .none')?.textContent === 'No picture yet'", 3000), "carousel: failed images fall back to No picture yet");

  assert(await openMarker(b, ".mk-amsterdam", "amsterdam"), "popup: clicking Amsterdam opens its card");
  assert(await b.waitFor("[...document.querySelectorAll('.leaflet-popup .trk img')].length === 10 && [...document.querySelectorAll('.leaflet-popup .trk img')].every(i => i.complete && i.naturalWidth > 0)", 15000), "popup: ten Amsterdam photos load at local paths");
  await b.click(".leaflet-popup-close-button");
  await b.sleep(150);
  assert(await openMarker(b, ".mk-rotterdam", "rotterdam"), "popup: clicking Rotterdam opens its card");
  assert(await b.waitFor("[...document.querySelectorAll('.leaflet-popup .trk img')].length === 10 && [...document.querySelectorAll('.leaflet-popup .trk img')].every(i => i.complete && i.naturalWidth > 0)", 15000), "popup: ten Rotterdam photos load at local paths");
  await b.click(".leaflet-popup-close-button");
  await b.sleep(150);

  assert(await openMarker(b, ".mk-leiden", "leiden"), "popup: clicking Leiden opens its card");
  const leidenText = await b.evalJs("document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')?.textContent || ''");
  assert(leidenText.includes("OPTIONAL") && leidenText.includes("HALF DAY") && leidenText.includes("Hortus") && leidenText.includes("$11") && leidenText.includes("See Day 8"), "popup: Leiden is an optional half-day with Hortus, $11 estimate and See Day 8");
  assert((await b.evalJs("!!document.querySelector('.leaflet-popup .see-day')")) === true, "popup: See Day button exists");

  await b.evalJs("document.querySelector('.leaflet-popup-close-button')?.click()");
  await b.sleep(200);
  const clickedPath = await b.evalJs("(() => { const p = document.querySelector('path.leaflet-interactive'); if (!p) return false; p.dispatchEvent(new MouseEvent('click', {bubbles:true})); return true; })()");
  assert(clickedPath && await b.waitFor("!!document.querySelector('.leaflet-popup .pop')", 5000), "routes: clicking a route opens a destination card");

  await b.evalJs("document.querySelector('.leaflet-popup-close-button')?.click()");
  const tooltipReady = await b.evalJs("(() => { const p = document.querySelector('path.leaflet-interactive'); if (!p) return false; p.dispatchEvent(new MouseEvent('mouseover', {bubbles:true})); return true; })()");
  assert(tooltipReady && await b.waitFor("!!document.querySelector('.leaflet-tooltip.leg')", 5000), "routes: hovering a route shows the leg tooltip");
  const tipText = await b.evalJs("document.querySelector('.leaflet-tooltip.leg')?.textContent || ''");
  assert(tipText.includes("Click for details"), "routes: leg tooltip invites opening the destination");

  assert(b.exceptions.length === 0, `no page exceptions in map pass (${b.exceptions.join(" | ")})`);
}

async function testPanels(b) {
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 12000), "panels: map ready");

  // Itinerary
  assert(await b.click("#view-itin"), "itinerary: Itinerary button exists");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel').getAttribute('aria-hidden') === 'false'", 3000), "itinerary: panel opens with aria-hidden=false");
  assert((await b.evalJs("document.getElementById('panel-title')?.textContent")) === "Itinerary", "itinerary: panel heading is Itinerary");
  assert((await b.evalJs("document.querySelectorAll('#panel-body .day-card').length")) === 10, "itinerary: ten day cards render");
  const day1 = await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"1\"]')?.textContent || ''");
  assert(day1.includes("Day 1") && day1.includes("Mon 6 Sep") && day1.includes("Schiphol"), "itinerary: Day 1 shows date and Schiphol arrival");
  const day8card = await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"8\"]')?.textContent || ''");
  assert(day8card.includes("Optional") && day8card.includes("Leiden") && day8card.includes("Gouda") && day8card.includes("Kinderdijk") && day8card.includes("Evening"), "itinerary: Day 8 is optional with green Leiden / Gouda + Kinderdijk options");
  const day9card = await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"9\"]')?.textContent || ''");
  assert(day9card.includes("Optional") && day9card.includes("Utrecht") && day9card.includes("Delft") && day9card.includes("Free day in The Hague") && day9card.includes("Evening"), "itinerary: Day 9 is optional with green Utrecht / Delft / free-day options");
  assert((await b.evalJs("document.querySelectorAll('#panel-body .day-card.optional').length")) === 2 && (await b.evalJs("document.querySelectorAll('#panel-body .opt-card').length")) === 5, "itinerary: exactly two optional day cards and five green alternative options render");
  assert((await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"6\"]')?.classList.contains('optional') || document.querySelector('#panel-body .day-card[data-day=\"7\"]')?.classList.contains('optional')")) === false, "itinerary: Amsterdam (Day 6) and Rotterdam (Day 7) stay mandatory");
  const optColor = await b.evalJs("getComputedStyle(document.querySelector('#panel-body .opt-card')).borderColor");
  const optNameColor = await b.evalJs("getComputedStyle(document.querySelector('#panel-body .opt-name')).color");
  assert(optColor === "rgb(178, 226, 192)" && optNameColor === "rgb(27, 122, 51)", `itinerary: optional alternatives are styled green (${optColor}, ${optNameColor})`);
  assert((await b.evalJs("document.getElementById('view-itin').getAttribute('aria-pressed')")) === "true" && (await b.evalJs("document.getElementById('view-budget').getAttribute('aria-pressed')")) === "false", "itinerary: view buttons reflect active state");

  // Budget
  assert(await b.click("#view-budget"), "budget: Budget button exists");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel-title').textContent === 'Budget'", 3000), "budget: panel switches to Budget");
  assert((await b.evalJs("document.getElementById('panel-kicker')?.textContent")) === "Per student · USD", "budget: English budget kicker shows USD");
  assert((await b.evalJs("document.querySelector('#panel-body .budget-total')?.textContent")) === "$2,926", "budget: hero total is $2,926 in English");
  const catAmounts = await b.evalJs("[...document.querySelectorAll('#panel-body .budget-cat .amt')].map(e => e.textContent)");
  const expectedCats = ["$772", "$270", "$300", "$161", "$94", "$178", "$1,151"];
  assert(JSON.stringify(catAmounts) === JSON.stringify(expectedCats), `budget: category totals match the merged 15 Dec 2026 budget file in USD (got ${catAmounts.join(",")})`);
  const budgetText = await b.evalJs("document.getElementById('panel-body').textContent");
  assert(budgetText.includes("not prepaid") && budgetText.includes("UEB-SITE fees") && budgetText.includes("Fees & reserve"), "budget: explains not prepaid, UEB-SITE fees and fees & reserve");
  const feesCat = JSON.parse(await b.evalJs("JSON.stringify((() => { const el = document.querySelector('#panel-body .budget-cat[data-cat=\"fees-reserve\"]'); return el ? { tag: el.tagName, items: el.querySelectorAll('.budget-items li').length, text: el.textContent, staticCard: el.classList.contains('budget-cat-static') } : null; })())"));
  assert(feesCat && feesCat.staticCard && feesCat.tag !== "DETAILS" && feesCat.items === 0 && feesCat.text.includes("$1,151") && feesCat.text.includes("Fees & reserve"), "budget: Fees & reserve is merged into one flat row with its total and no breakdown");
  assert(!/20\.25%|10% of student revenue|markup|Admissions & communications|Programme reserve|Management, contributions/i.test(budgetText), "budget: management-fee and reserve breakdown is not disclosed");
  assert(!/1,081/.test(budgetText) && !/international flights/i.test(budgetText), "budget: old ground-budget figure and flight exclusions are gone");
  const dayTotals = await b.evalJs("[...document.querySelectorAll('#panel-body .budget-day-table tbody tr.day-total-row td:last-child')].map(e => Number(e.textContent.replace(/[^0-9]/g, '')))");
  assert(dayTotals.length === 10 && dayTotals.reduce((a, n) => a + n, 0) === 2926, `budget: 10 day rows sum to $2,926 (got ${dayTotals.length} rows, sum ${dayTotals.reduce((a, n) => a + n, 0)})`);
  assert((await b.evalJs("document.querySelector('#panel-body .budget-day-table tfoot td:last-child')?.textContent")) === "$2,926", "budget: day table total row shows $2,926");
  assert((await b.evalJs("document.querySelector('#panel-body .budget-day-table tbody tr.day-total-row .opt-tag')?.textContent")) === "optional", "budget: day table marks optional days in green");
  assert((await b.evalJs("document.querySelector('#panel-body .credits')?.querySelectorAll('li').length")) === 47, "budget: credits list has all 47 photos");

  // About ISS panel
  assert(await b.click("#view-about"), "about: About ISS button exists next to Budget");
  assert((await b.evalJs("document.getElementById('view-about')?.textContent")) === "About ISS", "about: button label reads About ISS");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel-title').textContent === 'About ISS'", 3000), "about: panel switches to About ISS");
  assert((await b.evalJs("document.getElementById('view-about').getAttribute('aria-pressed')")) === "true" && (await b.evalJs("document.getElementById('view-budget').getAttribute('aria-pressed')")) === "false", "about: About ISS button is active in the same floating panel");
  assert((await b.evalJs("document.getElementById('panel-kicker')?.textContent")) === "Erasmus University Rotterdam", "about: panel kicker names Erasmus University Rotterdam");
  const aboutText = await b.evalJs("document.getElementById('panel-body').textContent");
  assert(aboutText.includes("International Institute of Social Studies") && aboutText.includes("What is ISS?"), "about: explains what ISS is");
  for (const needle of ["1952", "1977", "1993", "2009", "Paleis Noordeinde", "Erasmus University Rotterdam", "Kortenaerkade 12"]) {
    assert(aboutText.includes(needle), `about: history mentions ${needle}`);
  }
  for (const needle of ["Histories and Theories of Development", "Grand Challenges and Societal Transformations", "Doing Development Research", "Development Economics", "Social Justice", "20 EC", "Thesis"]) {
    assert(aboutText.includes(needle), `about: core curriculum mentions ${needle}`);
  }
  assert(aboutText.includes("programme does not convert into academic credits") && aboutText.includes("climate change and water governance"), "about: study-tour focus and Certificate of Attendance note are present");
  const aboutPhoto = await b.waitFor("[...document.querySelectorAll('.about-hero .trk img')].length === 6 && [...document.querySelectorAll('.about-hero .trk img')].every(i => i.complete && i.naturalWidth > 0)", 15000);
  assert(aboutPhoto, "about: six ISS campus pictures load in the carousel");
  assert((await b.evalJs("document.querySelector('.about-hero .trk img')?.getAttribute('src')")) === "img/iss-building.jpg", "about: first campus picture is the ISS building on Kortenaerkade 12");
  assert((await b.evalJs("document.querySelector('.about-hero .ct')?.textContent")) === "1/6", "about: campus carousel starts at 1/6");
  await b.click(".about-hero .nx");
  assert(await b.waitFor("document.querySelector('.about-hero .ct')?.textContent === '2/6'", 3000), "about: carousel next arrow moves to 2/6");
  await b.click(".about-hero .pv");
  assert(await b.waitFor("document.querySelector('.about-hero .ct')?.textContent === '1/6'", 3000), "about: carousel previous arrow returns to 1/6");
  const aboutCredit = await b.evalJs("document.querySelector('.about-credit')?.textContent || ''");
  assert(aboutCredit.includes("OSeveno") && aboutCredit.includes("Rudolphous") && aboutCredit.includes("Voogd075") && aboutCredit.includes("CC BY-SA 3.0 nl"), "about: all campus picture credits are shown");
  const srcLinks = await b.evalJs("[...document.querySelectorAll('#panel-body .about-src a')].map(a => a.href).join(' ')");
  assert(srcLinks.includes("iss.nl/en/about-iss") && srcLinks.includes("programme-overview"), "about: official ISS source links are present");
  await b.click("#lang-vi");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'Về ISS' && !!document.querySelector('#panel-body .about-hero img') && (document.getElementById('total-pill')?.textContent || '').includes('76.956.808 ₫')", 3000), "about: language toggle keeps the About ISS panel open and switches to Vietnamese/VND");
  await b.click("#lang-en");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'About ISS' && (document.getElementById('total-pill')?.textContent || '').includes('$2,926')", 3000), "about: switching back to English restores About ISS and USD");
  await b.click("#view-about");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "about: clicking About ISS again closes the floating window");

  // Full Vietnamese pass: itinerary, budget, merged fees row and About ISS
  await b.click("#lang-vi");
  assert(await b.waitFor("document.documentElement.lang === 'vi' && document.getElementById('view-itin').textContent === 'Hành trình'", 3000), "vi: switching language translates the top bar");
  await b.click("#view-itin");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel-title').textContent === 'Hành trình'", 3000), "vi: itinerary panel opens in Vietnamese");
  const viItin = await b.evalJs("document.getElementById('panel-body').textContent");
  assert(viItin.includes("Cả chín đêm đều ở The Hague") && viItin.includes("Bắt buộc") && viItin.includes("Tự chọn"), "vi: itinerary lead and mandatory/optional key are translated");
  const viDay1 = await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"1\"]')?.textContent || ''");
  assert(viDay1.includes("Ngày 1") && viDay1.includes("T2, 6/9") && viDay1.includes("Hạ cánh tại Schiphol") && viDay1.includes("Ăn uống:") && viDay1.includes("Xem trên bản đồ →") && viDay1.includes("Tổng ngày · gồm phần phí & dự phòng"), "vi: Day 1 card is fully translated");
  const viDay8 = await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"8\"]')?.textContent || ''");
  assert(viDay8.includes("Ngày 8 · Tự chọn") && viDay8.includes("Chuyến đi trong ngày tự chọn") && viDay8.includes("Lựa chọn màu xanh") && viDay8.includes("Gouda + Kinderdijk") && viDay8.includes("Buổi tối trở về The Hague"), "vi: optional Day 8 and its green alternatives are translated");
  assert(!/Day 1|Meals:|Show on map|Optional day trip/.test(viItin), "vi: no English itinerary labels remain");
  await b.click("#view-budget");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'Ngân sách' && document.getElementById('panel-kicker').textContent === 'Mỗi sinh viên · VND'", 3000), "vi: budget panel opens in Vietnamese");
  assert((await b.evalJs("document.querySelector('#panel-body .budget-total')?.textContent")) === "76.956.808 ₫", "vi: budget hero uses Vietnamese number formatting");
  const viBudget = await b.evalJs("document.getElementById('panel-body').textContent");
  assert(viBudget.includes("Tổng ngân sách · mỗi sinh viên") && viBudget.includes("Chi phí chương trình") && viBudget.includes("Các khoản chi") && viBudget.includes("Theo từng ngày") && viBudget.includes("Phí & dự phòng") && viBudget.includes("Không tính trong tổng") && viBudget.includes("Nguồn ảnh (47)"), "vi: budget panel headings, categories, notes and credits label are translated");
  assert(viBudget.includes("Vé máy bay khứ hồi Hà Nội ⇄ Amsterdam") && viBudget.includes("Giường hostel ở The Hague") && viBudget.includes("Thị thực Schengen (loại C) + phí dịch vụ"), "vi: budget line items are translated");
  const viFees = JSON.parse(await b.evalJs("JSON.stringify((() => { const el = document.querySelector('#panel-body .budget-cat[data-cat=\"fees-reserve\"]'); return el ? { staticCard: el.classList.contains('budget-cat-static'), items: el.querySelectorAll('.budget-items li').length, text: el.textContent } : null; })())"));
  assert(viFees && viFees.staticCard && viFees.items === 0 && viFees.text.includes("Phí & dự phòng") && viFees.text.includes("30.275.508 ₫"), "vi: Fees & reserve is one merged flat row with total and no breakdown");
  assert(!/Where the money goes|Programme costs|Day by day|Photo credits|Fees & reserve/.test(viBudget), "vi: no English budget labels remain");
  assert(!/20\.25%|10% of student revenue|markup|Admissions & communications|Programme reserve|Management, contributions/i.test(viBudget), "vi: fee and reserve breakdown is not disclosed in Vietnamese either");
  const viCats = await b.evalJs("[...document.querySelectorAll('#panel-body .budget-cat .amt')].map(e => e.textContent)");
  assert(JSON.stringify(viCats) === JSON.stringify(["20.313.700 ₫", "7.101.000 ₫", "7.890.000 ₫", "4.245.000 ₫", "2.462.100 ₫", "4.669.500 ₫", "30.275.508 ₫"]), `vi: budget category totals use Vietnamese VND formatting (got ${viCats.join(",")})`);
  assert((await b.evalJs("document.querySelector('#panel-body .budget-day-table tfoot td:last-child')?.textContent")) === "76.956.808 ₫", "vi: day table total shows VND");
  await b.click("#view-about");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'Về ISS' && document.getElementById('panel-kicker').textContent === 'Đại học Erasmus Rotterdam'", 3000), "vi: About ISS panel opens in Vietnamese");
  const viAbout = await b.evalJs("document.getElementById('panel-body').textContent");
  assert(viAbout.includes("Viện Nghiên cứu Khoa học Xã hội Quốc tế (ISS)") && viAbout.includes("ISS là gì?") && viAbout.includes("Lịch sử") && viAbout.includes("Chương trình học cốt lõi") && viAbout.includes("Nguồn tham khảo") && viAbout.includes("Ảnh: "), "vi: About ISS headings and labels are translated");
  assert(viAbout.includes("Lịch sử và Lý thuyết Phát triển") && viAbout.includes("Những Thách thức Lớn và Chuyển đổi Xã hội") && viAbout.includes("Nghiên cứu Phát triển") && viAbout.includes("Luận văn · 20 EC") && viAbout.includes("Năm 1952") === false, "vi: About ISS curriculum is translated");
  assert(viAbout.includes("Được thành lập với tên Viện Nghiên cứu Khoa học Xã hội Quốc tế") && viAbout.includes("Đại học Erasmus Rotterdam từ ngày 1/7/2009"), "vi: About ISS history and facts are translated");
  assert(!/What is ISS|Core curriculum|Programmes at ISS|Sources/.test(viAbout), "vi: no English About ISS labels remain");
  await b.click("#view-about");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "vi: About ISS closes");
  await b.click("#lang-en");
  assert(await b.waitFor("document.documentElement.lang === 'en' && document.getElementById('view-itin').textContent === 'Itinerary' && (document.getElementById('total-pill')?.textContent || '').includes('$2,926')", 3000), "language switch: returns to English and USD before the remaining flows");

  // Itinerary again, Show on map on Day 8
  await b.click("#view-itin");
  assert(await b.waitFor("document.querySelectorAll('#panel-body .day-card').length === 10", 3000), "itinerary: reopening shows exactly ten cards (no duplicates)");
  await b.click('#panel-body .day-btn[data-day="8"]');
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "show on map: closes the panel");
  assert(await b.waitFor("!!document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')", 5000), "show on map: opens Leiden's popup");
  assert((await b.evalJs("document.querySelector('.mk-leiden')?.classList.contains('hl')")) === true, "show on map: highlights Leiden's marker");
  assert(await b.waitFor("document.activeElement?.classList.contains('leaflet-popup')", 3000), "show on map: keyboard focus moves into the opened popup");

  // See Day 8 from the Leiden popup
  await b.click('.leaflet-popup .pop[data-place="leiden"] .see-day');
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel-title').textContent === 'Itinerary'", 3000), "see day: popup button opens the itinerary panel");
  assert(await b.waitFor("!!document.querySelector('#panel-body .day-card[data-day=\"8\"]')", 3000), "see day: Day 8 card is present");
  assert((await b.evalJs("document.querySelector('#panel-body .day-card[data-day=\"8\"]')?.classList.contains('flash')")) === true, "see day: Day 8 card is highlighted");

  // Repeated toggling and uniqueness
  for (const sel of ["#view-budget", "#view-itin", "#total-pill", "#view-budget", "#view-itin"]) { await b.click(sel); await b.sleep(150); }
  const idsUnique = await b.evalJs("(() => { const ids = [...document.querySelectorAll('[id]')].map(e => e.id); return ids.length === new Set(ids).size; })()");
  assert(idsUnique, "panels: repeated opening never duplicates element ids");
  assert((await b.evalJs("document.querySelectorAll('#panel-body .day-card').length")) === 10, "panels: repeated opening keeps ten day cards");
  await b.evalJs("document.activeElement?.blur()");
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "panels: Escape closes the panel");
  assert((await b.evalJs("document.getElementById('view-itin').getAttribute('aria-pressed')")) === "false", "panels: closing resets aria-pressed");
  await b.click("#view-budget");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open')", 3000), "panels: panel reopens after Escape");
  await b.click("#panel-close");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "panels: close button closes the panel");

  // Show on map focus + Escape dismisses the popup and returns focus to its marker
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 8000), "focus flow: map ready");
  await b.click("#view-itin");
  await b.waitFor("document.querySelectorAll('#panel-body .day-card').length === 10", 3000);
  await b.click('#panel-body .day-btn[data-day="8"]');
  assert(await b.waitFor("!!document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')", 5000), "focus flow: Show on map opens Leiden popup");
  assert(await b.waitFor("document.activeElement?.classList.contains('leaflet-popup')", 3000), "focus flow: focus is inside the opened popup");
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  await b.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
  assert(await b.waitFor("!document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')", 3000), "focus flow: Escape closes the focused popup");
  assert((await b.evalJs("document.activeElement?.classList.contains('mk-leiden')")) === true, "focus flow: focus returns to Leiden's marker after Escape");

  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 8000), "cdn guard: normal map still boots before blocked test");

  // Leaflet CDN blocked: panels survive, map shows a readable fallback
  await b.blockUrls(["*cdnjs.cloudflare.com*"]);
  await b.navigate("/");
  assert(await b.waitFor("document.getElementById('map').classList.contains('map-fallback')", 5000), "cdn guard: blocked Leaflet shows the map fallback");
  const fb = await b.evalJs("document.getElementById('map').textContent");
  assert(fb.includes("map couldn't load") && fb.includes("$2,926") && fb.includes("still available"), "cdn guard: fallback explains the map problem and points to the budget");
  assert(await b.click("#view-budget"), "cdn guard: Budget button works without Leaflet");
  assert(await b.waitFor("document.querySelector('#panel-body .budget-total')?.textContent === '$2,926'", 3000), "cdn guard: budget panel still renders $2,926 without Leaflet");
  await b.click("#view-itin");
  assert(await b.waitFor("document.querySelectorAll('#panel-body .day-card').length === 10", 3000), "cdn guard: itinerary panel still renders 10 days without Leaflet");
  await b.unblockUrls();
  assert(b.exceptions.length === 0, `no page exceptions in panel pass (${b.exceptions.join(" | ")})`);
}

async function testMobile(b) {
  await b.setViewport(390, 844, true, 2);
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 12000), "mobile: map renders 6 markers");
  await b.sleep(600);
  assert((await b.evalJs("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")) <= 390, "mobile: no horizontal overflow at 390px");
  const pillsInside = await b.evalJs("[...document.querySelectorAll('#bar .pill')].every(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= 391 && r.width > 0; })");
  assert(pillsInside, "mobile: every top-bar pill stays inside the 390px viewport");
  const mLogo = JSON.parse(await b.evalJs("JSON.stringify((() => { const p = document.querySelector('.logo-pill'); const i = document.getElementById('site-logo'); const r = p.getBoundingClientRect(); const b = document.getElementById('bar').getBoundingClientRect(); return {right:r.right,left:r.left,top:r.top,w:r.width,h:r.height,barBottom:b.bottom,loaded:i.complete&&i.naturalWidth>0,src:i.getAttribute('src')}; })())"));
  assert(mLogo.loaded && mLogo.src === "img/uebsite-logo-en.png" && mLogo.w > 40 && mLogo.right <= 390 && mLogo.right >= 370 && mLogo.top >= mLogo.barBottom && mLogo.top < mLogo.barBottom + 24, `mobile: UEB-SITE logo sits in the upper-right below the top bar (right ${Math.round(mLogo.right)}, top ${Math.round(mLogo.top)}, bar bottom ${Math.round(mLogo.barBottom)})`);
  const ctrlRects = await b.evalJs(`JSON.stringify((() => {
    const r = s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return {top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height}; };
    return {bar:r('#bar'), layers:r('.leaflet-control-layers'), zoom:r('.leaflet-control-zoom'), legend:r('.legend')};
  })())`);
  const cr = JSON.parse(ctrlRects);
  assert(cr.layers === null, "mobile: floating layer control is removed");
  assert(cr.zoom && cr.zoom.top >= cr.bar.bottom, "mobile: zoom control does not overlap the top bar");
  assert(cr.legend && cr.legend.bottom <= 844 && cr.legend.left >= 0, "mobile: legend stays inside the viewport");

  const tap = await b.evalJs(`JSON.stringify((() => {
    const r = s => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return {w:b.width,h:b.height}; };
    return {view:r('#view-itin'), about:r('#view-about'), total:r('#total-pill'), close:r('#panel-close'), legend:r('#legend-box .legend-toggle'), lang:r('#lang-vi')};
  })())`);
  const tr = JSON.parse(tap);
  assert(tr.view && tr.view.h >= 40, `mobile: Itinerary button is at least 40px tall (got ${tr.view?.h})`);
  assert(tr.about && tr.about.h >= 40 && tr.about.w >= 40, `mobile: About ISS button is a usable tap target (got ${tr.about?.w}x${tr.about?.h})`);
  assert(tr.total && tr.total.h >= 40, `mobile: budget pill is at least 40px tall (got ${tr.total?.h})`);
  assert(tr.close && tr.close.w >= 40 && tr.close.h >= 40, `mobile: panel close button is at least 40px square (got ${tr.close?.w}x${tr.close?.h})`);
  assert(tr.legend && tr.legend.h >= 36, `mobile: legend toggle is tappable (got ${tr.legend?.h}px tall)`);
  assert(tr.lang && tr.lang.w >= 36 && tr.lang.h >= 36, `mobile: language button is a usable tap target (got ${tr.lang?.w}x${tr.lang?.h})`);
  assert((await b.evalJs("!!document.getElementById('cur-vnd') || !!document.getElementById('cur-usd') || !!document.querySelector('.currency-switch')")) === false, "mobile: currency toggle is removed");

  // Legend toggle
  await b.click("#legend-box .legend-toggle");
  assert(await b.waitFor("document.getElementById('legend-box').classList.contains('open') && getComputedStyle(document.getElementById('legend-body')).display !== 'none'", 2000), "mobile: legend expands from its toggle");
  const legendOpen = await b.evalJs("(() => { const r = document.querySelector('#legend-box').getBoundingClientRect(); return r.left >= 0 && r.right <= 390 && r.top >= 0; })()");
  assert(legendOpen, "mobile: expanded legend stays inside the viewport");
  assert(await b.waitFor("getComputedStyle(document.querySelector('.leaflet-control-zoom')).visibility === 'hidden'", 2000), "mobile: expanded legend hides zoom instead of covering it");
  await b.click("#legend-box .legend-toggle");
  assert(await b.waitFor("getComputedStyle(document.getElementById('legend-body')).display === 'none'", 2000), "mobile: legend collapses again");
  assert(await b.waitFor("getComputedStyle(document.querySelector('.leaflet-control-zoom')).visibility === 'visible'", 2000), "mobile: collapsing the legend makes zoom reachable again");

  // Bottom-sheet itinerary
  await b.click("#view-itin");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open')", 3000), "mobile: itinerary panel opens");
  await b.sleep(450);
  const sheet = JSON.parse(await b.evalJs("JSON.stringify((() => { const r = document.getElementById('panel').getBoundingClientRect(); return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}; })())"));
  assert(sheet.top > 140, `mobile: panel opens as a bottom sheet (top ${Math.round(sheet.top)})`);
  assert(844 - sheet.bottom <= 10 && sheet.left >= 0 && sheet.right <= 390, `mobile: bottom sheet sits inside the viewport (bottom ${Math.round(sheet.bottom)}, right ${Math.round(sheet.right)})`);
  const closeInView = await b.evalJs("(() => { const r = document.getElementById('panel-close').getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= 390 && r.bottom <= 844; })()");
  assert(closeInView, "mobile: panel close button is inside the viewport");
  assert((await b.evalJs("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")) <= 390, "mobile: no horizontal overflow with the panel open");
  assert((await b.evalJs("document.querySelectorAll('#panel-body .day-card').length")) === 10, "mobile: itinerary still lists 10 days");
  await b.click("#panel-close");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "mobile: close button dismisses the bottom sheet");
  await b.sleep(400);

  // About ISS bottom sheet on a phone
  assert(await b.click("#view-about"), "mobile: About ISS button opens the panel");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open') && document.getElementById('panel-title').textContent === 'About ISS'", 3000), "mobile: About ISS opens in the bottom sheet");
  await b.sleep(450);
  assert((await b.evalJs("document.querySelectorAll('#panel-body .about-card').length")) >= 5, "mobile: About ISS content cards render");
  assert(await b.waitFor("[...document.querySelectorAll('#panel-body .about-hero .trk img')].length === 6 && [...document.querySelectorAll('#panel-body .about-hero .trk img')].every(i => i.complete && i.naturalWidth > 0)", 15000), "mobile: six About ISS campus pictures load");
  assert((await b.evalJs("document.querySelector('#panel-body .about-hero .ct')?.textContent")) === "1/6", "mobile: campus carousel starts at 1/6");
  assert((await b.evalJs("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")) <= 390, "mobile: no horizontal overflow with About ISS open");
  const aboutSheet = JSON.parse(await b.evalJs("JSON.stringify((() => { const r = document.getElementById('panel').getBoundingClientRect(); return {left:r.left,right:r.right,bottom:r.bottom}; })())"));
  assert(aboutSheet.left >= 0 && aboutSheet.right <= 390 && 844 - aboutSheet.bottom <= 10, "mobile: About ISS bottom sheet sits inside the viewport");
  await b.click("#panel-close");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "mobile: close button dismisses the About ISS sheet");
  await b.sleep(400);

  // Vietnamese mode on a phone
  await b.click("#lang-vi");
  assert(await b.waitFor("document.documentElement.lang === 'vi' && document.getElementById('view-budget').textContent === 'Ngân sách' && (document.getElementById('total-pill')?.textContent || '').includes('76.956.808 ₫')", 3000), "mobile vi: top bar and total translate to Vietnamese");
  assert((await b.evalJs("[...document.querySelectorAll('#bar .pill')].every(el => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= 391 && r.width > 0; })")) === true, "mobile vi: every top-bar pill still stays inside the 390px viewport");
  await b.click("#view-budget");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'Ngân sách' && document.querySelector('#panel-body .budget-total')?.textContent === '76.956.808 ₫'", 3000), "mobile vi: budget opens in Vietnamese");
  const mFees = JSON.parse(await b.evalJs("JSON.stringify((() => { const el = document.querySelector('#panel-body .budget-cat[data-cat=\"fees-reserve\"]'); return el ? { staticCard: el.classList.contains('budget-cat-static'), items: el.querySelectorAll('.budget-items li').length, text: el.textContent } : null; })())"));
  assert(mFees && mFees.staticCard && mFees.items === 0 && mFees.text.includes("30.275.508 ₫"), "mobile vi: merged Fees & reserve row has no breakdown");
  assert((await b.evalJs("Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)")) <= 390, "mobile vi: no horizontal overflow with the Vietnamese budget panel open");
  await b.click("#panel-close");
  assert(await b.waitFor("!document.getElementById('panel').classList.contains('open')", 3000), "mobile vi: budget panel closes");
  await b.click("#lang-en");
  assert(await b.waitFor("document.documentElement.lang === 'en' && document.getElementById('view-budget').textContent === 'Budget' && (document.getElementById('total-pill')?.textContent || '').includes('$2,926')", 3000), "mobile vi: switching back to English restores USD ($2,926)");
  await b.sleep(300);

  // Leiden popup & carousel on a phone
  assert(await openMarker(b, ".mk-leiden", "leiden"), "mobile: Leiden marker opens its card");
  await b.sleep(700);
  assert((await b.evalJs("document.body.classList.contains('popup-open') && getComputedStyle(document.querySelector('.leaflet-control-zoom')).visibility === 'hidden'")) === true, "mobile: map controls hide while a popup is open");
  const pop = JSON.parse(await b.evalJs("JSON.stringify((() => { const el = document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]'); const p = el.closest('.leaflet-popup').getBoundingClientRect(); const c = el.querySelector('.trk'); return {left:p.left,right:p.right,top:p.top,bottom:p.bottom,trkOverflow:c.scrollWidth - c.clientWidth, ct:el.querySelector('.ct')?.textContent}; })())"));
  assert(pop.left >= -1 && pop.right <= 391, `mobile: Leiden popup fits the viewport (${Math.round(pop.left)}..${Math.round(pop.right)})`);
  assert(pop.ct === "1/4", "mobile: Leiden carousel starts at 1/4");
  await b.click(".leaflet-popup .pop[data-place=\"leiden\"] .nx");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"] .ct')?.textContent === '2/4'", 3000), "mobile: carousel next arrow works on touch layout");
  const nv = JSON.parse(await b.evalJs("JSON.stringify((() => { const b = document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"] .nx').getBoundingClientRect(); return {w:b.width,h:b.height}; })())"));
  assert(nv.w >= 34 && nv.h >= 34, `mobile: carousel arrow is a usable tap target (${nv.w}x${nv.h})`);
  assert(b.exceptions.length === 0, `mobile: no page exceptions (${b.exceptions.join(" | ")})`);
}

async function testTablet(b) {
  const hit = (sel) => b.evalJs(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; const got = document.elementFromPoint(x, y); return got === el || el.contains(got); })()`);

  await b.setViewport(768, 1024, false, 1);
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 12000), "tablet 768: map renders");
  await b.click("#view-itin");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open')", 3000), "tablet 768: Itinerary opens");
  await b.sleep(450);
  assert((await b.evalJs("(() => { const b = document.getElementById('bar').getBoundingClientRect(), p = document.getElementById('panel').getBoundingClientRect(); return b.right <= p.left + 1; })()")) === true, "tablet 768: top bar shifts left of the open panel");
  assert(await hit("#view-budget"), "tablet 768: Budget button stays clickable while Itinerary is open");
  assert(await hit("#total-pill"), "tablet 768: budget pill stays clickable while Itinerary is open");
  assert(await hit("#view-itin"), "tablet 768: Itinerary button stays clickable while open");
  assert(await hit("#view-about"), "tablet 768: About ISS button stays clickable while Itinerary is open");
  await b.click("#view-budget");
  assert(await b.waitFor("document.getElementById('panel-title').textContent === 'Budget'", 3000), "tablet 768: Budget can be opened from the bar");
  await b.sleep(350);
  assert(await hit("#view-itin"), "tablet 768: Itinerary button stays clickable while Budget is open");

  await b.setViewport(1024, 768, false, 1);
  await b.navigate("/");
  assert(await b.waitFor("document.querySelectorAll('#map .stop').length === 6", 12000), "tablet 1024: map renders");
  await b.click("#view-itin");
  assert(await b.waitFor("document.getElementById('panel').classList.contains('open')", 3000), "tablet 1024: Itinerary opens");
  await b.sleep(450);
  assert(await hit("#view-budget"), "tablet 1024: Budget button stays clickable while Itinerary is open");
  assert(await hit("#total-pill"), "tablet 1024: budget pill stays clickable while Itinerary is open");
  assert(b.exceptions.length === 0, `tablet: no page exceptions (${b.exceptions.join(" | ")})`);
}

await withBrowser(testMap);
await withBrowser(testPanels);
await withBrowser(testMobile, { width: 390, height: 844 });
await withBrowser(testTablet, { width: 768, height: 1024 });
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
