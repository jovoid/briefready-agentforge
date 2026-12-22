import { useEffect, useRef } from 'react';

/** Inline confirmation, shown only when an action would discard edits. */
export default function ConfirmBar({ message, action, onConfirm, onCancel }) {
  const keep = useRef(null);
  useEffect(() => keep.current?.focus(), []);
  return (
    <div role="alertdialog" aria-label={message} onKeyDown={(e) => e.key === 'Escape' && onCancel()} className="rounded-md border border-unclear/40 bg-unclear-bg p-3">
      <p className="text-sm font-medium text-unclear">{message}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button ref={keep} type="button" className="btn btn-quiet" onClick={onCancel}>Keep my edits</button>
        <button type="button" className="btn btn-primary" onClick={onConfirm}>{action}</button>
      </div>
    </div>
  );
}
