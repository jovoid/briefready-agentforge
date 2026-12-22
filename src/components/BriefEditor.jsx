import { briefToText, TO_BE_CONFIRMED } from '../engine/index.ts';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';

export default function BriefEditor({ brief, dispatch }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-soft">Written from Confirmed findings only. Every field can be edited.</p>
        <CopyButton label="Copy brief" getText={() => briefToText(brief)} />
      </div>
      <div className="space-y-4">
        {brief.map((s) => {
          const open = !s.value.trim() || s.value.trim() === TO_BE_CONFIRMED;
          return (
            <div key={s.id} className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-4">
              <label htmlFor={`brief-${s.id}`} className="pt-2 text-sm font-semibold">{s.label}</label>
              <AutoTextarea id={`brief-${s.id}`} value={s.value} placeholder={TO_BE_CONFIRMED} onChange={(e) => dispatch({ type: 'editBrief', id: s.id, value: e.target.value })} className={open ? 'border-dashed text-soft italic placeholder:text-soft' : ''} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
