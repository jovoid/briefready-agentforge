import { analyse, isEmptyRequest } from '../engine/index.ts';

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
};

const patch = (list, id, change) => list.map((item) => (item.id === id ? { ...item, ...change } : item));

export function reducer(state, action) {
  switch (action.type) {
    case 'request':
      return { ...state, request: action.text, error: '' };
    case 'analyse': {
      if (isEmptyRequest(state.request)) return { ...state, error: 'Paste a client request first. There is no text to analyse.' };
      try {
        const analysis = analyse(state.request);
        return { ...state, error: '', analysis, brief: analysis.brief, checklist: analysis.checklist, questions: analysis.questions, edited: false };
      } catch {
        return { ...state, error: 'This request could not be analysed. Your text is unchanged. Try removing unusual symbols, then analyse again.' };
      }
    }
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
