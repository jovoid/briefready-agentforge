/**
 * End-to-end check of the whole workflow in a real headless browser, using
 * genuine mouse, keyboard and clipboard events. No extra dependencies: it
 * drives an installed Edge or Chrome over the DevTools protocol.
 *
 *   npm run build && npm run preview     (in one terminal)
 *   npm run e2e                          (local preview)
 *   npm run e2e -- https://example.app   (any deployed copy)
 *
 * Add --screenshots to refresh docs/screenshots.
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
  // Tracing scrolls the page smoothly, so wait until the target stops moving.
  const p = await evaluate(`(async () => {
    const e = ${target};
    e.scrollIntoView({ block: 'center', behavior: 'instant' });
    let r = e.getBoundingClientRect();
    for (let still = 0, i = 0; still < 3 && i < 60; i++) {
      await new Promise((done) => setTimeout(done, 16));
      const now = e.getBoundingClientRect();
      still = now.x === r.x && now.y === r.y ? still + 1 : 0;
      r = now;
    }
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  const guarded = await evaluate(`(() => { const e = ${target}; return Boolean(e.closest('main > section:first-child') || e.getAttribute('aria-label')?.startsWith('Remove: ')); })()`);
  if (guarded) await new Promise((r) => setTimeout(r, Math.max(0, guardedAt + 400 - Date.now())));
  // A double-click sends both clicks to the same place, whatever is there by then.
  for (let n = 1; n <= times; n++) for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: n });
  if (guarded) guardedAt = Date.now();
}
const key = async (name, code, modifiers = 0) => {
  for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: name, code: name === ' ' ? 'Space' : name.length === 1 ? `Key${name.toUpperCase()}` : name, windowsVirtualKeyCode: code, modifiers, ...(name === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) });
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
  const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  writeFileSync(new URL(`../docs/screenshots/${name}.png`, import.meta.url), Buffer.from(data, 'base64'));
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
    await click(byText('Copy checklist'));
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copied')`, 'copy feedback');
    const copied = await clipboard();
    expect(copied === 'DELIVERABLES CHECKLIST\n\n[x] Website\n[ ] Edited item\n[ ] Added item\n\nPENDING CLIENT CONFIRMATION\n\n- Pages or screens: To be confirmed\n- Other features: To be confirmed', `Copied: ${copied}`);
  });
  await step('Questions can be edited and copied', async () => {
    await tab('Questions');
    await shot('questions');
    const count = await evaluate(`document.querySelectorAll('[role=tabpanel] textarea').length`);
    expect(count >= 8, `${count} questions`);
    await type(q('[role=tabpanel] textarea'), 'Edited question?');
    await click(byText('Copy as one message'));
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copied')`, 'copy feedback');
    const copied = await clipboard();
    expect(copied.startsWith('Hi,\n\nThank you for sharing the brief.') && copied.includes('To confirm before we start:\n1. Edited question?\n2. ') && copied.includes(`\n${count}. `) && copied.endsWith('share the plan.'), `Copied: ${copied}`);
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
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copy failed')`, 'failure message');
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
    expect((await evaluate('document.activeElement.textContent')) === 'Brief', 'Arrow key did not move the tab.');
    await key('End', 35);
    expect((await evaluate(`${q('[role=tab][aria-selected=true]')}.textContent`)) === 'Questions', 'End key did not reach the last tab.');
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
        await evaluate('window.scrollTo(0, document.querySelectorAll("main > section")[1].offsetTop - 8)');
        await shot('phone');
      }
    }
  });
  // Click-to-trace. The request view must hold the whole text, with one mark in it.
  const card = (name) => `[...document.querySelectorAll('#output-panel li')].find((li) => li.querySelector('h4')?.textContent === ${JSON.stringify(name)})`;
  const cardButton = (name) => `${card(name)}?.querySelector('button[aria-pressed]')`;
  const traced = () => evaluate(`(() => {
    const m = document.querySelector('#request-view mark');
    if (!m) return null;
    const view = m.parentElement;
    const before = document.createRange();
    before.setStart(view, 0);
    before.setEndBefore(m);
    return { quote: m.textContent, start: before.toString().length, text: view.textContent, bar: document.querySelector('#request-view [role=status]').textContent, marks: view.querySelectorAll('mark').length, pressed: [...document.querySelectorAll('#output-panel li button[aria-pressed=true]')].map((b) => b.closest('li').querySelector('h4').textContent) };
  })()`);
  const analyseText = async (text) => {
    await click(byText('Clear All'));
    await until(`${q('#request')}.value === ''`, 'the cleared request');
    await type(q('#request'), text);
    await click(byText('Analyse'));
    await until(`document.querySelectorAll('#output-panel li h4').length > 0`, 'findings');
  };
  const noTrace = (text) => until(`!document.querySelector('mark') && !${q('#request')}.hidden && ${q('#request')}.value === ${JSON.stringify(text)} && !document.querySelector('#output-panel li button[aria-pressed=true]')`, 'the plain text box with the full text');
  const markInView = `(() => { const m = document.querySelector('#request-view mark'); if (!m) return false; const r = m.getBoundingClientRect(); const v = m.parentElement.getBoundingClientRect(); return r.top >= Math.max(0, v.top) - 1 && r.bottom <= Math.min(innerHeight, v.bottom) + 1; })()`;
  await viewport(1360, 850);
  await step('Trace: every quoted finding highlights its exact words and range', async () => {
    await analyseText(REQUEST);
    const cards = await evaluate(`[...document.querySelectorAll('#output-panel li')].filter((li) => li.querySelector('blockquote')).map((li) => [li.querySelector('h4').textContent, li.querySelector('blockquote p').textContent.slice(1, -1), ...li.querySelector('blockquote footer').textContent.match(/\\d+/g).map(Number)])`);
    expect(cards.length === 11, `${cards.length} quoted findings`);
    for (const [name, quote, start, end] of cards) {
      await click(`${card(name)}.querySelector('blockquote')`);
      await until(`${cardButton(name)}?.getAttribute('aria-pressed') === 'true'`, `${name} selected`);
      const t = await traced();
      expect(t.quote === quote && t.start === start && t.text === REQUEST && t.marks === 1, `${name}: marked “${t.quote}” at ${t.start}`);
      expect(t.bar.includes(`(chars ${start}–${end})`) && t.bar.includes(quote), `The bar reads: ${t.bar}`);
      expect(t.pressed.length === 1, `${t.pressed.length} cards look selected`);
    }
    const [last] = cards.at(-1);
    await click(cardButton(last));
    await noTrace(REQUEST);
  });
  await step('Trace: a repeated phrase highlights the right occurrence', async () => {
    const text = 'We run a modern art gallery.\n\nWe need a modern website.';
    await analyseText(text);
    await click(cardButton('Style: modern'));
    const t = await traced();
    expect(t.quote === 'modern' && t.start === text.lastIndexOf('modern') && t.start !== text.indexOf('modern') && t.text === text, `Marked at ${t.start}`);
  });
  await step('Trace: Enter, Space and Escape work from the keyboard', async () => {
    await analyseText(REQUEST);
    await evaluate(`${cardButton('Deadline')}.focus()`);
    await key('Enter', 13);
    expect((await traced())?.quote === 'definitely before 15 January', 'Enter did not select the finding.');
    await key('Escape', 27);
    await noTrace(REQUEST);
    expect(await evaluate(`document.activeElement === ${cardButton('Deadline')}`), 'Focus left the finding.');
    await key(' ', 32);
    expect((await traced())?.quote === 'definitely before 15 January', 'Space did not select the finding.');
    await key(' ', 32);
    await noTrace(REQUEST);
  });
  await step('Trace: Missing findings cannot be selected', async () => {
    const missing = await evaluate(`[...document.querySelectorAll('#output-panel li')].filter((li) => li.querySelector('h4 + span')?.textContent === 'Missing').map((li) => [li.querySelector('h4').textContent, li.querySelectorAll('button').length])`);
    expect(missing.length === 7 && missing.every(([, n]) => n === 0), `Missing cards: ${JSON.stringify(missing)}`);
    await click(card(missing[0][0]));
    await noTrace(REQUEST);
  });
  await step('Trace: the view can always be left, with focus in a useful place', async () => {
    await click(cardButton('Budget'));
    await click(byText('Clear highlight'));
    await noTrace(REQUEST);
    expect(await evaluate(`document.activeElement === ${cardButton('Budget')}`), 'Clear highlight did not return to the finding.');
    await click(cardButton('Budget'));
    await tab('Brief');
    expect((await traced())?.quote === 'Budget around 30k', 'Changing tab lost the highlight.');
    await click(q('#request-view [role=region]'));
    expect((await traced())?.text === REQUEST, 'Clicking the text changed it.');
    await key('Escape', 27);
    await noTrace(REQUEST);
    await tab('Review');
    await click(cardButton('Budget'));
    await click(byText('Clear All'));
    await noTrace('');
    expect(await evaluate(`document.activeElement === ${q('#request')}`), 'Clear All did not focus the empty text box.');
  });
  await step('Trace: editing the text stops tracing until it is analysed again', async () => {
    await analyseText(REQUEST);
    await click(cardButton('Budget'));
    await click(byText('Back to editing'));
    await noTrace(REQUEST);
    expect(await evaluate(`document.activeElement === ${q('#request')}`), 'Back to editing did not focus the text box.');
    await type(q('#request'), `Hello. ${REQUEST}`);
    await until(`document.querySelector('#output-panel').textContent.includes('Text changed — analyse again to trace quotes')`, 'the notice');
    expect(!(await evaluate(`document.querySelectorAll('#output-panel li button').length`)), 'Old findings can still be traced.');
    await click(card('Budget'));
    await noTrace(`Hello. ${REQUEST}`);
    await click(byText('Analyse'));
    await click(cardButton('Budget'));
    const t = await traced();
    expect(t.quote === 'Budget around 30k' && t.start === `Hello. ${REQUEST}`.indexOf('Budget'), `Marked “${t.quote}” at ${t.start}`);
    await click(byText('Analyse'));
    await noTrace(`Hello. ${REQUEST}`);
  });
  await step('Trace: the highlight is on screen and nothing overflows at any width', async () => {
    const long = `${'We are a family business with many happy regular customers.\n'.repeat(60)}${REQUEST}`;
    for (const [width, height] of [[1360, 850], [1024, 768], [768, 1024], [375, 812], [320, 640]]) {
      await viewport(width, height);
      for (const text of [REQUEST, long]) {
        await analyseText(text);
        await click(cardButton('Budget'));
        await until(markInView, `the highlight at ${width}px`);
        const t = await traced();
        expect(t.quote === 'Budget around 30k' && t.text === text, `Marked “${t.quote}”`);
        const over = await evaluate(`Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, (({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)(document.querySelector('#request-view [role=region]')))`);
        expect(over <= 0, `Overflows by ${over}px at ${width}px`);
      }
    }
    await viewport(1360, 850);
  });
  // Impact ranking and the one-message copy.
  const question = (n) => `document.querySelectorAll('#output-panel ol > li')[${n - 1}].querySelector('textarea')`;
  const preview = '#message-preview';
  await step('Questions: impact order, badges and reasons are visible', async () => {
    await analyseText(REQUEST);
    await tab('Questions');
    const rows = await evaluate(`[...document.querySelectorAll('#output-panel ol > li')].map((li) => [li.querySelector('textarea').value, li.innerText])`);
    const tiers = rows.map(([, text]) => /(High|Medium|Standard) impact/.exec(text)?.[1]);
    expect(tiers.join() === 'High,High,High,High,Medium,Medium,Medium,Medium,Standard,Standard,Standard,Standard', tiers.join());
    expect(rows.every(([, text]) => /Affects (scope|deadline|cost)/.test(text) && /Unclear|Missing/.test(text)), 'A reason or status is not visible.');
    const at = (words) => rows.findIndex(([value]) => value.includes(words));
    expect([at('15 January'), at('Which pages'), at('Online ordering'), at('Budget around 30k')].join() === '0,1,2,3' && at('modern') > 3, 'The most important questions are not first.');
    expect(await evaluate(`document.querySelector('#output-panel').innerText.includes('Ordered by impact on scope, deadline and cost.') && document.querySelector('#output-panel').innerText.includes('12 questions for 14 Unclear or Missing points')`), 'The order or coverage line is missing.');
  });
  await step('Questions: the message keeps edits, skips blanks and renumbers', async () => {
    await type(question(3), 'Must online ordering be ready at launch?');
    expect(await evaluate(`document.activeElement === ${question(3)}`), 'Editing lost focus or changed the order.');
    await type(question(2), '   ');
    await click(byText('Copy as one message'));
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.includes('Copied')`, 'copy feedback');
    const copied = await clipboard();
    expect(copied.includes('\n2. Must online ordering be ready at launch?\n3. You mentioned “Budget around 30k”'), `Copied: ${copied}`);
    expect(copied.match(/^\d+(?=\. \S)/gm).join() === '1,2,3,4,5,6,7,8,9,10,11' && !/^\d+\.\s*$/m.test(copied), `Copied: ${copied}`);
    expect(['To confirm before we start:', 'Needed to plan the work:', 'Also helpful to clarify:'].every((h) => copied.includes(`\n\n${h}\n`)), 'A group heading is missing.');
  });
  await step('Questions: the preview opens and closes by mouse and keyboard, and matches the copy', async () => {
    const shown = `${q(preview)}.offsetHeight > 0`;
    expect(!(await evaluate(shown)), 'The preview starts open.');
    await click(byText('Preview message'));
    await until(shown, 'the preview');
    expect((await evaluate(`${q(preview)}.textContent`)) === (await clipboard()), 'The preview differs from the copied message.');
    await type(question(1), 'Is it <b>January</b> 2027?');
    await until(`${q(preview)}.textContent.includes('1. Is it <b>January</b> 2027?') && !${q(preview)}.querySelector('b')`, 'the edit as plain text in the preview');
    await evaluate(`${byText('Preview message')}.focus()`);
    await key('Enter', 13);
    await until(`!(${shown}) && ${byText('Preview message')}.getAttribute('aria-expanded') === 'false'`, 'the closed preview');
    await key(' ', 32);
    await until(shown, 'the preview again');
    for (let n = 1; n <= 12; n++) await type(question(n), ' ');
    await until(`${byText('Copy as one message')}.disabled && document.querySelector('#output-panel').textContent.includes('Every question is blank')`, 'the blank message notice');
  });
  await step('Questions: nothing overflows at any width with the preview open', async () => {
    await click(byText('Analyse'));
    await click(byText('Replace my edits'));
    await tab('Questions');
    await click(byText('Preview message'));
    for (const [width, height] of [[1360, 850], [1024, 768], [768, 1024], [375, 812], [320, 640]]) {
      await viewport(width, height);
      const over = await evaluate(`(() => {
        const panel = document.querySelector('#output-panel');
        const edge = panel.getBoundingClientRect().right;
        return [document.documentElement.scrollWidth > document.documentElement.clientWidth && 'page', ...[...panel.querySelectorAll('li *, button, #message-preview p')].filter((e) => e.getBoundingClientRect().right > edge + 0.5).map((e) => e.textContent.slice(0, 30) || e.tagName)].filter(Boolean);
      })()`);
      expect(!over.length, `Overflows at ${width}px: ${over}`);
    }
    await viewport(1360, 850);
  });
  // Autosave, recovery and rough handling.
  const KEY = 'briefready_state_v1';
  const stored = () => evaluate(`localStorage.getItem('${KEY}')`);
  const reload = async () => {
    await evaluate('window.__old = true');
    await send('Page.reload');
    await until(`!window.__old && Boolean(${q('#request')})`, 'the reloaded page');
  };
  const clearAll = async () => {
    await click(byText('Clear All'));
    if (await evaluate(`Boolean(${q('[role=alertdialog]')})`)) await click(byText('Clear everything'));
    await until(`${q('#request')}.value === '' && document.body.textContent.includes('Nothing analysed yet')`, 'the empty page');
  };
  const openTab = `${q('[role=tab][aria-selected=true]')}.textContent`;
  await step('Autosave: the request, edits, open tab and warning survive a refresh', async () => {
    await analyseText(REQUEST);
    await tab('Brief');
    await type(q('#brief-title'), 'Saved title');
    await tab('Checklist');
    const rows = `document.querySelectorAll('[role=tabpanel] li')`;
    await click(q('[role=tabpanel] input[type=checkbox]'));
    await type(`${rows}[1].querySelector('textarea')`, 'Saved item');
    await type(`${rows}[3].querySelector('textarea')`, 'Saved pending item');
    await click(`${rows}[2].querySelector('button')`);
    await type(q('#new-item'), 'Added before refresh');
    await key('Enter', 13);
    const list = () => evaluate(`[...document.querySelectorAll('[role=tabpanel] li')].map((li) => [li.querySelector('textarea').value, li.querySelector('input')?.checked ?? null])`);
    const before = JSON.stringify(await list());
    await tab('Questions');
    await type(question(2), 'Saved question?');
    await type(q('#request'), `${REQUEST} Thanks!`);
    await reload();
    expect((await evaluate(openTab)) === 'Questions', 'The open tab was not restored.');
    expect((await evaluate(`${q('#request')}.value`)) === `${REQUEST} Thanks!`, 'The request was not restored.');
    expect(await evaluate(`document.body.textContent.includes('You changed the request.')`), 'The outdated-results warning was lost.');
    expect((await evaluate(`${question(2)}.value`)) === 'Saved question?', 'The question edit was lost.');
    await tab('Checklist');
    expect(JSON.stringify(await list()) === before && before.includes('Saved pending item') && before.includes('Added before refresh'), `Checklist: ${before} became ${JSON.stringify(await list())}`);
    await tab('Brief');
    expect((await evaluate(`${q('#brief-title')}.value`)) === 'Saved title', 'The brief edit was lost.');
    await click(byText('Analyse'));
    await until(`Boolean(${q('[role=alertdialog]')})`, 'the warning before replacing restored edits');
    await click(byText('Keep my edits'));
  });
  await step('Autosave: a highlight does not survive a refresh, and quotes still match', async () => {
    await clearAll();
    await analyseText(REQUEST);
    await click(cardButton('Contact form'));
    await until(`Boolean(${q('#request-view mark')})`, 'the highlight');
    await reload();
    await noTrace(REQUEST);
    const shown = await evaluate(`[...document.querySelectorAll('blockquote')].map((b) => [b.querySelector('p').textContent.slice(1, -1), ...b.querySelector('footer').textContent.match(/\\d+/g).map(Number)])`);
    expect(shown.length === 11 && shown.every(([quote, a, b]) => REQUEST.slice(a, b) === quote), 'A restored quote does not match.');
  });
  await step('Autosave: Clear All deletes the saved copy', async () => {
    expect((await stored())?.includes('bakery'), 'Nothing was saved.');
    await clearAll();
    expect((await stored()) === null, 'The saved copy is still there.');
    await reload();
    expect(await evaluate(`${q('#request')}.value === '' && document.body.textContent.includes('Nothing analysed yet') && Boolean(${byText('Use an example')})`), 'The page is not empty after a refresh.');
  });
  await step('Autosave: damaged saved data is removed and the app opens empty', async () => {
    for (const bad of ['{not json', '[]', '{"version":1}', '{"version":99,"requestText":"old"}']) {
      await evaluate(`localStorage.setItem('${KEY}', ${JSON.stringify(bad)})`);
      await reload();
      expect(await evaluate(`${q('#request')}.value === '' && document.body.textContent.includes('Nothing analysed yet')`), `Did not recover from ${bad}`);
      expect((await stored()) === null, `Kept ${bad}`);
    }
    expect(await evaluate(`${q('footer')}.textContent.includes('saves automatically in this browser')`), 'The footer does not mention autosave.');
  });
  await step('Autosave: the app works, and says so, when storage is blocked or full', async () => {
    for (const source of [
      `Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied', 'SecurityError'); } });`,
      `Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };`,
    ]) {
      const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', { source });
      await reload();
      await until(`${q('footer')}.textContent.includes('Autosave is not available')`, 'the storage warning');
      await type(q('#request'), REQUEST);
      await click(byText('Analyse'));
      await until(`document.querySelectorAll('blockquote').length === 11`, 'findings without storage');
      await tab('Brief');
      await type(q('#brief-title'), 'Kept in memory');
      await tab('Review');
      await tab('Brief');
      expect((await evaluate(`${q('#brief-title')}.value`)) === 'Kept in memory', 'Work was lost while the page was open.');
      await clearAll();
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
    }
    await reload();
  });
  await step('Double-clicks: Example, Analyse, Clear All, Add, Remove and Copy act once', async () => {
    await click(byText('Use an example'), 2);
    await until(`document.querySelectorAll('blockquote').length === 11`, 'the analysed example');
    expect((await evaluate(`${q('#request')}.value`)) === REQUEST, 'The example is wrong.');
    await click(byText('Analyse'), 2);
    expect((await evaluate(`document.querySelectorAll('blockquote').length`)) === 11 && !(await evaluate(`Boolean(${q('[role=alertdialog]')})`)), 'Analysing twice changed the results.');
    await tab('Checklist');
    const rows = `document.querySelectorAll('[role=tabpanel] li')`;
    const before = await evaluate(`${rows}.length`);
    await type(q('#new-item'), 'Once only');
    await click(byText('Add item'), 2);
    await until(`${rows}.length === ${before + 1}`, 'one added item');
    await click(`${rows}[0].querySelector('button')`, 2);
    await until(`${rows}.length === ${before}`, 'one removed item');
    await new Promise((r) => setTimeout(r, 100));
    expect((await evaluate(`${rows}.length`)) === before, 'A double-click removed two items.');
    await click(byText('Copy checklist'), 2);
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.trim() === 'Copied'`, 'one copy message');
    expect((await clipboard()).split('Once only').length === 2, 'The copied list is wrong.');
    await tab('Questions');
    await click(byText('Copy as one message'), 2);
    await until(`${q('[role=tabpanel] [role=status]')}.textContent.trim() === 'Copied'`, 'one copy message');
    for (const name of ['Analyse', 'Clear All']) {
      await click(byText(name), 2);
      await until(`Boolean(${q('[role=alertdialog]')})`, `the question after double-clicking ${name}`);
      await new Promise((r) => setTimeout(r, 100));
      expect((await evaluate(`Boolean(${q('[role=alertdialog]')}) && ${q('#request')}.value`)) === REQUEST, `Double-clicking ${name} answered its own question.`);
      await click(byText('Keep my edits'));
    }
    await click(byText('Clear All'));
    await click(byText('Clear everything'), 2);
    await until(`${q('#request')}.value === ''`, 'the cleared page');
    await new Promise((r) => setTimeout(r, 100));
    expect((await evaluate(`${q('#request')}.value === '' && !document.querySelector('[role=alert]')`)), 'The second click pressed another button.');
  });
  await step('Empty, symbol-only and gibberish input never breaks or wipes work', async () => {
    await analyseText(REQUEST);
    await tab('Brief');
    await type(q('#brief-title'), 'Still here');
    for (const text of ['   \n  ', '!!! ??? ...', '🚀✨🎉']) {
      await type(q('#request'), text);
      await click(byText('Analyse'));
      await until(`${q('[role=alert]')}?.textContent.includes('There is no text to analyse')`, `a message for ${JSON.stringify(text)}`);
      expect((await evaluate(`${q('#brief-title')}.value`)) === 'Still here', 'The brief was lost.');
    }
    await clearAll();
    await analyseText('asdf qwer zxcv ;;; 🚀 lkj');
    expect((await evaluate(`document.querySelectorAll('blockquote').length`)) === 0, 'Gibberish produced a quote.');
    for (const name of ['Brief', 'Checklist', 'Questions']) {
      await tab(name);
      expect((await evaluate(`${q('#output-panel')}.innerText.trim().length`)) > 20, `${name} is blank.`);
    }
  });
  await step('Over 20,000 characters stay responsive, and survive a refresh', async () => {
    const long = `${REQUEST}\n\n`.repeat(90) + 'on 5 March 2027 and '.repeat(100);
    expect(long.length > 20000, 'Too short.');
    await clearAll();
    await type(q('#request'), long);
    // Clear All was just pressed, so wait until the double-click guard ends.
    await new Promise((r) => setTimeout(r, 400));
    const ms = await evaluate(`(async () => { const t = performance.now(); ${byText('Analyse')}.click(); while (!document.querySelector('blockquote') && performance.now() - t < 10000) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; })()`);
    expect(ms < 3000, `Analysis and drawing took ${Math.round(ms)} ms.`);
    await click(cardButton('Contact form'));
    await until(markInView, 'the highlight in a long request');
    await reload();
    expect((await evaluate(`${q('#request')}.value`)) === long, 'The long request was not restored.');
    await clearAll();
  });
  await step('Script tags stay plain text in every tab, the highlight and the preview', async () => {
    const nasty = `<script>window.hacked = 1</script> <b>Need a landing page</b> 🚀✨ with <img src=x onerror="window.hacked=2"> a contact form maybe. Budget: around €1,200 <i>max</i>.`;
    await analyseText(nasty);
    for (const name of ['Contact form', 'Landing page']) {
      await click(cardButton(name));
      await until(`${q('#request-view mark')}?.parentElement.textContent === ${JSON.stringify(nasty)}`, 'the whole text in the highlight');
    }
    for (const name of ['Brief', 'Checklist', 'Questions']) {
      await tab(name);
      if (name === 'Brief') await type(q('#brief-title'), nasty);
      if (name === 'Questions') {
        await type(question(1), nasty);
        await click(byText('Preview message'));
        await until(`${q(preview)}.textContent.includes(${JSON.stringify(nasty)})`, 'markup as text in the preview');
      }
      expect(!(await evaluate(`Boolean(window.hacked || document.querySelector('main script, main img, main b, main i'))`)), `Markup ran or was drawn on ${name}.`);
    }
    await reload();
    expect(!(await evaluate(`Boolean(window.hacked || document.querySelector('main script, main img, main b, main i'))`)), 'Markup ran after a refresh.');
    await clearAll();
  });
  await step('Restored work and the empty page fit at every width', async () => {
    for (const empty of [true, false]) {
      if (!empty) await click(byText('Use an example'));
      for (const [width, height] of [[1360, 850], [1024, 768], [768, 1024], [375, 812], [320, 640]]) {
        await viewport(width, height);
        await reload();
        expect((await evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')) <= 0, `Overflows at ${width}px`);
        expect((await evaluate('scrollY')) === 0, `A refresh moved the page at ${width}px`);
      }
      await viewport(1360, 850);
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
  // The connection may close before it replies, so wait for the exit instead.
  raw('Browser.close').catch(() => {});
  await new Promise((r) => (browser.exitCode === null ? browser.once('exit', r) : r()));
  try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* temporary folder */ }
}
