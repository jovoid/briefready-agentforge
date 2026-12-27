import { useRef } from 'react';
import { FileSearch } from 'lucide-react';
import BriefEditor from './BriefEditor.jsx';
import ChecklistEditor from './ChecklistEditor.jsx';
import QuestionsPanel from './QuestionsPanel.jsx';
import NextStep from './NextStep.jsx';
import ReviewPanel from './ReviewPanel.jsx';

const TABS = [['review', 'Review'], ['questions', 'Questions'], ['brief', 'Brief'], ['checklist', 'Checklist']];

const EMPTY = {
  review: 'Each point in the request appears here as Confirmed, Unclear or Missing, with the client’s exact words as evidence.',
  brief: 'A draft brief appears here, written only from what the client confirmed. You can edit every field.',
  checklist: 'Confirmed deliverables and features appear here as a list you can tick, edit and extend.',
  questions: 'Questions to send back to the client appear here. They cover every Unclear and Missing point, with the most important first.',
};

export default function OutputTabs({ state, dispatch, panelRef }) {
  const buttons = useRef({});
  const { analysis, tab } = state;
  const setTab = (id) => dispatch({ type: 'tab', tab: id });
  const next = (id) => {
    setTab(id);
    buttons.current[id].focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ block: 'start' });
  };

  const onKeyDown = (e) => {
    const at = TABS.findIndex(([id]) => id === tab);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const [id] = TABS[(to + TABS.length) % TABS.length];
    setTab(id);
    buttons.current[id].focus();
  };

  return (
    <section ref={panelRef} aria-label="Analysis and outputs" className="min-w-0 scroll-mt-4 rounded-lg border border-line bg-white">
      <div role="tablist" aria-label="Outputs" onKeyDown={onKeyDown} className="grid grid-cols-4 border-b border-line sm:flex sm:px-3">
        {TABS.map(([id, label]) => (
          <button key={id} ref={(el) => { buttons.current[id] = el; }} type="button" role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls="output-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)} className={`-mb-px min-h-12 border-b-[3px] px-1 text-sm font-semibold sm:px-4 sm:text-[15px] ${tab === id ? 'border-brand text-brand' : 'border-transparent text-soft hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="output-panel" aria-labelledby={`tab-${tab}`} tabIndex={analysis ? -1 : 0} className="p-4 sm:p-5">
        {!analysis ? (
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center">
            <FileSearch size={34} strokeWidth={1.5} className="text-soft" aria-hidden="true" />
            <p className="font-semibold">Nothing analysed yet</p>
            <p className="max-w-sm text-soft">{EMPTY[tab]}</p>
          </div>
        ) : tab === 'review' ? <ReviewPanel state={state} dispatch={dispatch} onQuestions={() => next('questions')} />
          : tab === 'questions' ? <div className="space-y-5"><QuestionsPanel questions={state.questions} coverage={analysis.coverage} dispatch={dispatch} /><NextStep onClick={() => next('brief')}>Next: the draft brief</NextStep></div>
          : tab === 'brief' ? <div className="space-y-5"><BriefEditor brief={state.brief} dispatch={dispatch} /><NextStep onClick={() => next('checklist')}>Next: the checklist</NextStep></div>
          : <ChecklistEditor checklist={state.checklist} removed={state.removed} dispatch={dispatch} />}
      </div>
    </section>
  );
}
