#!/usr/bin/env node
/* 墨印 · scripts/shoot.mjs
 * 开发期截图与探针：用无头 Chrome 打开页面、等待就绪、截图，并可执行一段表达式取回数据。
 * 零依赖：只用 Node 自带的 fetch 与 WebSocket，通过 DevTools 协议驱动本机 Chrome 或 Edge。
 *
 * 用法：
 *   node scripts/shoot.mjs --shot "<输出.png>|<页面路径?查询>|<宽x高>|<等待毫秒>|<像素比>|<探针表达式>" [--shot ...]
 *   可选：--chrome <浏览器路径>  --flag <传给浏览器的参数，可重复>  --timeout <毫秒>
 * 探针表达式可以用 window.__moyin.measure(2000) 这类返回 Promise 的调用。 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const shots = [];
const flags = [];
let chromePath = null;
let timeoutMs = 30000;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--shot') {
    const [out, page, size, wait, dpr, probe, clip, zoom] = args[++i].split('|');
    const [w, h] = (size || '1920x1080').split('x').map(Number);
    shots.push({ out, page, w, h, wait: Number(wait || 0), dpr: Number(dpr || 1), probe: probe || '', clip: clip || '', zoom: Number(zoom || 1) });
  } else if (a === '--chrome') chromePath = args[++i];
  else if (a === '--flag') flags.push(args[++i]);
  else if (a === '--timeout') timeoutMs = Number(args[++i]);
  else { console.error('未知参数：' + a); process.exit(2); }
}
if (!shots.length) { console.error('至少需要一个 --shot'); process.exit(2); }

function findChrome() {
  const candidates = [
    chromePath, process.env.CHROME_PATH,
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
  ].filter(Boolean);
  for (const c of candidates) if (fs.existsSync(c)) return c;
  throw new Error('找不到 Chrome 或 Edge，请用 --chrome 指定路径');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, ms, message) {
  const end = Date.now() + ms;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error(message);
    await sleep(100);
  }
}

function safeDecode(s) { try { return decodeURIComponent(s); } catch { return s; } }

/** “index.html?seed=云印&still” → 编码正确的 file 地址。 */
function toUrl(page) {
  const qAt = page.indexOf('?');
  const file = qAt < 0 ? page : page.slice(0, qAt);
  const url = new URL(pathToFileURL(path.resolve(file)).href);
  if (qAt >= 0) {
    for (const kv of page.slice(qAt + 1).split('&')) {
      const eq = kv.indexOf('=');
      const k = eq < 0 ? kv : kv.slice(0, eq);
      const v = eq < 0 ? '' : kv.slice(eq + 1);
      url.searchParams.set(safeDecode(k), safeDecode(v));
    }
  }
  return url.href;
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    const pending = new Map();
    const errors = [];
    let seq = 0;
    const client = {
      errors,
      send(method, params = {}) {
        return new Promise((res, rej) => {
          const id = ++seq;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      async eval(expression) {
        const r = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) {
          const d = r.exceptionDetails;
          throw new Error('页面内表达式出错：' + ((d.exception && d.exception.description) || d.text));
        }
        return r.result.value;
      },
      close() { ws.close(); }
    };
    ws.addEventListener('open', async () => {
      await client.send('Runtime.enable').catch(() => {});
      resolve(client);
    });
    ws.addEventListener('error', () => reject(new Error('无法连接浏览器的调试端口')));
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString());
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        errors.push((d.exception && d.exception.description) || d.text);
      }
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.rej(new Error(msg.error.message)); else p.res(msg.result);
    });
  });
}

async function runShot(cdp, s) {
  const t0 = Date.now();
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: s.w, height: s.h, deviceScaleFactor: s.dpr, mobile: false });
  const before = await cdp.eval('performance.timeOrigin').catch(() => 0);
  await cdp.send('Page.navigate', { url: toUrl(s.page) });
  await waitFor(async () => {
    const v = await cdp.eval('performance.timeOrigin !== ' + before + ' && !!(window.__moyin && window.__moyin.ready)').catch(() => false);
    return v === true;
  }, timeoutMs, '页面未在规定时间内就绪：' + s.page + (cdp.errors.length ? '\n页面报错：\n' + cdp.errors.join('\n') : ''));
  if (s.wait) await sleep(s.wait);
  let probe;
  if (s.probe) probe = await cdp.eval(s.probe);
  let clip;
  if (s.clip) {
    const [x, y, width, height] = s.clip.split(',').map(Number);
    clip = { x, y, width, height, scale: s.zoom };
  }
  const { data } = await cdp.send('Page.captureScreenshot', clip ? { format: 'png', clip } : { format: 'png' });
  const out = path.resolve(s.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(data, 'base64'));
  console.log(JSON.stringify({ out: s.out, ms: Date.now() - t0, probe }));
}

async function main() {
  const chrome = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'moyin-shoot-'));
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio',
    '--force-color-profile=srgb', ...flags, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let cdp;
  try {
    const port = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('浏览器启动超时')), 20000);
      child.stderr.on('data', (d) => {
        buf += d;
        const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(buf);
        if (m) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      child.on('exit', (code) => { clearTimeout(timer); reject(new Error('浏览器提前退出，退出码 ' + code)); });
    });
    let targets = [];
    for (let i = 0; i < 50 && !targets.some((t) => t.type === 'page'); i++) {
      try { targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch { /* 端口尚未就绪 */ }
      if (!targets.some((t) => t.type === 'page')) await sleep(100);
    }
    const page = targets.find((t) => t.type === 'page');
    if (!page) throw new Error('找不到可用的页面目标');
    cdp = await connect(page.webSocketDebuggerUrl);
    for (const s of shots) await runShot(cdp, s);
  } finally {
    if (cdp) cdp.close();
    child.kill();
    await sleep(400);
    for (let i = 0; i < 8; i++) {
      try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(300); }
    }
  }
}

main().catch((err) => { console.error('失败：' + err.message); process.exit(1); });
