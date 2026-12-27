import { useState } from 'react';
import { Eye, Flag, TextSearch } from 'lucide-react';
import { DECISION_SLOTS } from '../data/dictionaries.ts';
import StatusBadge, { STATUS } from './StatusBadge.jsx';

const LABELS = { ...Object.fromEntries(DECISION_SLOTS.map((s) => [s.id, s.label])), context: 'Other points in the request' };
const FILTERS = ['all', 'confirmed', 'unclear', 'missing'];

function FindingCard({ finding, traced, stale, onTrace }) {
  return (
    <li className={`relative rounded-md border border-l-4 border-line px-4 py-3 ${STATUS[finding.status].edge} ${traced ? 'bg-brand/5 ring-2 ring-brand' : 'bg-white'}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h4 className="min-w-0 font-semibold break-words">{finding.name}</h4>
        <StatusBadge status={finding.status} />
      </div>
      {finding.status !== 'missing' && (
        <blockquote className="mt-1.5">
          <p className="font-quote text-[17px] leading-snug break-words whitespace-pre-wrap">“{finding.quote}”</p>
          <footer className="mt-0.5 text-[13px] text-soft tabular-nums">Characters {finding.start} to {finding.end}</footer>
        </blockquote>
      )}
      {finding.explanation && <p className="mt-1.5 text-sm text-soft">{finding.explanation}</p>}
      {finding.status === 'missing' ? (
        <p className="mt-1.5 text-[13px] text-soft">No quote to trace.</p>
      ) : !stale && (
        <button type="button" id={`trace-${finding.id}`} aria-pressed={traced} aria-label={`Trace in request: ${finding.name}`} onClick={() => onTrace(finding.id)} className="card-button mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand">
          {traced ? <Eye size={15} aria-hidden="true" /> : <TextSearch size={15} aria-hidden="true" />}
          {traced ? 'Showing in request' : 'Trace in request'}
        </button>
      )}
    </li>
  );
}

function DecisionList({ slots, className = '' }) {
  return (
    <ol className={className}>
      {slots.map((slot) => (
        <li key={slot.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
          <span className={slot.tier === 1 ? 'font-semibold' : ''}>{slot.label}</span>
          <StatusBadge status={slot.status} />
        </li>
      ))}
    </ol>
  );
}

export default function ReviewPanel({ analysis, trace, stale, dispatch }) {
  const [filter, setFilter] = useState('all');
  const { findings, slots } = analysis;
  const count = (status) => (status === 'all' ? findings.length : findings.filter((f) => f.status === status).length);
  const shown = findings.filter((f) => filter === 'all' || f.status === filter);
  const groups = [...new Set(shown.map((f) => f.slot))].map((slot) => ({ slot, items: shown.filter((f) => f.slot === slot) }));

  return (
    <div className="space-y-6">
      <section aria-labelledby="decisions-title">
        <h3 id="decisions-title" className="font-semibold">Twelve project decisions</h3>
        <p className="text-sm text-soft">A decision that is only partly answered counts as Unclear.</p>
        <div className="mt-3 rounded-md border border-brand/25 bg-brand/5 px-4 pt-3 pb-1">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h4 className="font-semibold text-brand">Priority decisions (top 3)</h4>
            <p className="inline-flex items-center gap-1.5 rounded border border-brand/25 bg-white px-2 py-0.5 text-[13px] font-semibold text-brand"><Flag size={13} aria-hidden="true" /> Settle first</p>
          </div>
          <DecisionList slots={slots.filter((s) => s.tier === 1)} className="mt-1 [&>li:last-child]:border-b-0" />
        </div>
        <h4 className="mt-5 font-semibold">Other project decisions</h4>
        <DecisionList slots={slots.filter((s) => s.tier !== 1)} className="mt-1 grid gap-x-6 sm:grid-cols-2" />
      </section>
      <section aria-labelledby="findings-title">
        <h3 id="findings-title" className="font-semibold">Findings and evidence</h3>
        <div role="group" aria-label="Filter findings by status" className="mt-2 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`min-h-9 rounded-md border px-3 text-sm font-medium ${filter === f ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:border-soft'}`}>
              {f === 'all' ? 'All' : STATUS[f].label} <span className="tabular-nums">{count(f)}</span>
            </button>
          ))}
        </div>
        {stale && <p className="mt-3 text-sm font-medium text-unclear">Text changed — analyse again to trace quotes</p>}
        {!groups.length && <p className="mt-4 text-soft">No {filter} findings in this request.</p>}
        <div className="mt-4 space-y-5">
          {groups.map(({ slot, items }) => (
            <div key={slot}>
              <h3 className="mb-2 text-sm font-semibold text-soft">{LABELS[slot]}</h3>
              <ul className="space-y-2">{items.map((f) => <FindingCard key={f.id} finding={f} traced={trace?.id === f.id} stale={stale} onTrace={(id) => dispatch({ type: 'trace', id })} />)}</ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
