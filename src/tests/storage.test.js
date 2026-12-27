import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import RequestInput from '../components/RequestInput.jsx';
import { EXAMPLE_REQUEST } from '../data/example.js';
import { initialState, isStale, reducer } from '../state/appState.js';
import { fromSaved, loadState, saveState, STORAGE_KEY, toSaved } from '../state/storage.js';

const run = (actions, from = initialState) => actions.reduce(reducer, from);
const bakery = run([{ type: 'example' }]);
const worked = run([
  { type: 'editBrief', id: 'title', value: 'My title' },
  { type: 'editQuestion', id: 'q2', text: 'Which pages?' },
  { type: 'toggleItem', id: 'c1', done: true },
  { type: 'removeItem', id: 'c2' },
  { type: 'editItem', id: bakery.checklist.find((i) => i.unresolved).id, text: 'Pages: ask again' },
  { type: 'addItem', text: 'Extra' },
  { type: 'request', text: 'Changed after analysis' },
  { type: 'tab', tab: 'questions' },
], bakery);

/** An in-memory stand-in for the browser's storage. */
function fake(text) {
  const map = new Map(text === undefined ? [] : [[STORAGE_KEY, text]]);
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, String(v)), removeItem: (k) => void map.delete(k) };
}
const blocked = () => { throw new DOMException('Denied', 'SecurityError'); };

describe('autosave', () => {
  it('restores the request, every kind of edit, the open tab and the outdated warning', () => {
    const storage = fake();
    expect(saveState(worked, () => storage)).toBe(true);
    const back = loadState(() => storage);
    expect(back).toEqual(worked);
    expect(isStale(back)).toBe(true);
    expect(back.tab).toBe('questions');
  });
  it('stores the work, but not the findings, the highlight or messages', () => {
    const traced = run([{ type: 'trace', id: bakery.analysis.findings[0].id }], bakery);
    expect(traced.trace).not.toBeNull();
    const saved = toSaved({ ...traced, error: 'Some error' });
    expect(Object.keys(saved)).toEqual(['version', 'requestText', 'analysedText', 'hasAnalysed', 'activeTab', 'edited', 'briefEdits', 'checklist', 'questionEdits']);
    expect(JSON.stringify(saved)).not.toMatch(/Some error|"quote"|"start"/);
    expect(saved).toMatchObject({ requestText: EXAMPLE_REQUEST, analysedText: EXAMPLE_REQUEST, briefEdits: [], checklist: null, questionEdits: [] });
    expect(fromSaved(saved)).toMatchObject({ trace: null, error: '' });
  });
  it('keeps text that has not been analysed yet', () => {
    const storage = fake();
    saveState(run([{ type: 'request', text: 'Half a requ' }]), () => storage);
    expect(loadState(() => storage)).toMatchObject({ request: 'Half a requ', analysis: null });
  });
  it('gives new checklist items an unused id after a restore', () => {
    const back = reducer(fromSaved(toSaved(worked)), { type: 'addItem', text: 'Another' });
    expect(new Set(back.checklist.map((i) => i.id)).size).toBe(back.checklist.length);
  });
  it('removes the saved copy on Clear All', () => {
    const storage = fake();
    saveState(worked, () => storage);
    saveState(reducer(worked, { type: 'clear' }), () => storage);
    expect(storage.map.size).toBe(0);
    expect(loadState(() => storage)).toEqual(initialState);
  });
  it('never attaches an edit to a different question if the rules change', () => {
    const saved = toSaved(worked);
    expect(fromSaved({ ...saved, questionEdits: [{ ...saved.questionEdits[0], from: 'A question no longer asked?' }] }).questions).toEqual(bakery.questions);
    const moved = fromSaved({ ...saved, questionEdits: [{ ...saved.questionEdits[0], id: 'q9' }] }).questions;
    expect(moved[1].text).toBe('Which pages?');
    expect(moved[8]).toEqual(bakery.questions[8]);
  });
  it('starts empty and removes the entry when it is damaged or outdated', () => {
    const good = toSaved(worked);
    const bad = ['', '{', 'null', '[]', '5', '"x"', '{}', ...[
      { version: 2 }, { requestText: 5 }, { analysedText: null }, { hasAnalysed: 'yes' }, { hasAnalysed: false }, { analysedText: ' ' }, { activeTab: 'admin' }, { edited: 1 },
      { briefEdits: {} }, { briefEdits: [null] }, { questionEdits: [{ id: 'q1' }] }, { checklist: 'x' }, { checklist: [{ id: 'c1', text: 'a', done: 'no', unresolved: false }] },
      { checklist: [{ id: 'c1', text: 'a', done: false, unresolved: false }, { id: 'c1', text: 'b', done: false, unresolved: false }] },
    ].map((change) => JSON.stringify({ ...good, ...change }))];
    for (const text of bad) {
      const storage = fake(text);
      expect(loadState(() => storage), text.slice(0, 60)).toEqual(initialState);
      expect(storage.map.size).toBe(0);
    }
  });
  it('works without storage, and reports that nothing is saved', () => {
    expect(loadState(blocked)).toEqual(initialState);
    expect(saveState(worked, blocked)).toBe(false);
    expect(saveState(initialState, blocked)).toBe(false);
  });
  it('reports a full storage and leaves the work untouched', () => {
    const before = structuredClone(worked);
    expect(saveState(worked, () => ({ ...fake(), setItem() { throw new DOMException('Full', 'QuotaExceededError'); } }))).toBe(false);
    expect(worked).toEqual(before);
  });
});

describe('repeated and empty actions', () => {
  it('analysing the same text again changes nothing', () => {
    const again = reducer(bakery, { type: 'analyse' });
    expect(again).toEqual(bakery);
    expect(again.analysis).toBe(bakery.analysis);
  });
  it('replaces edits when the same text is analysed again on purpose', () => expect(run([{ type: 'editBrief', id: 'title', value: 'X' }, { type: 'analyse' }], bakery)).toEqual(bakery));
  it('keeps all work, and the open tab, when the request is empty', () => {
    for (const text of ['', ' \n\t ', '!!! ...', '🚀✨']) {
      const s = run([{ type: 'request', text }, { type: 'analyse' }], worked);
      expect(s.error).toMatch(/no text/);
      expect({ ...s, error: '', request: worked.request }).toEqual(worked);
    }
  });
  it('fills and analyses the example in one step, only on an empty page', () => {
    expect(bakery.request).toBe(EXAMPLE_REQUEST);
    expect(bakery.analysis.text).toBe(EXAMPLE_REQUEST);
    expect(reducer(worked, { type: 'example' })).toBe(worked);
    const box = (state) => renderToStaticMarkup(createElement(RequestInput, { state, dispatch() {}, inputRef: { current: null } }));
    expect(box(initialState)).toContain('Use an example');
    expect(box(bakery)).not.toContain('Use an example');
  });
});
