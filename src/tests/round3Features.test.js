import { describe, expect, it } from 'vitest';
import { analyse, checkInput } from '../engine/index.ts';
import { initialState, MAX_LENGTH, reducer } from '../state/appState.js';
import { clearSaved, loadState, saveState, STORAGE_KEY } from '../state/storage.js';
import { ROUND3_SAMPLES } from './round3Samples.ts';
import { SAMPLES } from './samples.ts';

const run = (actions, from = initialState) => actions.reduce(reducer, from);
const memory = (value) => {
  const data = new Map(value === undefined ? [] : [[STORAGE_KEY, value]]);
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k), data };
};
const TEXT = 'Need a website with a contact form, maybe a blog.';
const analysed = run([{ type: 'request', text: TEXT }, { type: 'analyse' }]);
const total = (q) => q.impact.scope + q.impact.deadline + q.impact.cost;

// Found by trying a second batch of made-up requests after the first fixes.
describe('false facts found in the second round of testing', () => {
  const named = (text, status) => analyse(text).findings.filter((f) => f.status === status).map((f) => f.name);
  it.each([
    ['Please change the colours to blue and white, replace the banner, and remove the blog.', 'Blog'],
    ['Our app keeps crashing. We need someone to add dark mode.', 'App'],
    ['We need booking on our existing site.', 'Website'],
    ['We have no maintenance plan.', 'No maintenance needed'],
    ['We want a website with a clients logos section.', 'Logo'],
    ['Website for a coaching centre with student registration.', 'User accounts and login'],
    ['Managers give approval for leave. Build a system for that.', 'Who approves the work'],
  ])('%s does not confirm "%s"', (text, name) => expect(named(text, 'confirmed')).not.toContain(name));
  it.each([
    ['Please remove the blog.', 'confirmed', 'Not wanted: Blog'],
    ['No hosting needed.', 'confirmed', 'No hosting needed'],
    ['We have no maintenance plan.', 'unclear', 'After-launch maintenance'],
    ['My co-founder gives final sign-off.', 'confirmed', 'Who approves the work'],
    ['Managers give approval for leave. Build a system for that.', 'unclear', 'Other request'],
    ['I would like a website.', 'confirmed', 'Website'],
  ])('%s gives %s "%s"', (text, status, name) => expect(named(text, status)).toContain(name));
});

describe('question ranking', () => {
  it.each([...SAMPLES, ...ROUND3_SAMPLES].map((s) => [s.id, s.text]))('puts the largest impact first: %s', (_, text) => {
    const { questions } = analyse(text);
    questions.slice(1).forEach((q, i) => expect(total(questions[i])).toBeGreaterThanOrEqual(total(q)));
    expect(questions.map((q) => q.id)).toEqual(questions.map((_q, i) => `q${i + 1}`));
    for (const q of questions) expect(q.why).toMatch(/^(?:Affects (?:scope|deadline|cost)|Rarely needed)/);
  });
  it('asks what to build before anything about hosting or support', () => {
    const slots = analyse('Hi, we have some work for you. Budget is flexible.').questions.map((q) => q.slot);
    expect(slots[0]).toBe('deliverables');
    expect(slots.indexOf('deadline')).toBeLessThan(slots.indexOf('hosting'));
    expect(slots.at(-1)).toMatch(/maintenance|responsibilities/);
  });
  it('leaves hosting questions out of the message for a logo, but still lists them', () => {
    const { questions } = analyse('I need a logo for my cafe.');
    const hosting = questions.find((q) => q.slot === 'hosting');
    expect(hosting).toMatchObject({ include: false, level: 'low' });
    expect(analyse('I need a logo and a website.').questions.find((q) => q.slot === 'hosting').include).toBe(true);
  });
});

describe('pending checklist items', () => {
  it('become agreed only when the user says so', () => {
    const { id } = analysed.checklist.find((i) => i.unresolved);
    const typed = reducer(analysed, { type: 'editItem', id, text: 'Pages: Home and Contact' });
    expect(typed.checklist.find((i) => i.id === id).unresolved).toBe(true);
    expect(reducer(typed, { type: 'agreeItem', id }).checklist.find((i) => i.id === id)).toMatchObject({ unresolved: false, done: false });
  });
});

