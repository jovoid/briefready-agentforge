import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CornerDownLeft, Eraser, ScanText, X } from 'lucide-react';
import { EXAMPLE_REQUEST } from '../data/example.js';
import { useSettled } from '../state/useSettled.js';
import ConfirmBar from './ConfirmBar.jsx';

const TEXT = 'field block font-quote text-[17px] leading-relaxed [scrollbar-gutter:stable]';

export default function RequestInput({ state, dispatch, inputRef, saved, isStacked }) {
  const [asking, setAsking] = useState(null);
  const { moved, settled } = useSettled();
  const layer = useRef(null);
  const mark = useRef(null);
  const back = useRef(null);
  const { request, error, analysis, edited, trace } = state;
  const changed = analysis && request !== analysis.text;
  const traced = trace && !changed ? analysis?.findings.find((f) => f.id === trace && f.status !== 'missing') : null;

  // Bring the highlighted phrase into view inside the request box.
  useEffect(() => {
    if (!traced || !mark.current) return;
    const area = inputRef.current;
    area.scrollTop = Math.max(0, mark.current.offsetTop - area.clientHeight / 3);
    layer.current.scrollTop = area.scrollTop;
    if (isStacked()) {
      area.scrollIntoView({ block: 'center' });
      back.current?.focus({ preventScroll: true });
    }
  }, [traced, inputRef, isStacked]);

  // The confirmation takes the place of the buttons, so ignore the second half
  // of a double-click: it must never confirm by accident.
  const guarded = (action) => () => {
    if (!settled()) return;
    moved();
    action();
  };
  const analyse = (text) => {
    setAsking(null);
    dispatch({ type: 'analyse', text });
  };
  const clear = () => {
    setAsking(null);
    dispatch({ type: 'clear' });
    inputRef.current?.focus();
  };
  const goBack = () => {
    const card = document.getElementById(`trace-${traced.id}`);
    card?.scrollIntoView({ block: 'center' });
    card?.focus({ preventScroll: true });
  };

  return (
    <section aria-labelledby="request-title" className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-white p-4 sm:p-5 lg:sticky lg:top-4 lg:self-start">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="request-title" className="text-lg font-semibold">Original request</h2>
        {request && <span className="text-sm text-soft tabular-nums">{request.length.toLocaleString('en')} characters</span>}
      </div>
      <label htmlFor="request" className="text-sm text-soft">Paste the client’s message exactly as they wrote it, in English. Analysis never changes it.</label>
      <div className="relative rounded-md bg-white">
        {traced && (
          // The same text behind the box, so the phrase can be marked in place.
          <div ref={layer} aria-hidden="true" className={`${TEXT} pointer-events-none absolute inset-0 overflow-hidden border-transparent! break-words whitespace-pre-wrap text-transparent!`}>
            {request.slice(0, traced.start)}
            <mark ref={mark} data-status={traced.status} className={`rounded-xs text-transparent ring-2 ${traced.status === 'confirmed' ? 'bg-[#b5ebcd] ring-confirmed' : 'bg-[#ffe08a] ring-unclear'}`}>{request.slice(traced.start, traced.end)}</mark>
            {`${request.slice(traced.end)}\n`}
          </div>
        )}
        <textarea
          id="request"
          ref={inputRef}
          value={request}
          onChange={(e) => dispatch({ type: 'request', text: e.target.value })}
          onScroll={(e) => { if (layer.current) layer.current.scrollTop = e.target.scrollTop; }}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'request-error' : undefined}
          placeholder="Hi, we need a website for…"
          spellCheck="false"
          className={`${TEXT} relative min-h-64 resize-y bg-transparent! placeholder:text-soft lg:min-h-[42vh]`}
        />
      </div>
      <div role="status">
        {traced && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-canvas px-3 py-2 text-sm">
            <span className="min-w-0 break-words">Highlighted above: evidence for <strong>{traced.name}</strong></span>
            <span className="flex gap-1">
              <button ref={back} type="button" className="btn btn-quiet lg:hidden" onClick={goBack}><CornerDownLeft size={16} aria-hidden="true" /> Back to finding</button>
              <button type="button" className="btn-icon" aria-label="Remove highlight" title="Remove highlight" onClick={() => dispatch({ type: 'trace', id: traced.id })}><X size={17} aria-hidden="true" /></button>
            </span>
          </div>
        )}
      </div>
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
          onConfirm={guarded(() => (asking === 'clear' ? clear() : analyse()))}
          onCancel={guarded(() => setAsking(null))}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={guarded(() => (edited && request.trim() ? setAsking('analyse') : analyse()))}>
            <ScanText size={17} aria-hidden="true" /> Analyse
          </button>
          <button type="button" className="btn btn-quiet" disabled={!request && !analysis} onClick={guarded(() => (edited ? setAsking('clear') : clear()))}>
            <Eraser size={17} aria-hidden="true" /> Clear All
          </button>
          {!request && !analysis && (
            <button type="button" className="btn text-brand underline underline-offset-4 hover:text-brand-deep" onClick={guarded(() => analyse(EXAMPLE_REQUEST))}>
              Try an example
            </button>
          )}
        </div>
      )}
      {(request || analysis) && (saved
        ? <p className="text-sm text-soft">Saved in this browser. Clear All deletes it.</p>
        : <p role="status" className="text-sm font-medium text-missing">This browser is not letting BriefReady save. Copy what you need before you leave or refresh.</p>)}
    </section>
  );
}
