import { useRef, useState } from 'react';
import { CircleDashed, Plus, Trash2 } from 'lucide-react';
import { checklistToText, TO_BE_CONFIRMED } from '../engine/index.ts';
import { useSettled } from '../state/useSettled.js';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';

export default function ChecklistEditor({ checklist, removed, dispatch }) {
  const [draft, setDraft] = useState('');
  const input = useRef(null);
  const { moved, settled } = useSettled();
  const agreed = checklist.filter((i) => !i.unresolved);
  const pending = checklist.filter((i) => i.unresolved);
  const counted = agreed.filter((i) => i.text.trim());
  const done = counted.filter((i) => i.done).length;

  const add = (e) => {
    e.preventDefault();
    if (draft.trim()) dispatch({ type: 'addItem', text: draft.trim() });
    setDraft('');
    input.current?.focus();
  };

  // The next item moves up under the pointer, so a double-click must act on one item only.
  const once = (action) => {
    if (!settled()) return;
    moved();
    dispatch(action);
    input.current?.focus({ preventScroll: true });
  };

  const row = (item) => {
    const open = !item.text.trim() || item.text.includes(TO_BE_CONFIRMED);
    return (
      <li key={item.id} className="flex flex-wrap items-start gap-2 sm:flex-nowrap">
        {item.unresolved ? (
          <span className="flex size-10 shrink-0 items-center justify-center text-unclear"><CircleDashed size={18} aria-hidden="true" /></span>
        ) : (
          <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center">
            <input type="checkbox" checked={item.done} onChange={(e) => dispatch({ type: 'toggleItem', id: item.id, done: e.target.checked })} aria-label={`Mark complete: ${item.text}`} className="size-5 cursor-pointer accent-brand" />
          </label>
        )}
        <div className="min-w-0 flex-1">
          <AutoTextarea value={item.text} aria-label={item.unresolved ? 'Pending item' : 'Checklist item'} onChange={(e) => dispatch({ type: 'editItem', id: item.id, text: e.target.value })} className={`${item.done ? 'text-soft line-through' : ''} ${open ? 'border-dashed text-soft italic' : ''}`} />
        </div>
        {item.unresolved && !open && <button type="button" className="btn btn-quiet" onClick={() => once({ type: 'agreeItem', id: item.id })}>Mark agreed</button>}
        <button type="button" className="btn-icon" aria-label={`Remove: ${item.text}`} title="Remove item" onClick={() => once({ type: 'removeItem', id: item.id })}>
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </li>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-soft"><span className="tabular-nums">{done} of {counted.length}</span> confirmed items complete.</p>
        <CopyButton label="Copy checklist" getText={() => checklistToText(checklist)} />
      </div>
      {agreed.length === 0 && <p className="text-soft">No confirmed items yet. Add an item below.</p>}
      {agreed.length > 0 && <ul className="space-y-2">{agreed.map(row)}</ul>}
      <div role="status">
        {removed && (
          <p className="flex flex-wrap items-center gap-2 rounded-md bg-canvas px-3 py-2 text-sm">
            <span className="min-w-0 break-words">Removed “{removed.item.text}”.</span>
            <button type="button" className="btn btn-quiet" onClick={() => { dispatch({ type: 'undoRemove' }); input.current?.focus({ preventScroll: true }); }}>Undo</button>
          </p>
        )}
      </div>
      <form onSubmit={add} className="flex gap-2 border-t border-line pt-4">
        <label htmlFor="new-item" className="sr-only">New checklist item</label>
        <input id="new-item" ref={input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New checklist item" autoComplete="off" className="field placeholder:text-soft" />
        <button type="submit" className="btn btn-quiet" disabled={!draft.trim()}><Plus size={17} aria-hidden="true" /> Add item</button>
      </form>
      {pending.length > 0 && (
        <section aria-labelledby="pending-title" className="rounded-md border border-dashed border-unclear/40 bg-unclear-bg/40 p-3 sm:p-4">
          <h3 id="pending-title" className="font-semibold text-unclear">Pending client confirmation</h3>
          <p className="mb-3 text-sm text-soft">Not agreed yet, so not counted above. Once the client answers, replace the wording and mark the item agreed. This changes the checklist only, not the brief or questions, and has no undo.</p>
          <ul className="space-y-2">{pending.map(row)}</ul>
        </section>
      )}
    </div>
  );
}
