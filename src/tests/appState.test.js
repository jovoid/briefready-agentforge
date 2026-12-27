import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ChecklistEditor from '../components/ChecklistEditor.jsx';
import QuestionsPanel from '../components/QuestionsPanel.jsx';
import RequestInput from '../components/RequestInput.jsx';
import ReviewPanel from '../components/ReviewPanel.jsx';
import { EXAMPLE_REQUEST } from '../data/example.js';
import { initialState, isStale, reducer } from '../state/appState.js';
import { copyText } from '../state/copyText.js';

const run = (actions, from = initialState) => actions.reduce(reducer, from);
const analysed = run([{ type: 'request', text: 'Need a website with a contact form.' }, { type: 'analyse' }]);

describe('application state', () => {
  it('rejects an empty request without losing the text', () => {
    const s = run([{ type: 'request', text: '  \n ' }, { type: 'analyse' }]);
    expect(s.error).toMatch(/no text/);
    expect(s.request).toBe('  \n ');
    expect(s.analysis).toBeNull();
  });
  it('fills all outputs on analysis', () => {
    expect(analysed.brief.length).toBeGreaterThan(0);
    expect(analysed.checklist.length).toBeGreaterThan(0);
    expect(analysed.questions.length).toBeGreaterThan(0);
    expect(analysed.edited).toBe(false);
  });
  it('keeps edits when something unrelated changes', () => {
    const s = run([
      { type: 'editBrief', id: 'title', value: 'My title' },
      { type: 'editQuestion', id: 'q1', text: 'My question?' },
      { type: 'editItem', id: 'c1', text: 'My item' },
      { type: 'toggleItem', id: 'c1', done: true },
      { type: 'request', text: 'Something else' },
    ], analysed);
    expect(s.brief.find((b) => b.id === 'title').value).toBe('My title');
    expect(s.questions[0].text).toBe('My question?');
    expect(s.checklist[0]).toMatchObject({ text: 'My item', done: true });
    expect(s.analysis.text).toBe('Need a website with a contact form.');
  });
  it('adds and removes checklist items with unique ids', () => {
    const s = run([{ type: 'addItem', text: 'A' }, { type: 'addItem', text: 'B' }, { type: 'removeItem', id: 'added-1' }, { type: 'addItem', text: 'C' }], analysed);
    expect(s.checklist.slice(-2).map((i) => i.text)).toEqual(['B', 'C']);
    expect(new Set(s.checklist.map((i) => i.id)).size).toBe(s.checklist.length);
  });
  it('clears everything', () => expect(reducer(run([{ type: 'addItem', text: 'A' }], analysed), { type: 'clear' })).toEqual(initialState));
  it('replaces old results when another request is analysed', () => {
    const s = run([{ type: 'editBrief', id: 'title', value: 'Old' }, { type: 'request', text: 'I need a logo.' }, { type: 'analyse' }], analysed);
    expect(s.brief.find((b) => b.id === 'title').value).toBe('Logo');
    expect(s.checklist.map((c) => c.text)).not.toContain('Contact form');
    expect(s.edited).toBe(false);
  });
});

