import { questionsToText } from '../engine/index.ts';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';
import StatusBadge from './StatusBadge.jsx';

const LEVELS = {
  high: ['High impact', 'bg-brand text-white'],
  medium: ['Medium impact', 'border border-brand text-brand'],
  low: ['Low impact', 'border border-line text-soft'],
};

export default function QuestionsPanel({ questions, dispatch }) {
  if (!questions.length) return <p className="text-soft">No questions to ask. All twelve decisions are settled in this request.</p>;
  const ready = questions.filter((q) => q.include && q.text.trim()).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-soft">Most important first, by effect on scope, deadline and cost. Edit any question, and untick the ones you do not want to send.</p>
        <CopyButton label="Copy as one message" disabled={!ready} getText={() => questionsToText(questions)} />
      </div>
      <p className="text-sm font-medium tabular-nums">{ready} of {questions.length} questions in the message</p>
      <ol className="space-y-4">
        {questions.map((q, i) => {
          const [label, style] = LEVELS[q.level];
          return (
            <li key={q.id} className="grid grid-cols-[2.5rem_1fr] items-start gap-x-1 gap-y-1">
              <label className="flex size-10 cursor-pointer items-center justify-center">
                <input type="checkbox" checked={q.include} onChange={(e) => dispatch({ type: 'includeQuestion', id: q.id, include: e.target.checked })} aria-label={`Include question ${i + 1} in the message`} className="size-5 cursor-pointer accent-brand" />
              </label>
              <AutoTextarea value={q.text} aria-label={`Question ${i + 1}`} onChange={(e) => dispatch({ type: 'editQuestion', id: q.id, text: e.target.value })} className={q.include ? '' : 'text-soft'} />
              <span className="col-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-soft">
                <span data-level={q.level} className={`rounded px-2 py-0.5 font-semibold ${style}`}>{label}</span>
                <StatusBadge status={q.reason} />
                <span>{q.why}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
