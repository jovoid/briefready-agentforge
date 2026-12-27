import { analyse, isEmptyRequest } from '../engine/index.ts';

export const TABS = ['review', 'questions', 'brief', 'checklist'];

/** Far longer than any client message, and short enough to stay responsive. */
export const MAX_LENGTH = 50000;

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
  nextId: 1,
  tab: 'review',
  /** Id of the finding highlighted in the request. */
  trace: null,
  /** The last checklist item removed, so that it can be put back. */
  removed: null,
};

const patch = (list, id, change) => list.map((item) => (item.id === id ? { ...item, ...change } : item));

export function reducer(state, action) {
  switch (action.type) {
    case 'request':
      return { ...state, request: action.text, error: '', trace: null };
    case 'analyse': {
      const request = action.text ?? state.request;
      if (isEmptyRequest(request)) return { ...state, error: 'Paste a client request first. There is no text to analyse.' };
      if (request.length > MAX_LENGTH) return { ...state, error: `This text is too long: ${request.length.toLocaleString('en')} characters. The limit is ${MAX_LENGTH.toLocaleString('en')}. Paste only the client’s message.` };
      try {
        const analysis = analyse(request);
        return { ...initialState, request, analysis, brief: analysis.brief, checklist: analysis.checklist, questions: analysis.questions };
      } catch {
        return { ...state, error: 'This request could not be analysed. Your text is unchanged. Try removing unusual symbols, then analyse again.' };
      }
    }
    case 'clear':
      return initialState;
    case 'tab':
      return { ...state, tab: action.tab };
    case 'trace':
      return { ...state, trace: state.trace === action.id ? null : action.id };
    case 'editBrief':
      return { ...state, edited: true, brief: patch(state.brief, action.id, { value: action.value }) };
    case 'editItem':
      return { ...state, edited: true, checklist: patch(state.checklist, action.id, { text: action.text }) };
    case 'toggleItem':
      return { ...state, edited: true, checklist: patch(state.checklist, action.id, { done: action.done }) };
    case 'addItem':
      return { ...state, edited: true, nextId: state.nextId + 1, checklist: [...state.checklist, { id: `added-${state.nextId}`, text: action.text, done: false, unresolved: false }] };
    case 'removeItem': {
      const index = state.checklist.findIndex((i) => i.id === action.id);
      if (index < 0) return state;
      return { ...state, edited: true, removed: { item: state.checklist[index], index }, checklist: state.checklist.filter((i) => i.id !== action.id) };
    }
    case 'agreeItem':
      return { ...state, edited: true, checklist: patch(state.checklist, action.id, { unresolved: false }) };
    case 'undoRemove':
      if (!state.removed) return state;
      return { ...state, removed: null, checklist: state.checklist.toSpliced(state.removed.index, 0, state.removed.item) };
    case 'editQuestion':
      return { ...state, edited: true, questions: patch(state.questions, action.id, { text: action.text }) };
    case 'includeQuestion':
      return { ...state, edited: true, questions: patch(state.questions, action.id, { include: action.include }) };
    default:
      return state;
  }
}
