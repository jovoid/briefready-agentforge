import { useEffect, useLayoutEffect, useRef } from 'react';
import { Pencil, X } from 'lucide-react';
import StatusBadge from './StatusBadge.jsx';

const shorten = (quote) => (quote.length > 90 ? `${quote.slice(0, 88).trimEnd()}…` : quote);

/**
 * Read-only copy of the request with one finding's exact words marked. The mark
 * is cut by position, never searched for, so a repeated phrase is not confused.
 */
export default function RequestHighlight({ text, trace, inputRef, onEdit, onClear }) {
  const { status, label, start, end } = trace;
  const view = useRef(null);
  const mark = useRef(null);

  // Keep the height the user gave the text box by dragging its corner.
  useLayoutEffect(() => {
    view.current.style.height = inputRef.current?.style.height ?? '';
  }, [inputRef]);

  useEffect(() => {
    const box = view.current;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    const { top, bottom, height } = box.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) {
      // The box is on screen: scroll inside it only, so the finding stays put.
      const m = mark.current.getBoundingClientRect();
      box.scrollTo({ top: box.scrollTop + m.top - top - (height - m.height) / 2, behavior });
    } else mark.current.scrollIntoView({ behavior, block: 'center' });
  }, [start, end]);

  return (
    <div id="request-view" className="flex flex-col gap-3">
      <div className="rounded-md border border-line bg-canvas px-3 py-2">
        <div role="status" className="text-sm">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1"><StatusBadge status={status} /> <strong className="font-semibold break-words">{label}</strong></p>
          <p className="mt-1 break-words">Highlighted: “{shorten(text.slice(start, end))}” <span className="whitespace-nowrap text-soft tabular-nums">(chars {start}–{end})</span></p>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className="btn btn-quiet" onClick={onEdit}><Pencil size={16} aria-hidden="true" /> Back to editing</button>
          <button type="button" className="btn btn-quiet" onClick={onClear}><X size={16} aria-hidden="true" /> Clear highlight</button>
        </div>
      </div>
      <div ref={view} role="region" aria-label="Original request, read only" tabIndex={0} className="field h-64 overflow-y-auto font-quote text-[17px] leading-relaxed break-words whitespace-pre-wrap lg:h-[46vh]">
        {text.slice(0, start)}
        <mark ref={mark} className={`trace-mark trace-${status}`}>{text.slice(start, end)}</mark>
        {text.slice(end)}
      </div>
    </div>
  );
}
