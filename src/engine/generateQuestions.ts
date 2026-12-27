import { FEATURE_UNCLEAR, MISSING_QUESTIONS, PAGES_UNCLEAR, UNCLEAR_QUESTIONS } from '../data/questionBank';
import { HOSTED_ONLY, IMPACT, NOT_HOSTED } from '../data/impact';
import type { EvidenceFinding, Finding, Impact, ImpactLevel, Question } from './types';

const tidy = (quote: string) => quote.replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '');
const quoteList = (findings: EvidenceFinding[]) => {
  const quotes = [...new Set(findings.map((f) => `“${tidy(f.quote)}”`))];
  return quotes.length < 2 ? quotes.join('') : `${quotes.slice(0, -1).join(', ')} and ${quotes.at(-1)}`;
};

type Draft = Pick<Question, 'slot' | 'reason' | 'text' | 'findingIds'>;

const total = (i: Impact) => i.scope + i.deadline + i.cost;
const levelOf = (i: Impact): ImpactLevel => (total(i) >= 7 ? 'high' : total(i) >= 4 ? 'medium' : 'low');

function explainImpact(i: Impact): string {
  const top = Math.max(i.scope, i.deadline, i.cost);
  const parts = (['scope', 'deadline', 'cost'] as const).filter((k) => i[k] >= Math.max(1, Math.min(top, 2)));
  return `Affects ${parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`}`;
}

/** Orders questions by their combined effect on scope, deadline and cost. */
function rank(drafts: Draft[], findings: Finding[]): Question[] {
  const deliverables = findings.filter((f) => f.slot === 'deliverables' && f.status !== 'missing' && f.kind !== 'pages');
  const nothingToHost = deliverables.length > 0 && deliverables.every((f) => NOT_HOSTED.includes(f.name));
  return drafts
    .map((q) => {
      const kind = findings.find((f) => f.id === q.findingIds[0])!.kind;
      const minor = nothingToHost && HOSTED_ONLY.includes(q.slot);
      const impact = minor ? { scope: 0, deadline: 0, cost: 1 } : IMPACT[`${q.slot}.${kind}`] ?? IMPACT[q.slot]!;
      return { ...q, impact, level: levelOf(impact), why: minor ? 'Rarely needed for this kind of work' : explainImpact(impact), include: !minor };
    })
    // At equal impact, a point never mentioned comes before one half answered.
    // The sort is stable, so remaining ties keep decision order.
    .sort((a, b) => total(b.impact) - total(a.impact) || Number(b.reason === 'missing') - Number(a.reason === 'missing'))
    .map((q, i) => ({ ...q, id: `q${i + 1}` }));
}

/** One question for each gap, most important first. */
export function generateQuestions(findings: Finding[]): Question[] {
  const questions: Draft[] = [];
  const slots = [...new Set(findings.map((f) => f.slot))];
  for (const slot of slots) {
    const own = findings.filter((f) => f.slot === slot);
    const unclear = own.filter((f): f is EvidenceFinding => f.status === 'unclear');
    const ask = (group: EvidenceFinding[], template: string) => {
      if (group.length) questions.push({ slot, reason: 'unclear', text: template.replace('{quotes}', quoteList(group)), findingIds: group.map((f) => f.id) });
    };
    if (slot === 'features') for (const f of unclear) ask([f], FEATURE_UNCLEAR);
    else if (slot === 'context') for (const f of unclear) ask([f], UNCLEAR_QUESTIONS.context);
    else if (slot === 'deliverables') {
      ask(unclear.filter((f) => f.kind !== 'pages'), UNCLEAR_QUESTIONS.deliverables);
      ask(unclear.filter((f) => f.kind === 'pages'), PAGES_UNCLEAR);
    } else {
      // A firm date answers "ASAP": asking again would repeat a settled point.
      const dated = own.some((f) => f.status === 'confirmed' && f.kind === 'date');
      ask(slot === 'deadline' && dated ? unclear.filter((f) => f.kind === 'other-date') : unclear, slot === 'deadline' && dated ? 'You mentioned {quotes}. What is due on that date?' : UNCLEAR_QUESTIONS[slot]);
    }
    for (const f of own) {
      if (f.status !== 'missing') continue;
      const text = MISSING_QUESTIONS[`${slot}.${f.kind}`];
      if (text) questions.push({ slot, reason: 'missing', text, findingIds: [f.id] });
    }
  }
  return rank(questions, findings);
}

/** One message, ready to send. Questions left out or emptied are skipped. */
export function questionsToText(questions: Pick<Question, 'text' | 'include'>[]): string {
  const chosen = questions.filter((q) => q.include && q.text.trim());
  if (!chosen.length) return '';
  const one = chosen.length === 1;
  return [
    'Hi,',
    '',
    `Thank you for your message. Before we start, could you please help with ${one ? 'this point' : 'these points? The most important ones come first'}${one ? '?' : '.'}`,
    '',
    ...chosen.map((q, i) => `${i + 1}. ${q.text.trim()}`),
    '',
    'Thank you!',
  ].join('\n');
}