describe('click-to-trace', () => {
  const REPEATED = 'We run a modern art gallery. We need a modern website.';
  const at = (text) => run([{ type: 'request', text }, { type: 'analyse' }]);
  const state = at(REPEATED);
  const style = state.analysis.findings.find((f) => f.name === 'Style: modern');
  const website = state.analysis.findings.find((f) => f.name === 'Website');
  const traced = reducer(state, { type: 'trace', id: style.id });
  const requestBox = (s) => renderToStaticMarkup(createElement(RequestInput, { state: s, dispatch() {}, inputRef: { current: null } }));
  const review = (s) => renderToStaticMarkup(createElement(ReviewPanel, { analysis: s.analysis, trace: s.trace, stale: isStale(s), dispatch() {} }));

  it('selects a finding by its exact position, not by its first match', () => {
    expect(traced.trace).toEqual({ id: style.id, status: 'unclear', label: 'Style: modern', start: 39, end: 45 });
    expect(REPEATED.indexOf('modern')).toBe(9);
    expect(traced.request).toBe(REPEATED);
  });
  it('switches between findings, and selecting one twice turns it off', () => {
    expect(reducer(traced, { type: 'trace', id: website.id }).trace.id).toBe(website.id);
    expect(reducer(traced, { type: 'trace', id: style.id }).trace).toBeNull();
    expect(reducer(traced, { type: 'clearTrace' })).toEqual(state);
  });
  it('is cleared by editing, analysing again and Clear All, but not by other edits', () => {
    for (const action of [{ type: 'request', text: `${REPEATED} Thanks` }, { type: 'analyse' }, { type: 'clear' }]) expect(reducer(traced, action).trace, action.type).toBeNull();
    expect(reducer(traced, { type: 'editBrief', id: 'title', value: 'X' }).trace).toEqual(traced.trace);
  });
  it('ignores Missing, unknown and outdated findings', () => {
    const missing = state.analysis.findings.find((f) => f.status === 'missing');
    for (const id of [missing.id, 'f999']) expect(reducer(state, { type: 'trace', id })).toBe(state);
    const edited = reducer(state, { type: 'request', text: `Hi. ${REPEATED}` });
    expect(isStale(edited)).toBe(true);
    expect(reducer(edited, { type: 'trace', id: style.id })).toBe(edited);
    expect(reducer(initialState, { type: 'trace', id: 'f1' })).toBe(initialState);
  });
  it('marks the exact words and keeps the rest of the text unchanged', () => {
    const html = requestBox(traced);
    expect(html).toContain('We run a modern art gallery. We need a <mark class="trace-mark trace-unclear">modern</mark> website.');
    expect(html).toContain('<textarea id="request" hidden=""');
    expect(html.replace(/<!-- -->/g, '')).toContain('(chars 39–45)');
    expect(requestBox(state)).not.toMatch(/<mark|hidden=""/);
  });
  it('escapes markup and keeps line breaks and spacing', () => {
    const s = at('<b>Hi</b>\n\n  We need   a website.');
    const html = requestBox(reducer(s, { type: 'trace', id: s.analysis.findings.find((f) => f.name === 'Website').id }));
    expect(html).toContain('&lt;b&gt;Hi&lt;/b&gt;\n\n  We <mark class="trace-mark trace-confirmed">need   a website</mark>.');
  });
  it('offers a trace on every quoted finding, and on none once the text changes', () => {
    const buttons = (html) => (html.match(/aria-pressed="(?:true|false)" aria-label="Trace in request: /g) ?? []).length;
    const quoted = state.analysis.findings.filter((f) => f.status !== 'missing').length;
    expect(buttons(review(state))).toBe(quoted);
    expect(review(traced).match(/Showing in request/g)).toHaveLength(1);
    const html = review(reducer(traced, { type: 'request', text: 'Changed' }));
    expect(buttons(html)).toBe(0);
    expect(html).toContain('Text changed — analyse again to trace quotes');
  });
});

describe('bakery example on screen', () => {
  const bakery = run([{ type: 'request', text: EXAMPLE_REQUEST }, { type: 'analyse' }]);
  const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  const checklist = (state) => renderToStaticMarkup(createElement(ChecklistEditor, { checklist: state.checklist, dispatch() {} }));

  it('counts and ticks only confirmed checklist items', () => {
    const html = checklist(run([{ type: 'toggleItem', id: 'c1', done: true }], bakery));
    expect(text(html)).toContain('1 of 3 confirmed items complete');
    const [agreed, pending] = html.split('Pending client confirmation');
    expect(agreed.match(/type="checkbox"/g)).toHaveLength(3);
    expect(agreed).not.toContain('To be confirmed');
    expect(pending).not.toContain('checkbox');
    expect(pending.match(/<textarea/g)).toHaveLength(2);
    expect(pending.match(/aria-label="Remove: /g)).toHaveLength(2);
  });
  it('counts added items and hides the pending section once it is empty', () => {
    const pending = bakery.checklist.filter((i) => i.unresolved).map((i) => ({ type: 'removeItem', id: i.id }));
    const html = checklist(run([{ type: 'addItem', text: 'Extra' }, ...pending], bakery));
    expect(text(html)).toContain('0 of 4 confirmed items complete');
    expect(html).not.toContain('Pending client confirmation');
  });
  it('shows the question coverage from the engine', () => {
    const html = renderToStaticMarkup(createElement(QuestionsPanel, { questions: bakery.questions, coverage: bakery.analysis.coverage, dispatch() {} }));
    expect(text(html)).toContain('12 questions for 14 Unclear or Missing points');
    expect(html).not.toContain('One question for each');
  });
  it('shows impact, reasons and a closed preview, and blocks copying an empty message', () => {
    const panel = (state) => renderToStaticMarkup(createElement(QuestionsPanel, { questions: state.questions, coverage: state.analysis.coverage, dispatch() {} }));
    const html = panel(bakery);
    for (const [label, n] of [['High impact', 4], ['Medium impact', 4], ['Standard impact', 4]]) expect(html.split(label).length - 1, label).toBe(n);
    for (const q of bakery.questions) expect(html).toContain(q.impactReason);
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/id="message-preview"[^>]* hidden=""/);
    const blank = panel(run(bakery.questions.map((q) => ({ type: 'editQuestion', id: q.id, text: ' ' })), bakery));
    expect(blank).toContain('Every question is blank');
    expect(blank).toMatch(/<button[^>]* disabled=""[^>]*>(?:(?!<\/button>).)*Copy as one message/);
  });
  it('keeps the order and ranking while a question is edited', () => {
    const edited = run([{ type: 'editQuestion', id: 'q4', text: 'Edited' }], bakery);
    expect(edited.questions.map((q) => q.id)).toEqual(bakery.questions.map((q) => q.id));
    expect(edited.questions[3]).toEqual({ ...bakery.questions[3], text: 'Edited' });
  });
  it('separates the three priority decisions from the other nine', () => {
    const html = renderToStaticMarkup(createElement(ReviewPanel, { analysis: bakery.analysis }));
    const [top, rest] = html.slice(html.indexOf('Priority decisions (top 3)'), html.indexOf('Findings and evidence')).split('Other project decisions');
    expect(top.match(/<li/g)).toHaveLength(3);
    for (const label of ['Deadline', 'Deliverables, pages and screens', 'Core features']) expect(top).toContain(label);
    expect(rest.match(/<li/g)).toHaveLength(9);
  });
});

describe('copying', () => {
  afterEach(() => vi.unstubAllGlobals());
  const fakeDocument = (result) => ({ activeElement: null, body: { append() {} }, execCommand: () => result, createElement: () => ({ style: {}, setAttribute() {}, select() {}, remove() {} }) });

  it('writes the exact text', async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    expect(await copyText('a\nb')).toBe(true);
    expect(writeText).toHaveBeenCalledWith('a\nb');
  });
  it('uses the fallback, and reports failure when that fails too', async () => {
    vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } });
    vi.stubGlobal('document', fakeDocument(true));
    expect(await copyText('x')).toBe(true);
    vi.stubGlobal('document', fakeDocument(false));
    expect(await copyText('x')).toBe(false);
  });
});
