import { analyse, isEmptyRequest } from '../engine/index.ts';
import { initialState, TABS } from './appState.js';

/**
 * Autosave. Everything stays in this browser's own storage and nothing is sent
 * anywhere. Findings are not stored: they are worked out again from the saved
 * request, so restored evidence is checked exactly like new evidence.
 */
export const STORAGE_KEY = 'briefready:v1';

const isList = (list, field) => Array.isArray(list) && list.every((i) => i && typeof i.id === 'string' && typeof i[field] === 'string');

const defaultStore = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // Blocked by the browser's privacy settings.
  }
};

/** Reads the saved session. Damaged or unknown data gives a clean start. */
export function loadState(store = defaultStore()) {
  try {
    const saved = JSON.parse(store.getItem(STORAGE_KEY));
    if (!saved || typeof saved.request !== 'string') return initialState;
    const base = { ...initialState, request: saved.request };
    if (typeof saved.analysed !== 'string' || isEmptyRequest(saved.analysed)) return base;
    if (!isList(saved.brief, 'value') || !isList(saved.checklist, 'text') || !isList(saved.questions, 'text')) return base;
    const analysis = analyse(saved.analysed);
    const tab = TABS.includes(saved.tab) ? saved.tab : 'review';
    // Nothing was edited: use what the current rules say, even after an update.
    if (saved.edited !== true) return { ...base, analysis, brief: analysis.brief, checklist: analysis.checklist, questions: analysis.questions, tab };
    // Labels, status and impact come from the fresh analysis, never from storage.
    // An edit returns only to the question it was made on, never to another one.
    const questions = analysis.questions.map((fresh) => {
      const own = saved.questions.find((q) => q.from === fresh.text);
      return own ? { ...fresh, text: own.text, include: own.include !== false } : fresh;
    });
    const brief = analysis.brief.map((s) => ({ ...s, value: saved.brief.find((b) => b.id === s.id)?.value ?? s.value }));
    return {
      ...base,
      analysis,
      brief,
      checklist: saved.checklist.map((i) => ({ id: i.id, text: i.text, done: i.done === true, unresolved: i.unresolved === true })),
      questions,
      edited: true,
      nextId: Number.isSafeInteger(saved.nextId) && saved.nextId > 0 ? saved.nextId : 1 + saved.checklist.length,
      tab,
    };
  } catch {
    return initialState;
  }
}

/** Saves the session and reports honestly whether it worked. */
export function saveState(state, store = defaultStore()) {
  try {
    if (!state.request && !state.analysis) {
      store.removeItem(STORAGE_KEY);
      return true;
    }
    const { request, analysis, brief, checklist, edited, nextId, tab } = state;
    // The generated wording is kept too, so an edit can find its question again.
    const questions = state.questions.map((q) => ({ id: q.id, text: q.text, include: q.include, from: analysis?.questions.find((f) => f.id === q.id)?.text }));
    store.setItem(STORAGE_KEY, JSON.stringify({ request, analysed: analysis?.text ?? null, brief, checklist, questions, edited, nextId, tab }));
    return true;
  } catch {
    return false;
  }
}

export function clearSaved(store = defaultStore()) {
  try {
    store.removeItem(STORAGE_KEY);
  } catch { /* Nothing was stored. */ }
}
