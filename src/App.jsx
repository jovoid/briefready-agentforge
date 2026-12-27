import { useEffect, useReducer, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import OutputTabs from './components/OutputTabs.jsx';
import RequestInput from './components/RequestInput.jsx';
import { reducer } from './state/appState.js';
import { loadState, saveState, STORAGE_KEY } from './state/storage.js';

const isStacked = () => window.matchMedia('(max-width: 1023px)').matches;

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, () => loadState());
  const [saved, setSaved] = useState(true);
  const [otherTab, setOtherTab] = useState(false);
  const input = useRef(null);
  const panel = useRef(null);
  const { analysis, trace } = state;

  useEffect(() => setSaved(saveState(state)), [state]);

  useEffect(() => {
    const onStorage = (e) => { if (e.key === STORAGE_KEY) setOtherTab(true); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Escape ends the highlight from anywhere, except where it cancels a question.
  useEffect(() => {
    if (!trace) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !e.isComposing && !e.target.closest?.('[role=alertdialog]')) dispatch({ type: 'trace', id: trace });
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [trace]);

  // On stacked layouts new results start below the fold, so bring them up.
  // A session restored after a refresh stays where it is.
  const seen = useRef(analysis);
  useEffect(() => {
    if (analysis && analysis !== seen.current && isStacked()) panel.current?.scrollIntoView({ block: 'start' });
    seen.current = analysis;
  }, [analysis]);

  const count = (status) => analysis.findings.filter((f) => f.status === status).length;

  return (
    <>
      <Header />
      {otherTab && (
        <p role="status" className="bg-unclear-bg px-4 py-2 text-center text-sm font-medium text-unclear">
          BriefReady is also open in another tab. Only the latest change made in either tab is kept after a refresh.
        </p>
      )}
      <main className="mx-auto grid max-w-[1440px] gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <RequestInput state={state} dispatch={dispatch} inputRef={input} saved={saved} isStacked={isStacked} />
        <OutputTabs state={state} dispatch={dispatch} panelRef={panel} />
      </main>
      <p role="status" className="sr-only">
        {analysis ? `Analysis complete: ${count('confirmed')} confirmed, ${count('unclear')} unclear, ${count('missing')} missing.` : ''}
      </p>
      <footer className="mx-auto max-w-[1440px] px-4 pb-6 text-sm text-soft sm:px-6">
        Results come from fixed rules, not AI, and can misread unusual wording. Check them before you send anything. Your work is saved in this browser only. On a shared computer, use Clear All when you finish.
      </footer>
    </>
  );
}
