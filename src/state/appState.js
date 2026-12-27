import { EXAMPLE_REQUEST } from '../data/example.js';
import { analyse, isEmptyRequest } from '../engine/index.ts';

export const TAB_IDS = ['review', 'brief', 'checklist', 'questions'];

/**
 * All application state. Generated outputs are copied in once, when the user
 * analyses a request. After that only the user's own edits change them.
 */
export const initialState = {
  request: '',
  error: '',
  analysis: null,
  brief: [],
  checklist: [],
  questions: [],
  edited: false,
  /** The finding highlighted in the request: { id, status, label, start, end }. */
  trace: null,
  tab: 'review',
  nextId: 1,
};

const patch = (list, id, change) => list.map((item) => (item.id === id ? { ...item, ...change } : item));

/** The request was edited after analysis, so stored positions no longer apply. */
export const isStale = ({ analysis, request }) => Boolean(analysis) && request !== analysis.text;

/** Selects a finding, or deselects it when it is already selected. */
function toggleTrace(state, id) {
  if (state.trace?.id === id) return { ...state, trace: null };
  const finding = state.analysis?.findings.find((f) => f.id === id);
  if (!finding || finding.status === 'missing' || isStale(state)) return state;
  const { status, name, start, end, quote } = finding;
  if (state.request.slice(start, end) !== quote) return state;
  return { ...state, trace: { id, status, label: name, start, end } };
}

function analyseRequest(state) {
  if (isEmptyRequest(state.request)) return { ...state, error: 'Paste a client request first. There is no text to analyse.' };
  const shown = { ...state, error: '', trace: null, tab: 'review' };
  // Nothing changed since the last analysis, for example after a double-click.
  if (state.analysis?.text === state.request && !state.edited) return shown;
  try {
    const analysis = analyse(state.request);
    return { ...shown, analysis, brief: analysis.brief, checklist: analysis.checklist, questions: analysis.questions, edited: false };
  } catch {
    return { ...state, error: 'This request could not be analysed. Your text is unchanged. Try removing unusual symbols, then analyse again.' };
  }
}

export function reducer(state, action) {
  switch (action.type) {
    case 'request':
      return { ...state, request: action.text, error: '', trace: null };
    case 'analyse':
      return analyseRequest(state);
    case 'example':
      // Offered only on an empty page, so it can never replace work.
      return state.request || state.analysis ? state : analyseRequest({ ...state, request: EXAMPLE_REQUEST });
    case 'tab':
      return { ...state, tab: action.tab };
    case 'trace':
      return toggleTrace(state, action.id);
    case 'clearTrace':
      return { ...state, trace: null };
    case 'clear':
      return initialState;
    case 'editBrief':
      return { ...state, edited: true, brief: patch(state.brief, action.id, { value: action.value }) };
    case 'editItem':
      return { ...state, edited: true, checklist: patch(state.checklist, action.id, { text: action.text }) };
    case 'toggleItem':
      return { ...state, edited: true, checklist: patch(state.checklist, action.id, { done: action.done }) };
    case 'addItem':
      return { ...state, edited: true, nextId: state.nextId + 1, checklist: [...state.checklist, { id: `added-${state.nextId}`, text: action.text, done: false, unresolved: false }] };
    case 'removeItem':
      return { ...state, edited: true, checklist: state.checklist.filter((i) => i.id !== action.id) };
    case 'editQuestion':
      return { ...state, edited: true, questions: patch(state.questions, action.id, { text: action.text }) };
    default:
      return state;
  }
}
