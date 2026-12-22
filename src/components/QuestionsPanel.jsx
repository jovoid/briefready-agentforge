import { questionsToText } from '../engine/index.ts';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';
import StatusBadge from './StatusBadge.jsx';

export default function QuestionsPanel({ questions, dispatch }) {
  if (!questions.length) return <p className="text-soft">No questions to ask. All twelve decisions are settled in this request.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-sm text-soft">One question for each Unclear or Missing point, in decision order. Edit them before you send.</p>
        <CopyButton label="Copy questions" getText={() => questionsToText(questions)} />
      </div>
      <ol className="space-y-3">
        {questions.map((q, i) => (
          <li key={q.id} className="grid grid-cols-[1.75rem_1fr] items-start gap-x-2 gap-y-1 sm:grid-cols-[1.75rem_1fr_6.5rem]">
            <span aria-hidden="true" className="pt-2 text-right text-soft tabular-nums">{i + 1}.</span>
            <AutoTextarea value={q.text} aria-label={`Question ${i + 1}`} onChange={(e) => dispatch({ type: 'editQuestion', id: q.id, text: e.target.value })} />
            <span className="col-start-2 sm:col-start-3 sm:pt-2"><StatusBadge status={q.reason} /></span>
          </li>
        ))}
      </ol>
    </div>
  );
}
