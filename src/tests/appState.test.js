import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ChecklistEditor from '../components/ChecklistEditor.jsx';
import QuestionsPanel from '../components/QuestionsPanel.jsx';
import ReviewPanel from '../components/ReviewPanel.jsx';
import { EXAMPLE_REQUEST } from '../data/example.js';
import { initialState, reducer } from '../state/appState.js';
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
