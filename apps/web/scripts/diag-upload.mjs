/** QA teşhis: /sandbox sayfasında dosya yükleyip ağ hatasını ve konsolu yazar. */
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { readFile, writeFile } from 'node:fs/promises';
import WebSocket from 'ws';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const base = 'http://127.0.0.1:3002';
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const upload = argValue(
  'upload',
  'C:\\Users\\mrsar\\yaya-alani-ihlal-platformu\\ml-pipeline\\data\\processed\\yaya_multiclass\\images\\val\\coco_000000000139.jpg',
);
const out = argValue('out', '');
const port = 9444 + Math.floor(Math.random() * 200);

const browser = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    `--remote-debugging-port=${port}`,
    '--user-data-dir=' + process.env.TEMP + '\\edge-diag',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function waitForDevtools() {
  for (let i = 0; i < 80; i += 1) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (r.ok) return (await r.json()).webSocketDebuggerUrl;
    } catch {}
    await delay(250);
  }
  throw new Error('devtools yok');
}

const wsUrl = await waitForDevtools();
const ws = new WebSocket(wsUrl);
let nextId = 1;
const pending = new Map();
const events = [];
ws.on('message', (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  } else if (m.method) {
    if (
      m.method === 'Network.loadingFailed' ||
      m.method === 'Network.requestWillBeSent' ||
      m.method === 'Network.responseReceived' ||
      m.method === 'Runtime.exceptionThrown' ||
      m.method === 'Runtime.consoleAPICalled'
    ) {
      events.push({ method: m.method, params: m.params, sessionId: m.sessionId });
    }
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, (m) => (m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

await new Promise((r) => ws.once('open', r));
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Network.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('DOM.enable', {}, sessionId);
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 2000, deviceScaleFactor: 1, mobile: false }, sessionId);

const login = await fetch(`${base}/api/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({ devUser: 'admin', next: '/sandbox' }),
  redirect: 'manual',
});
const setCookie = login.headers.get('set-cookie') ?? '';
const match = /yaya_session=([^;]+)/u.exec(setCookie);
await send('Network.setCookie', { name: 'yaya_session', value: match[1], domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' }, sessionId);

await send('Page.navigate', { url: `${base}/sandbox` }, sessionId);
await delay(7000);

// Not: CDP `DOM.setFileInputFiles` headless Edge'de
// `net::ERR_BLOB_REFERENCED_FILE_UNAVAILABLE` üretiyor (dosya enjeksiyonu
// artefaktı). Bunun yerine görseli base64 olarak sayfaya taşıyıp DataTransfer
// ile gerçek bir File nesnesi oluşturuyoruz; ürün akışı aynen çalışır.
const bytes = await readFile(upload);
const base64 = bytes.toString('base64');
const mime = upload.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
const fileName = upload.split(/[\\/]/u).pop();
await send(
  'Runtime.evaluate',
  {
    awaitPromise: true,
    expression: `(() => {
      const b64 = ${JSON.stringify(base64)};
      const bin = atob(b64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) buf[i] = bin.charCodeAt(i);
      const file = new File([buf], ${JSON.stringify(fileName)}, { type: ${JSON.stringify(mime)} });
      const dt = new DataTransfer();
      dt.items.add(file);
      const input = document.querySelector('input[type=file]');
      if (!input) return 'input yok';
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return 'ok';
    })()`,
  },
  sessionId,
);
await delay(9000);

for (const e of events) {
  if (e.method === 'Network.requestWillBeSent' && /analyze/u.test(e.params.request.url)) {
    console.log('REQ', e.params.request.method, e.params.request.url);
  }
  if (e.method === 'Network.responseReceived' && /analyze/u.test(e.params.response.url)) {
    console.log('RES', e.params.response.status, e.params.response.url);
  }
  if (e.method === 'Network.loadingFailed') {
    console.log('FAIL', e.params.errorText, e.params.blockedReason ?? '', e.params.corsErrorStatus ?? '');
  }
  if (e.method === 'Runtime.consoleAPICalled') {
    console.log('CONSOLE', e.params.type, e.params.args.map((a) => a.value ?? a.description).join(' '));
  }
  if (e.method === 'Runtime.exceptionThrown') {
    console.log('EXC', e.params.exceptionDetails?.text, e.params.exceptionDetails?.exception?.description ?? '');
  }
}

if (out) {
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true }, sessionId);
  await writeFile(out, Buffer.from(shot.data, 'base64'));
  console.log('kaydedildi:', out);
}
ws.close();
browser.kill();
