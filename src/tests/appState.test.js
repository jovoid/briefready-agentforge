import { afterEach, describe, expect, it, vi } from 'vitest';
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
