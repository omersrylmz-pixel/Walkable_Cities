/**
 * Geliştirme/QA: Edge headless CDP ile oturum çerezini ayarlayıp sayfa ekran görüntüsü alır.
 *
 * Kullanım:
 *   node scripts/panel-shot.mjs --path /sandbox --out shot.png
 */

import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { writeFile } from 'node:fs/promises';

import WebSocket from 'ws';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const path = getArg('path', '/sandbox');
const out = getArg('out', 'shot.png');
const width = Number(getArg('width', '1440'));
const height = Number(getArg('height', '1600'));
const base = getArg('base', 'http://127.0.0.1:3002');
const port = Number(getArg('port', String(9300 + Math.floor(Math.random() * 500))));
const upload = getArg('upload', null);

async function waitForDevtools() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return (await response.json()).webSocketDebuggerUrl;
    } catch {
      // henüz hazır değil
    }
    await delay(250);
  }
  throw new Error('DevTools açılmadı');
}

async function main() {
  // Aynı QR portunu kullanan eski/zombi Edge süreçleri yeni oturuma
  // bağlanmayı engelleyebiliyor; başlamadan önce temizle.
  try {
    await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(500) });
    console.warn(`Uyarı: ${port} portunda zaten bir DevTools oturumu var; bayat oturum olabilir.`);
  } catch {
    // port boş, beklenen durum
  }

  const browser = spawn(
    EDGE,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      `--remote-debugging-port=${port}`,
      `--window-size=${width},${height}`,
      '--user-data-dir=' + process.env.TEMP + '\\edge-panel-shot',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  const wsUrl = await waitForDevtools();
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();

  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
      return;
    }
    if (message.method === 'Network.loadingFailed') {
      console.error('ağ hatası:', message.params.errorText);
    }
  });

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, (message) => (message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result)));
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  await new Promise((resolve) => ws.once('open', resolve));

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });

  await send('Network.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  await send('DOM.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);

  // Dev giriş formundan oturum çerezi al
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ devUser: 'admin', next: path }),
    redirect: 'manual',
  });
  const setCookie = login.headers.get('set-cookie') ?? '';
  const match = /yaya_session=([^;]+)/u.exec(setCookie);
  if (!match) throw new Error('Oturum çerezi alınamadı');

  await send(
    'Network.setCookie',
    {
      name: 'yaya_session',
      value: match[1],
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
    sessionId,
  );

  await send('Page.navigate', { url: `${base}${path}` }, sessionId);
  await delay(6000);

  if (upload) {
    const { root } = await send('DOM.getDocument', { depth: -1 }, sessionId);
    const { nodeId } = await send(
      'DOM.querySelector',
      { nodeId: root.nodeId, selector: 'input[type=file]' },
      sessionId,
    );
    if (!nodeId) throw new Error('Dosya yükleme alanı bulunamadı');
    await send('DOM.setFileInputFiles', { nodeId, files: [upload] }, sessionId);
    await delay(12000);
  }

  const shot = await send(
    'Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: true },
    sessionId,
  );
  await writeFile(out, Buffer.from(shot.data, 'base64'));
  console.log(`kaydedildi: ${out}`);

  ws.close();
  // Chromium alt süreçleri çoğu zaman ana PID ile ölmüyor; ağacı zorla kapat.
  try {
    spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {
    browser.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
