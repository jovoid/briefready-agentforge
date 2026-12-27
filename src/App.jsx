import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import OutputTabs from './components/OutputTabs.jsx';
import RequestInput from './components/RequestInput.jsx';
import { initialState, reducer } from './state/appState.js';

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [tab, setTab] = useState('review');
  const input = useRef(null);
  const panel = useRef(null);
  const { analysis, trace } = state;

  // On stacked layouts the results start below the fold, so bring them up.
  useEffect(() => {
    if (analysis && window.matchMedia('(max-width: 1023px)').matches) panel.current?.scrollIntoView({ block: 'start' });
  }, [analysis]);

  /** Ends the highlight. Focus inside the closing view returns to its finding. */
  const stopTracing = useCallback(() => {
    if (!trace) return;
    const focused = document.activeElement;
    if (focused === document.body || focused.closest('#request-view')) (document.getElementById(`trace-${trace.id}`) ?? document.getElementById(`tab-${tab}`))?.focus();
    dispatch({ type: 'clearTrace' });
  }, [trace, tab]);

  // Escape works from anywhere, except where it already cancels a question.
  useEffect(() => {
    if (!trace) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !e.isComposing && !e.target.closest?.('[role=alertdialog]')) stopTracing();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [trace, stopTracing]);

  const count = (status) => analysis.findings.filter((f) => f.status === status).length;

  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-[1440px] gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <RequestInput state={state} dispatch={dispatch} inputRef={input} onStopTracing={stopTracing} onAnalysed={() => setTab('review')} />
        <OutputTabs state={state} dispatch={dispatch} tab={tab} setTab={setTab} panelRef={panel} />
      </main>
      <p role="status" className="sr-only">
        {analysis ? `Analysis complete: ${count('confirmed')} confirmed, ${count('unclear')} unclear, ${count('missing')} missing.` : ''}
      </p>
      <footer className="mx-auto max-w-[1440px] px-4 pb-6 text-sm text-soft sm:px-6">
        Results come from fixed rules, not AI, and can misread unusual wording. Check them before you send anything. Edits are lost if you refresh, so copy what you need.
      </footer>
    </>
  );
}
