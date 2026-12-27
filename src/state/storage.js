import { analyse, isEmptyRequest } from '../engine/index.ts';
import { initialState, TAB_IDS } from './appState.js';

/**
 * Autosave in this browser only. Results are never stored: they are worked out
 * again from the analysed text, so every quotation is checked on each load.
 * Only what the user typed, ticked, added or removed is kept.
 */
export const STORAGE_KEY = 'briefready_state_v1';
const VERSION = 1;

const isText = (v) => typeof v === 'string';
const isRecord = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Edits, each with the wording it replaced: [{ id, from, to }]. */
const changes = (generated, current, field) =>
  generated.flatMap((item, i) => (current[i][field] === item[field] ? [] : [{ id: item.id, from: item[field], to: current[i][field] }]));

const row = ({ id, text, done, unresolved }) => ({ id, text, done, unresolved });
const sameList = (a, b) => JSON.stringify(a.map(row)) === JSON.stringify(b.map(row));

export function toSaved(state) {
  const { analysis } = state;
  return {
    version: VERSION,
    requestText: state.request,
    analysedText: analysis?.text ?? '',
    hasAnalysed: Boolean(analysis),
    activeTab: state.tab,
    edited: state.edited,
    briefEdits: analysis ? changes(analysis.brief, state.brief, 'value') : [],
    // The whole list, because items can be added and removed. Null: unchanged.
    checklist: analysis && !sameList(analysis.checklist, state.checklist) ? state.checklist.map(row) : null,
    questionEdits: analysis ? changes(analysis.questions, state.questions, 'text') : [],
  };
}

const isChange = (c) => isRecord(c) && isText(c.id) && isText(c.from) && isText(c.to);
const isRow = (i) => isRecord(i) && isText(i.id) && isText(i.text) && typeof i.done === 'boolean' && typeof i.unresolved === 'boolean';

function isSaved(s) {
  return isRecord(s) && s.version === VERSION && isText(s.requestText) && isText(s.analysedText)
    && typeof s.hasAnalysed === 'boolean' && s.hasAnalysed === !isEmptyRequest(s.analysedText)
    && TAB_IDS.includes(s.activeTab) && typeof s.edited === 'boolean'
    && Array.isArray(s.briefEdits) && s.briefEdits.every(isChange)
    && Array.isArray(s.questionEdits) && s.questionEdits.every(isChange)
    && (s.checklist === null || Array.isArray(s.checklist) && s.checklist.every(isRow) && new Set(s.checklist.map((i) => i.id)).size === s.checklist.length);
}

/** Puts an edit back only where the wording it replaced is still generated. */
function overlay(generated, edits, field) {
  const list = [...generated];
  for (const { id, from, to } of edits) {
    let at = list.findIndex((item, i) => item.id === id && generated[i][field] === from);
    if (at < 0) at = generated.findIndex((item) => item[field] === from);
    if (at >= 0) list[at] = { ...list[at], [field]: to };
  }
  return list;
}

/** Rebuilds the state, or returns null when the saved data cannot be used. */
export function fromSaved(saved) {
  if (!isSaved(saved)) return null;
  const base = { ...initialState, request: saved.requestText, tab: saved.activeTab };
  if (!saved.hasAnalysed) return base;
  const analysis = analyse(saved.analysedText);
  const checklist = saved.checklist?.map(row) ?? analysis.checklist;
  const added = checklist.map((i) => Number(/^added-(\d{1,9})$/.exec(i.id)?.[1] ?? 0));
  return {
    ...base,
    analysis,
    brief: overlay(analysis.brief, saved.briefEdits, 'value'),
    checklist,
    questions: overlay(analysis.questions, saved.questionEdits, 'text'),
    edited: saved.edited,
    nextId: added.reduce((a, b) => Math.max(a, b), 0) + 1,
  };
}

/** Reading `localStorage` can itself throw, so callers do it inside `try`. */
const browserStorage = () => globalThis.localStorage;

export function loadState(getStorage = browserStorage) {
  try {
    const text = getStorage().getItem(STORAGE_KEY);
    if (text === null) return initialState;
    const state = fromSaved(JSON.parse(text));
    if (state) return state;
  } catch {
    // Damaged or blocked: start empty.
  }
  try {
    getStorage().removeItem(STORAGE_KEY);
  } catch {
    // Blocked storage has nothing to remove.
  }
  return initialState;
}

/** Saves, or removes the entry when there is no work. False: not saved. */
export function saveState(state, getStorage = browserStorage) {
  try {
    const storage = getStorage();
    if (state.request || state.analysis) storage.setItem(STORAGE_KEY, JSON.stringify(toSaved(state)));
    else {
      // Writing first shows whether saving will work, before there is work to lose.
      storage.setItem(STORAGE_KEY, '');
      storage.removeItem(STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
