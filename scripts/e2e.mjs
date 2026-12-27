/**
 * End-to-end check of the whole workflow in a real headless browser, using
 * genuine mouse, keyboard and clipboard events. No extra dependencies: it
 * drives an installed Edge or Chrome over the DevTools protocol.
 *
 *   npm run build && npm run preview     (in one terminal)
 *   npm run e2e                          (local preview)
 *   npm run e2e -- https://example.app   (any deployed copy)
 *
 * Add --screenshots to refresh docs/screenshots/round3.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const url = args.find((a) => a.startsWith('http')) ?? 'http://localhost:4173/';
const screenshots = args.includes('--screenshots');
const browserPath = [
  process.env.BROWSER_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((p) => p && existsSync(p));
if (!browserPath) throw new Error('No Chrome or Edge found. Set BROWSER_PATH.');

const profile = mkdtempSync(join(tmpdir(), 'briefready-e2e-'));
// A new profile is equivalent to a private window: no cookies, no sign-in.
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolve, reject) => {
  let log = '';
  browser.stderr.on('data', (d) => {
    log += d;
    const m = /DevTools listening on (ws:\S+)/.exec(log);
    if (m) resolve(m[1]);
  });
  setTimeout(() => reject(new Error('The browser did not start.')), 20000).unref();
});

const socket = new WebSocket(endpoint);
await new Promise((r) => socket.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const listeners = [];
socket.addEventListener('message', ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else listeners.forEach((l) => l(msg));
});
const raw = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params, sessionId }));
});

const { targetId } = await raw('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await raw('Target.attachToTarget', { targetId, flatten: true });
const send = (method, params) => raw(method, params, sessionId);
const requests = [];
const problems = [];
listeners.push(({ method, params }) => {
  if (method === 'Network.requestWillBeSent') requests.push(`${params.request.method} ${params.request.url}`);
  if (method === 'Runtime.exceptionThrown') problems.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') problems.push(params.args.map((a) => a.value ?? a.description).join(' '));
  if (method === 'Log.entryAdded' && params.entry.level === 'error') problems.push(`${params.entry.text} ${params.entry.url ?? ''}`);
});
for (const d of ['Page', 'Runtime', 'Network', 'Log']) await send(`${d}.enable`);
await raw('Browser.grantPermissions', { origin: new URL(url).origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });

const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'Evaluation failed');
  return r.result.value;
};
const until = async (expression, what) => {
  for (let i = 0; i < 100; i++) {
    if (await evaluate(expression)) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for: ${what}`);
};
const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });

const byText = (text, scope = 'button,a') => `[...document.querySelectorAll(${JSON.stringify(scope)})].find((e) => e.textContent.trim().startsWith(${JSON.stringify(text)}))`;
// The app ignores a second click on these buttons for a moment, because they move.
let guardedAt = 0;
async function click(target, times = 1) {
  await until(`Boolean(${target})`, target);
  const p = await evaluate(`(() => { const e = ${target}; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const guarded = await evaluate(`(() => { const e = ${target}; return Boolean(e.closest('main > section:first-child') || /^(?:Remove: |Mark agreed)/.test(e.getAttribute('aria-label') ?? e.textContent)); })()`);
  if (guarded) await new Promise((r) => setTimeout(r, Math.max(0, guardedAt + 400 - Date.now())));
  for (let n = 1; n <= times; n++) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: n });
  if (guarded) guardedAt = Date.now();
}
const key = async (name, code, modifiers = 0) => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name.length === 1 ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: code, modifiers, ...(name === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) });
};
async function type(target, text) {
  await until(`Boolean(${target})`, target);
  await evaluate(`(() => { const e = ${target}; e.focus(); e.select(); })()`);
  await send('Input.insertText', { text });
}
const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
const tab = (name) => click(byText(name, '[role=tab]'));
const clipboard = () => evaluate('navigator.clipboard.readText()').then((t) => t.replace(/\r\n/g, '\n'));
const shot = async (name, full = false) => {
  if (!screenshots) return;
  // Give the browser time to draw what a scroll has just brought into view.
  await new Promise((r) => setTimeout(r, 600));
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  writeFileSync(new URL(`../docs/screenshots/round3/${name}.png`, import.meta.url), Buffer.from(data, 'base64'));
};

const REQUEST = 'We run a bakery in Pune and need a modern website. Keep it simple and clean. It should show our menu and have a contact form. Online ordering if possible. Need it ASAP, definitely before 15 January. I will send photos later. Budget around 30k.';
const results = [];
async function step(name, run) {
  try {
    await run();
    results.push([name, true]);
    console.log(`PASS  ${name}`);
  } catch (error) {
    results.push([name, false]);
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}
const expect = (ok, message) => { if (!ok) throw new Error(message); };

try {
  await viewport(1360, 850);
  await step('Page opens without signing in', async () => {
    await send('Page.navigate', { url });
    await until(`document.title.startsWith('BriefReady') && Boolean(${q('#request')})`, 'the application');
  });
  // Nothing else can be checked without the page, so do not wait for each step.
  if (!results[0][1]) throw new Error(`Could not open ${url}`);
  await step('Empty input is rejected with a message', async () => {
    await click(byText('Analyse'));
    await until(`${q('[role=alert]')}?.textContent.includes('Paste a client request first')`, 'validation message');
  });
  await step('Request is pasted and analysed; wording is unchanged', async () => {
    await evaluate(`navigator.clipboard.writeText(${JSON.stringify(REQUEST)})`);
    await click(q('#request'));
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'v', code: 'KeyV', windowsVirtualKeyCode: 86, modifiers: 2, commands: ['paste'] });
    await until(`${q('#request')}.value === ${JSON.stringify(REQUEST)}`, 'pasted text');
    await click(byText('Analyse'));
    await until(`document.querySelectorAll('blockquote').length > 0`, 'findings');
    expect((await evaluate(`${q('#request')}.value`)) === REQUEST, 'The request text changed.');
  });
  await shot('review');
  await step('Confirmed, Unclear and Missing findings can each be shown', async () => {
    for (const name of ['Confirmed', 'Unclear', 'Missing']) {
      await click(byText(name, '[aria-label="Filter findings by status"] button'));
      const labels = await evaluate(`[...document.querySelectorAll('h4 + span')].map((e) => e.textContent)`);
      expect(labels.length > 0 && labels.every((l) => l === name), `${name} filter shows ${labels}`);
      if (name === 'Missing') expect((await evaluate(`document.querySelectorAll('blockquote').length`)) === 0, 'A Missing finding shows a quotation.');
    }
    await click(byText('All', '[aria-label="Filter findings by status"] button'));
  });
  await step('Every displayed quotation matches the request at its position', async () => {
    const shown = await evaluate(`[...document.querySelectorAll('blockquote')].map((b) => [b.querySelector('p').textContent.slice(1, -1), ...b.querySelector('footer').textContent.match(/\\d+/g).map(Number)])`);
    expect(shown.length >= 11, `Only ${shown.length} quotations shown.`);
    for (const [quote, a, b] of shown) expect(REQUEST.slice(a, b) === quote, `“${quote}” does not match.`);
  });
  await step('Selecting a finding highlights its exact words in the request', async () => {
    const ids = await evaluate(`[...document.querySelectorAll('blockquote')].map((b) => b.parentElement.querySelector('button').id)`);
    for (const id of ids) {
      await click(q(`#${id}`));
      await until(`${q(`#${id}`)}.getAttribute('aria-pressed') === 'true'`, `highlight for ${id}`);
      const r = await evaluate(`(() => { const m = document.querySelector('mark'), layer = m.parentElement, box = ${q('#request')}; return { mark: m.textContent, quote: ${q(`#${id}`)}.parentElement.querySelector('blockquote p').textContent.slice(1, -1), text: layer.textContent, aligned: layer.clientWidth === box.clientWidth && Math.abs(layer.scrollHeight - box.scrollHeight) <= 1 && layer.scrollTop === box.scrollTop }; })()`);
      expect(r.mark === r.quote, `“${r.mark}” is marked for “${r.quote}”.`);
      expect(r.text === `${REQUEST}\n` && r.aligned, 'The highlight is not aligned with the request.');
    }
    if (screenshots) {
      const id = await evaluate(`[...document.querySelectorAll('[id^=trace-]')].find((b) => b.textContent.includes('Online ordering')).id`);
      await click(q(`#${id}`));
      await shot('trace');
    }
    await click(q('[aria-label="Remove highlight"]'));
    await until(`!${q('mark')}`, 'highlight removed');
    await click(q(`#${ids[0]}`));
    await until(`Boolean(${q('mark')})`, 'highlight');
    await key('Escape', 27);
    await until(`!${q('mark')}`, 'highlight removed with Escape');
  });
  await step('A phrase far down a long request is scrolled into view', async () => {
    const long = `${'Hello there, this is some background about us.\n'.repeat(120)}We need a website with a contact form.`;
    await type(q('#request'), long);
    expect(await evaluate(`[...document.querySelectorAll('[id^=trace-]')].every((b) => b.disabled)`), 'Findings can be traced in text they do not describe.');
    await click(byText('Analyse'));
    await until(`document.body.textContent.includes('Contact form') && !${q('[id^=trace-]')}.disabled`, 'new findings');
    await click(q('[id^=trace-]'));
    await until(`Boolean(${q('mark')})`, 'highlight');
    const seen = await evaluate(`(() => { const m = document.querySelector('mark').getBoundingClientRect(), b = ${q('#request')}.getBoundingClientRect(); return m.top >= b.top && m.bottom <= b.bottom && ${q('#request')}.scrollTop > 0; })()`);
    expect(seen, 'The highlighted phrase is out of view.');
    await type(q('#request'), REQUEST);
    expect(!(await evaluate(`Boolean(${q('mark')})`)), 'An old highlight stayed after an edit.');
    await click(byText('Analyse'));
    await until(`document.body.textContent.includes('Menu display')`, 'findings');
  });
  await step('Brief uses confirmed facts, can be edited, and copies', async () => {
    await tab('Brief');
    await shot('brief');
    const text = await evaluate(`[...document.querySelectorAll('[role=tabpanel] textarea')].map((t) => t.value).join('\\n')`);
    expect(!/modern|simple|30k|ordering|ASAP|photos/i.test(text), 'Unclear information reached the brief.');
    expect(text.includes('To be confirmed'), 'Unresolved fields are not marked.');
    await type(q('#brief-title'), 'Edited title');
    await click(byText('Copy brief'));
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copied')`, 'copy feedback');
    const copied = await clipboard();
    expect(copied.startsWith('PROJECT BRIEF\n\nProject title\nEdited title\n') && copied.includes('After-launch maintenance'), 'The copied brief is not complete.');
  });
  await step('Every brief section accepts edits', async () => {
    const ids = await evaluate(`[...document.querySelectorAll('[role=tabpanel] textarea')].map((t) => t.id)`);
    expect(ids.length === 14, `${ids.length} sections`);
    for (const id of ids.slice(1)) await type(q(`#${id}`), `Edited ${id}`);
    const values = await evaluate(`[...document.querySelectorAll('[role=tabpanel] textarea')].slice(1).map((t) => t.value)`);
    values.forEach((v, i) => expect(v === `Edited ${ids[i + 1]}`, `${ids[i + 1]} did not keep its edit.`));
  });
  await step('Checklist: tick, edit, add, remove and copy', async () => {
    await tab('Checklist');
    const rows = `document.querySelectorAll('[role=tabpanel] li')`;
    const before = await evaluate(`${rows}.length`);
    await click(q('[role=tabpanel] input[type=checkbox]'));
    await until(`${q('[role=tabpanel] input[type=checkbox]')}.checked`, 'ticked item');
    await type(`${rows}[2].querySelector('textarea')`, 'Edited item');
    await type(q('#new-item'), 'Added item');
    await key('Enter', 13);
    await until(`${rows}.length === ${before + 1}`, 'added item');
    await shot('checklist');
    await click(`${rows}[1].querySelector('button')`);
    await until(`${rows}.length === ${before}`, 'removed item');
    await click(byText('Undo'));
    await until(`${rows}.length === ${before + 1}`, 'restored item');
    await click(`${rows}[1].querySelector('button')`);
    await until(`${rows}.length === ${before}`, 'removed item');
    await click(byText('Copy checklist'));
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copied')`, 'copy feedback');
    const copied = await clipboard();
    expect(copied === 'DELIVERABLES CHECKLIST\n\n[x] Website\n[ ] Edited item\n[ ] Added item\n\nPENDING CLIENT CONFIRMATION\n\n- Pages or screens: To be confirmed\n- Other features: To be confirmed', `Copied: ${copied}`);
  });
  await step('Pending items stay apart until the user marks them agreed', async () => {
    const pending = `document.querySelectorAll('[aria-labelledby=pending-title] li')`;
    expect((await evaluate(`${pending}.length`)) === 2 && !(await evaluate(`Boolean(${q('[aria-labelledby=pending-title] input')})`)), 'Pending items are not listed apart.');
    await type(`${pending}[0].querySelector('textarea')`, 'Pages: Home, Menu');
    await click(byText('Mark agreed'));
    await until(`${pending}.length === 1 && [...document.querySelectorAll('[role=tabpanel] input[type=checkbox]')].some((e) => e.ariaLabel === 'Mark complete: Pages: Home, Menu')`, 'agreed item');
  });
  await step('A double-click removes one item and never confirms Clear All', async () => {
    const rows = `document.querySelectorAll('[role=tabpanel] li')`;
    const before = await evaluate(`${rows}.length`);
    await click(`${rows}[1].querySelector('[title="Remove item"]')`, 2);
    await new Promise((r) => setTimeout(r, 150));
    expect((await evaluate(`${rows}.length`)) === before - 1, 'A double-click did not remove exactly one item.');
    await click(byText('Undo'));
    await until(`${rows}.length === ${before}`, 'restored item');
    await click(byText('Clear All'), 2);
    await until(`Boolean(${q('[role=alertdialog]')})`, 'confirmation');
    expect((await evaluate(`${q('#request')}.value`)) === REQUEST, 'A double-click cleared the work.');
    await click(byText('Keep my edits'));
  });
  await step('Questions are ranked, edited, left out and copied as one message', async () => {
    await tab('Questions');
    await shot('questions');
    const levels = await evaluate(`[...document.querySelectorAll('[data-level]')].map((e) => ['high', 'medium', 'low'].indexOf(e.dataset.level))`);
    expect(levels.length >= 8 && levels[0] === 0 && levels.every((l, i) => !i || l >= levels[i - 1]), `Order: ${levels}`);
    await type(q('[role=tabpanel] textarea'), 'Edited question?');
    await click(`document.querySelectorAll('[role=tabpanel] input[type=checkbox]')[1]`);
    await until(`!document.querySelectorAll('[role=tabpanel] input[type=checkbox]')[1].checked`, 'question left out');
    const left = await evaluate(`document.querySelectorAll('[role=tabpanel] textarea')[1].value`);
    await click(byText('Preview message'));
    const preview = await evaluate(`${q('#message-preview p')}.textContent`);
    await click(byText('Copy as one message'));
    await until(`[...document.querySelectorAll('[role=tabpanel] [role=status]')].some((e) => e.textContent.includes('Copied'))`, 'copy feedback');
    const copied = await clipboard();
    expect(copied.startsWith('Hi,') && copied.includes('\n1. Edited question?\n2. ') && copied.includes(`\n${levels.length - 1}. `) && !copied.includes(left) && copied.endsWith('Thank you!') && copied === preview, `Copied: ${copied}`);
  });
  await step('A refresh keeps the request, every edit and the open tab', async () => {
    const reload = async () => { await evaluate('window.__old = true'); await send('Page.reload'); await until(`!window.__old && Boolean(${q('#request')})`, 'reloaded page'); };
    await reload();
    expect((await evaluate(`${q('#request')}.value`)) === REQUEST, 'The request was lost.');
    expect((await evaluate(`${q('[role=tab][aria-selected=true]')}.textContent`)) === 'Questions', 'The open tab was lost.');
    expect(await evaluate(`${q('[role=tabpanel] textarea')}.value === 'Edited question?' && !document.querySelectorAll('[role=tabpanel] input[type=checkbox]')[1].checked`), 'A question edit was lost.');
    await tab('Brief');
    expect((await evaluate(`${q('#brief-title')}.value`)) === 'Edited title', 'The brief edit was lost.');
    await tab('Checklist');
    expect(await evaluate(`${q('[role=tabpanel] input[type=checkbox]')}.checked && [...document.querySelectorAll('[role=tabpanel] textarea')].map((t) => t.value).includes('Added item')`), 'A checklist edit was lost.');
    await reload();
    await reload();
    expect(await evaluate(`${q('[role=tab][aria-selected=true]')}.textContent === 'Checklist' && document.querySelectorAll('[role=tabpanel] li').length > 0`), 'Repeated refreshes lost the checklist.');
  });
  await step('Edits survive changing tabs and editing the request', async () => {
    await type(q('#request'), 'Another request');
    await tab('Review');
    await tab('Brief');
    expect((await evaluate(`${q('#brief-title')}.value`)) === 'Edited title', 'The brief edit was lost.');
    await tab('Questions');
    expect((await evaluate(`${q('[role=tabpanel] textarea')}.value`)) === 'Edited question?', 'The question edit was lost.');
  });
  await step('Copy failure is reported', async () => {
    await evaluate(`(() => { window.__w = navigator.clipboard.writeText; navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); document.execCommand = () => false; })()`);
    await click(byText('Copy as one message'));
    await until(`${q('[role=tabpanel]')}.textContent.includes('Copy failed')`, 'failure message');
    await evaluate(`(() => { navigator.clipboard.writeText = window.__w; delete document.execCommand; })()`);
  });
  await step('Re-analysis asks before replacing edits', async () => {
    await type(q('#request'), 'I need a logo for my cafe. Budget is $150 max.');
    await click(byText('Analyse'));
    await until(`Boolean(${q('[role=alertdialog]')})`, 'confirmation');
    await click(byText('Keep my edits'));
    await tab('Brief');
    expect((await evaluate(`${q('#brief-title')}.value`)) === 'Edited title', 'Edits were replaced without consent.');
    await click(byText('Analyse'));
    await click(byText('Replace my edits'));
    await tab('Brief');
    await until(`${q('#brief-title')}.value === 'Logo for a cafe'`, 'the new brief');
  });
  await step('Clear All resets the input and every output', async () => {
    await click(byText('Clear All'));
    await until(`${q('#request')}.value === ''`, 'empty input');
    for (const name of ['Review', 'Brief', 'Checklist', 'Questions']) {
      await tab(name);
      await until(`${q('[role=tabpanel]')}.textContent.includes('Nothing analysed yet')`, `empty ${name} tab`);
    }
    expect((await evaluate('localStorage.length')) === 0, 'A saved copy remains after Clear All.');
  });
  await step('Damaged or blocked storage never breaks the page', async () => {
    for (const bad of ['{', '{"request":7}', '{"request":"Need a website","analysed":"Need a website","brief":3}']) {
      await evaluate(`(() => { localStorage.setItem('briefready:v1', ${JSON.stringify(bad)}); window.__old = true; })()`);
      await send('Page.reload');
      await until(`!window.__old && Boolean(${q('#request')})`, 'page with damaged storage');
    }
    await evaluate(`(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; })()`);
    await type(q('#request'), 'Need a logo.');
    await until(`document.body.textContent.includes('not letting BriefReady save')`, 'warning');
    await evaluate(`(() => { Storage.prototype.setItem = window.__set; })()`);
    await click(byText('Clear All'));
  });
  await step('Example, repeated clicks, unreadable and oversized text are handled', async () => {
    await click(byText('Try an example'));
    await until(`document.querySelectorAll('blockquote').length > 0`, 'example results');
    const n = await evaluate(`document.querySelectorAll('blockquote').length`);
    await click(byText('Analyse'));
    await click(byText('Analyse'));
    expect((await evaluate(`document.querySelectorAll('blockquote').length`)) === n, 'Analysing twice changed the results.');
    for (const [text, message] of [['asdf', 'No project details were recognised'], ['मुझे वेबसाइट चाहिए', 'does not look like English'], ['x'.repeat(50001), 'too long']]) {
      await type(q('#request'), text);
      await click(byText('Analyse'));
      await until(`document.body.textContent.includes(${JSON.stringify(message)})`, message);
    }
    await click(byText('Clear All'));
  });
  await step('A different request can be analysed after clearing', async () => {
    await type(q('#request'), 'Build a mobile app with push notifications by 1 March 2027.');
    await click(byText('Analyse'));
    await until(`document.body.textContent.includes('Push notifications') || document.body.textContent.includes('push notifications')`, 'new findings');
    expect(!(await evaluate(`${q('[role=tabpanel]')}.textContent.includes('bakery')`)), 'Old results remain.');
  });
  await step('Markup in a request is shown as text, never run', async () => {
    await type(q('#request'), 'We need a website <img src=x onerror="window.hacked=1"> with <b>a blog</b>');
    await click(byText('Analyse'));
    await until(`document.body.textContent.includes('<b>a blog')`, 'markup shown as text');
    expect(!(await evaluate('window.hacked || document.querySelector("main img, main blockquote b")')), 'Markup was rendered.');
  });
  await step('Tabs work from the keyboard', async () => {
    await evaluate(`${q('[role=tab][aria-selected=true]')}.focus()`);
    await key('ArrowRight', 39);
    expect((await evaluate('document.activeElement.textContent')) === 'Questions', 'Arrow key did not move the tab.');
    await key('End', 35);
    expect((await evaluate(`${q('[role=tab][aria-selected=true]')}.textContent`)) === 'Checklist', 'End key did not reach the last tab.');
  });
  await step('Every control has an accessible name', async () => {
    for (const name of ['Review', 'Brief', 'Checklist', 'Questions']) {
      await tab(name);
      const { nodes } = await send('Accessibility.getFullAXTree');
      const bad = nodes.filter((n) => !n.ignored && ['button', 'textbox', 'checkbox', 'tab', 'link'].includes(n.role?.value) && !n.name?.value);
      expect(!bad.length, `${bad.length} unnamed controls on ${name}`);
    }
  });
  await step('Desktop, tablet and phone layouts fit without sideways scrolling', async () => {
    await click(byText('Clear All'));
    await type(q('#request'), REQUEST);
    await click(byText('Analyse'));
    for (const [width, height] of [[1360, 850], [1024, 768], [768, 1024], [375, 812], [320, 640]]) {
      await viewport(width, height);
      for (const name of ['Review', 'Brief', 'Checklist', 'Questions']) {
        await tab(name);
        const over = await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth');
        expect(over <= 0, `${name} overflows by ${over}px at ${width}px`);
      }
      const stacked = await evaluate(`(() => { const [a, b] = document.querySelectorAll('main > section'); return b.getBoundingClientRect().top >= a.getBoundingClientRect().bottom; })()`);
      expect(stacked === width < 1024, `Unexpected panel arrangement at ${width}px`);
      if (width === 375) {
        await tab('Review');
        await click(q('[id^=trace-]'));
        await until(`document.activeElement.textContent.includes('Back to finding')`, 'focus on the way back');
        const inView = `(() => { const r = document.querySelector('mark').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })()`;
        await until(inView, 'highlight in view on a phone');
        await shot('phone-trace');
        await click(byText('Back to finding'));
        await until(`document.activeElement.id.startsWith('trace-')`, 'return to the finding');
        await click(q('[aria-label="Remove highlight"]'));
        await evaluate('window.scrollTo(0, document.querySelectorAll("main > section")[1].offsetTop - 8)');
        await shot('phone');
      }
    }
  });
  await step('Nothing is sent over the network after the page loads', async () => {
    const origin = new URL(url).origin;
    const extra = requests.filter((r) => !/^GET (?:about:|data:)/.test(r) && !(r.startsWith(`GET ${origin}/`) && !r.includes('?')));
    expect(!extra.length, extra.join(', '));
    const blocked = await evaluate(`fetch('https://example.com/').then(() => false, () => true)`);
    expect(blocked, 'The page is able to open network connections.');
  });
  // The blocked fetch above logs an expected policy message.
  const real = problems.filter((p) => !/example\.com/.test(p));
  await step('No errors in the browser console', async () => expect(!real.length, real.join('\n      ')));
} finally {
  const failed = results.filter(([, ok]) => !ok).length;
  console.log(`\n${results.length - failed} of ${results.length} checks passed at ${url}`);
  process.exitCode = failed ? 1 : 0;
  await raw('Browser.close').catch(() => {});
  await new Promise((r) => (browser.exitCode === null ? browser.once('exit', r) : r()));
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temporary folder */ }
}
