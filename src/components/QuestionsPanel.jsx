import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { coverageToText, questionsToMessage } from '../engine/index.ts';
import AutoTextarea from './AutoTextarea.jsx';
import CopyButton from './CopyButton.jsx';
import ImpactBadge from './ImpactBadge.jsx';
import StatusBadge from './StatusBadge.jsx';

export default function QuestionsPanel({ questions, coverage, dispatch }) {
  const [preview, setPreview] = useState(false);
  if (!questions.length) return <p className="text-soft">{coverageToText(coverage)}</p>;
  const message = questionsToMessage(questions);
  const Chevron = preview ? ChevronDown : ChevronRight;

  return (
    <div className="space-y-4">
      <div className="max-w-prose space-y-1 text-sm">
        <p className="font-medium">Ordered by impact on scope, deadline and cost.</p>
        <p className="text-soft">{coverageToText(coverage)} Edit them before you send.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton label="Copy as one message" getText={() => message} disabled={!message} />
        <button type="button" className="btn btn-quiet" aria-expanded={preview} aria-controls="message-preview" onClick={() => setPreview(!preview)}>
          <Chevron size={16} aria-hidden="true" /> Preview message
        </button>
      </div>
      {!message && <p role="status" className="text-sm text-unclear">Every question is blank, so there is no message to copy.</p>}
      <div id="message-preview" role="region" aria-label="Message preview" hidden={!preview} className="rounded-md border border-line bg-canvas p-4">
        <p className="text-sm break-words whitespace-pre-wrap">{message || 'Nothing to send yet.'}</p>
      </div>
      <ol className="space-y-4">
        {questions.map((q) => (
          <li key={q.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] items-start gap-x-2 gap-y-1.5">
            <span aria-hidden="true" className="pt-2 text-right text-soft tabular-nums">{q.rank}.</span>
            <AutoTextarea value={q.text} aria-label={`Question ${q.rank}`} aria-describedby={`impact-${q.id}`} onChange={(e) => dispatch({ type: 'editQuestion', id: q.id, text: e.target.value })} />
            <div id={`impact-${q.id}`} className="col-start-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <ImpactBadge tier={q.impactTier} />
              <StatusBadge status={q.reason} />
              <span className="text-[13px] text-soft">{q.impactReason}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
