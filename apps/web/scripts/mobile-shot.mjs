/** QA: mobil web uygulamasının ekran görüntüsünü alır (giriş gerekmez). */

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

const base = getArg('base', 'http://127.0.0.1:8081');
const path = getArg('path', '/');
const out = getArg('out', 'mobile.png');
const port = Number(getArg('port', String(9600 + Math.floor(Math.random() * 300))));
const width = Number(getArg('width', '420'));
const height = Number(getArg('height', '1200'));

const browser = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    `--remote-debugging-port=${port}`,
    `--window-size=${width},${height}`,
    '--user-data-dir=' + process.env.TEMP + '\\edge-mobile-shot',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForDevtools() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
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

try {
  const wsUrl = await waitForDevtools();
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();

  ws.on('message', (raw) => {
    const message = JSON.parse(raw.toString());
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
    }
  });

  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, (message) =>
        message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result),
      );
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

  await new Promise((resolve) => ws.once('open', resolve));
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  await send('Page.enable', {}, sessionId);
  await send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 2, mobile: true }, sessionId);

  await send('Page.navigate', { url: `${base}${path}` }, sessionId);
  await delay(9000);

  const shot = await send('Page.captureScreenshot',
    { format: 'png', captureBeyondViewport: true }, sessionId);
  await writeFile(out, Buffer.from(shot.data, 'base64'));
  console.log('kaydedildi:', out);

  ws.close();
} finally {
  try {
    spawn('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' });
  } catch {
    browser.kill();
  }
}
