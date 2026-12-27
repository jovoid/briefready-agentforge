import { useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { checklistToText, TO_BE_CONFIRMED } from '../engine/index.ts';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';

export default function ChecklistEditor({ checklist, removed, dispatch }) {
  const [draft, setDraft] = useState('');
  const input = useRef(null);
  const done = checklist.filter((i) => i.done).length;

  const add = (e) => {
    e.preventDefault();
    if (draft.trim()) dispatch({ type: 'addItem', text: draft.trim() });
    setDraft('');
    input.current?.focus();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-soft"><span className="tabular-nums">{done} of {checklist.length}</span> complete. Listed from Confirmed deliverables and features.</p>
        <CopyButton label="Copy checklist" getText={() => checklistToText(checklist)} />
      </div>
      {checklist.length === 0 && <p className="text-soft">The checklist is empty. Add an item below.</p>}
      <ul className="space-y-2">
        {checklist.map((item) => (
          <li key={item.id} className="flex items-start gap-2">
            <label className="flex size-10 shrink-0 cursor-pointer items-center justify-center">
              <input type="checkbox" checked={item.done} onChange={(e) => dispatch({ type: 'toggleItem', id: item.id, done: e.target.checked })} aria-label={`Mark complete: ${item.text}`} className="size-5 cursor-pointer accent-brand" />
            </label>
            <AutoTextarea value={item.text} aria-label="Checklist item" onChange={(e) => dispatch({ type: 'editItem', id: item.id, text: e.target.value })} className={`${item.done ? 'text-soft line-through' : ''} ${item.text.includes(TO_BE_CONFIRMED) ? 'border-dashed text-soft italic' : ''}`} />
            <button type="button" className="btn-icon" aria-label={`Remove: ${item.text}`} title="Remove item" onClick={() => { dispatch({ type: 'removeItem', id: item.id }); input.current?.focus({ preventScroll: true }); }}>
              <Trash2 size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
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
    </div>
  );
}
