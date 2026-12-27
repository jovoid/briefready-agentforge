import { useState } from 'react';
import { flushSync } from 'react-dom';
import { CircleAlert, Eraser, FileText, ScanText } from 'lucide-react';
import { isEmptyRequest } from '../engine/index.ts';
import { isStale } from '../state/appState.js';
import { useSettled } from '../state/useSettled.js';
import ConfirmBar from './ConfirmBar.jsx';
import RequestHighlight from './RequestHighlight.jsx';

export default function RequestInput({ state, dispatch, onStopTracing, inputRef }) {
  const [asking, setAsking] = useState(null);
  const { moved, settled } = useSettled();
  const { request, error, analysis, edited, trace } = state;
  const changed = isStale(state);

  // The confirmation takes the place of the buttons, and gives it back.
  const guarded = (action) => () => {
    if (!settled()) return;
    moved();
    action();
  };
  const analyse = () => {
    setAsking(null);
    dispatch({ type: 'analyse' });
  };
  // The textarea is hidden while a quote is highlighted, so show it, then focus.
  const returnToInput = (type) => {
    flushSync(() => {
      setAsking(null);
      dispatch({ type });
    });
    inputRef.current?.focus();
  };
  const clear = () => returnToInput('clear');

  return (
    <section aria-labelledby="request-title" className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-white p-4 sm:p-5 lg:sticky lg:top-4 lg:self-start">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="request-title" className="text-lg font-semibold">Original request</h2>
        {request && <span className="text-sm text-soft tabular-nums">{request.length.toLocaleString('en')} characters</span>}
      </div>
      {trace && <RequestHighlight text={request} trace={trace} inputRef={inputRef} onEdit={() => returnToInput('clearTrace')} onClear={onStopTracing} />}
      <label htmlFor="request" hidden={Boolean(trace)} className="text-sm text-soft">Paste the client’s message exactly as they wrote it. Analysis never changes it.</label>
      <textarea
        id="request"
        ref={inputRef}
        hidden={Boolean(trace)}
        value={request}
        onChange={(e) => dispatch({ type: 'request', text: e.target.value })}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'request-error' : undefined}
        placeholder="Hi, we need a website for…"
        spellCheck="false"
        className="field min-h-64 resize-y font-quote text-[17px] leading-relaxed placeholder:text-soft lg:min-h-[46vh]"
      />
      {error && (
        <p id="request-error" role="alert" className="flex items-start gap-2 text-sm font-medium text-missing">
          <CircleAlert size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {changed && !asking && <p role="status" className="text-sm text-unclear">You changed the request. The results still describe the earlier version until you analyse again.</p>}
      {asking ? (
        <ConfirmBar
          message={asking === 'clear' ? 'Clearing removes the request and all your edits.' : 'Analysing again replaces your edits to the brief, checklist and questions.'}
          action={asking === 'clear' ? 'Clear everything' : 'Replace my edits'}
          onConfirm={guarded(asking === 'clear' ? clear : analyse)}
          onCancel={guarded(() => setAsking(null))}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={guarded(() => (edited && !isEmptyRequest(request) ? setAsking('analyse') : analyse()))}>
            <ScanText size={17} aria-hidden="true" /> Analyse
          </button>
          <button type="button" className="btn btn-quiet" disabled={!request && !analysis} onClick={guarded(() => (edited ? setAsking('clear') : clear()))}>
            <Eraser size={17} aria-hidden="true" /> Clear All
          </button>
          {!request && !analysis && (
            <button type="button" className="btn border border-brand bg-white text-brand hover:bg-canvas" onClick={guarded(() => dispatch({ type: 'example' }))}>
              <FileText size={17} aria-hidden="true" /> Use an example
            </button>
          )}
        </div>
      )}
    </section>
  );
}
