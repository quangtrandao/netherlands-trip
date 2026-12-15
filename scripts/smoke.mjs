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
  assert(totalPill.includes("$1,081") && totalPill.includes("student"), `top bar: total pill shows $1,081 / student (got "${totalPill.trim()}")`);

  assert((await b.evalJs("document.querySelectorAll('#map .stop.base').length")) === 1, "map: one home marker");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.full').length")) === 3, "map: three full-day markers");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.half').length")) === 1, "map: one half-day marker");
  assert((await b.evalJs("document.querySelectorAll('#map .stop.airport').length")) === 1, "map: one airport marker");
  assert((await b.evalJs("document.querySelectorAll('.mk-the-hague, .mk-amsterdam, .mk-rotterdam, .mk-leiden, .mk-utrecht, .mk-schiphol').length")) === 6, "map: all six place markers carry data selection classes");

  const paths = await b.evalJs("document.querySelectorAll('path.leaflet-interactive').length");
  assert(paths === 5, `map: 5 rail routes drawn (got ${paths})`);
  const dashed = await b.evalJs("[...document.querySelectorAll('path.leaflet-interactive')].filter(p => p.getAttribute('stroke-dasharray') === '8 7' || p.getAttribute('stroke-dasharray') === '8 8').length");
  assert(dashed === 4, `map: 4 dashed day-trip routes (got ${dashed})`);
  const dotted = await b.evalJs("[...document.querySelectorAll('path.leaflet-interactive')].filter(p => p.getAttribute('stroke-dasharray') === '2 9').length");
  assert(dotted === 1, `map: 1 dotted airport route (got ${dotted})`);
  const strokes = await b.evalJs("[...new Set([...document.querySelectorAll('path.leaflet-interactive')].map(p => p.getAttribute('stroke')))]");
  assert(strokes.includes("#d6336c") && strokes.includes("#7048e8"), `map: routes use NS Intercity red and airport purple (${strokes.join(",")})`);

  const layers = await b.evalJs("document.querySelector('.leaflet-control-layers-base')?.innerText || ''");
  assert(layers.includes("Clean (CARTO Voyager)") && layers.includes("Light grey (CARTO Positron)") && layers.includes("OpenStreetMap standard"), "map: base-layer control lists the 3 named layers");
  assert((await b.evalJs("!!document.querySelector('.legend')")) === true, "map: legend is present");
  const legendText = await b.evalJs("document.querySelector('.legend')?.textContent || ''");
  assert(legendText.includes("Dashed = day trip") && legendText.includes("Dotted = airport transfer") && legendText.includes("1 EUR = 1.0754 USD"), "legend: explains line styles and FX date");

  assert(await openMarker(b, ".mk-the-hague", "the-hague"), "popup: clicking The Hague opens its card");
  const popText = await b.evalJs("document.querySelector('.leaflet-popup .pop[data-place=\"the-hague\"]')?.textContent || ''");
  assert(popText.includes("BASE") && popText.includes("What you'll do") && popText.includes("Budgeted (estimate)") && popText.includes("$48"), "popup: The Hague card has badge, activities and $48 estimate");
  assert(popText.includes("$270") && popText.includes("not yet booked"), "popup: The Hague card explains the unbooked $270 bed allowance");
  const photosOk = await b.waitFor("[...document.querySelectorAll('.leaflet-popup .trk img')].length === 4 && [...document.querySelectorAll('.leaflet-popup .trk img')].every(i => i.complete && i.naturalWidth > 0)", 10000);
  assert(photosOk, "popup: four The Hague photos load at local paths");
  assert((await b.evalJs("document.querySelector('.leaflet-popup .ct')?.textContent")) === "1/4", "carousel: starts at 1/4");
  await b.click(".leaflet-popup .nx");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .ct')?.textContent === '2/4'", 3000), "carousel: next arrow moves to 2/4");
  await b.evalJs("document.querySelector('.leaflet-popup .pv')?.click()");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .ct')?.textContent === '1/4'", 3000), "carousel: previous arrow returns to 1/4");

  await b.evalJs("[...document.querySelectorAll('.leaflet-popup .trk img')].forEach(img => window.tripImgFail(img))");
  assert(await b.waitFor("document.querySelector('.leaflet-popup .car .none')?.textContent === 'No picture yet'", 3000), "carousel: failed images fall back to No picture yet");

  assert(await openMarker(b, ".mk-leiden", "leiden"), "popup: clicking Leiden opens its card");
  const leidenText = await b.evalJs("document.querySelector('.leaflet-popup .pop[data-place=\"leiden\"]')?.textContent || ''");
  assert(leidenText.includes("HALF DAY") && leidenText.includes("Hortus") && leidenText.includes("$27") && leidenText.includes("See Day 8"), "popup: Leiden is a half-day with Hortus, $27 and See Day 8");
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

await withBrowser(testMap);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) process.exit(1);