describe('autosave', () => {
  const edited = run([
    { type: 'editBrief', id: 'title', value: 'My title' },
    { type: 'editQuestion', id: 'q1', text: 'Mine?' },
    { type: 'includeQuestion', id: 'q2', include: false },
    { type: 'toggleItem', id: 'c1', done: true },
    { type: 'addItem', text: 'Extra' },
    { type: 'request', text: 'Half-typed change' },
    { type: 'tab', tab: 'brief' },
  ], analysed);

  it('restores the request, results, every edit and the open tab', () => {
    const store = memory();
    expect(saveState(edited, store)).toBe(true);
    expect(loadState(store)).toEqual(edited);
  });
  it('keeps new item ids unique after a restore', () => {
    const store = memory();
    saveState(edited, store);
    const s = reducer(loadState(store), { type: 'addItem', text: 'Another' });
    expect(new Set(s.checklist.map((i) => i.id)).size).toBe(s.checklist.length);
  });
  it('never attaches an edit to a different question after an update', () => {
    const store = memory();
    saveState(edited, store);
    const saved = JSON.parse(store.getItem(STORAGE_KEY));
    saved.questions[0].from = 'A question the rules no longer ask';
    store.setItem(STORAGE_KEY, JSON.stringify(saved));
    const restored = loadState(store);
    expect(restored.questions[0]).toEqual(edited.analysis.questions[0]);
    expect(restored.questions[1].include).toBe(false);
  });
  it('shows what the current rules say when nothing was edited', () => {
    const store = memory();
    saveState(analysed, store);
    const saved = JSON.parse(store.getItem(STORAGE_KEY));
    saved.brief[0].value = 'Written by older rules';
    store.setItem(STORAGE_KEY, JSON.stringify(saved));
    expect(loadState(store)).toEqual(analysed);
  });
  it('saves a request that has not been analysed', () => {
    const store = memory();
    saveState(run([{ type: 'request', text: 'Draft' }]), store);
    expect(loadState(store)).toEqual({ ...initialState, request: 'Draft' });
  });
  it('deletes the saved copy on Clear All', () => {
    const store = memory();
    saveState(edited, store);
    saveState(reducer(edited, { type: 'clear' }), store);
    expect(store.data.size).toBe(0);
    saveState(edited, store);
    clearSaved(store);
    expect(store.data.size).toBe(0);
  });
  it.each([undefined, '', '{', 'null', '[]', '5', '{"request":5}'])('starts clean from damaged data: %s', (value) => expect(loadState(memory(value))).toEqual(initialState));
  it.each([{ brief: null }, { checklist: [{ id: 1 }] }, { questions: 'x' }, { analysed: '  ' }])('keeps the request when only the results are damaged: %j', (damage) => {
    const store = memory();
    saveState(edited, store);
    store.setItem(STORAGE_KEY, JSON.stringify({ ...JSON.parse(store.getItem(STORAGE_KEY)), ...damage }));
    expect(loadState(store)).toEqual({ ...initialState, request: edited.request });
  });
  it('reports a blocked or full store', () => {
    expect(saveState(edited, { setItem() { throw new Error('full'); } })).toBe(false);
    expect(saveState(edited, null)).toBe(false);
    expect(loadState(null)).toEqual(initialState);
  });
});

describe('tracing, undo and limits', () => {
  it('toggles the highlight, and drops it when the request changes', () => {
    const on = reducer(analysed, { type: 'trace', id: 'f1' });
    expect(on.trace).toBe('f1');
    expect(reducer(on, { type: 'trace', id: 'f1' }).trace).toBeNull();
    expect(reducer(on, { type: 'request', text: 'x' }).trace).toBeNull();
    expect(reducer(on, { type: 'analyse' }).trace).toBeNull();
  });
  it('puts a removed item back where it was, once', () => {
    const removed = reducer(analysed, { type: 'removeItem', id: 'c1' });
    const back = reducer(removed, { type: 'undoRemove' });
    expect(back.checklist).toEqual(analysed.checklist);
    expect(reducer(back, { type: 'undoRemove' })).toBe(back);
    expect(reducer(analysed, { type: 'removeItem', id: 'none' })).toBe(analysed);
  });
  it('refuses very long text without losing it', () => {
    const text = 'website '.repeat(MAX_LENGTH / 8 + 1);
    const s = run([{ type: 'request', text }, { type: 'analyse' }]);
    expect(s.error).toMatch(/too long/);
    expect(s.request).toBe(text);
  });
  it('warns about text it cannot read, and only then', () => {
    const check = (text) => checkInput(text, analyse(text).findings);
    expect(check('नमस्ते, मुझे अपनी दुकान के लिए वेबसाइट चाहिए')).toBe('language');
    expect(check('Bhai ek website chahiye for my shop, simple sa, 10 din me')).toBe('language');
    expect(check('bhai mujhe ek website chahiye dukan ke liye')).toBe('language');
    expect(check('asdf')).toBe('nothing');
    for (const s of [...SAMPLES, ...ROUND3_SAMPLES]) expect(check(s.text)).toBe(s.id === 'nothing usable' ? 'nothing' : null);
  });
});
