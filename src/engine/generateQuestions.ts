import { DEADLINE_YEAR, EVENT_DATE, EVENT_DATES, FEATURE_UNCLEAR, FLEXIBLE_DATE, MISSING_QUESTIONS, OTHER_DATE, PAGES_UNCLEAR, UNCLEAR_QUESTIONS } from '../data/questionBank';
import { HOSTED_ONLY, IMPACT, NOT_HOSTED } from '../data/impact';
import { isStatedDate } from './extractors/schedule';
import type { EvidenceFinding, Finding, Impact, ImpactLevel, Question, QuestionCoverage } from './types';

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

/** One question for each gap, or group of related gaps, most important first. */
export function generateQuestions(findings: Finding[]): { questions: Question[]; coverage: QuestionCoverage } {
  const drafts: Draft[] = [];
  let superseded = 0;
  const slots = [...new Set(findings.map((f) => f.slot))];
  for (const slot of slots) {
    const own = findings.filter((f) => f.slot === slot);
    const unclear = own.filter((f): f is EvidenceFinding => f.status === 'unclear');
    const ask = (group: EvidenceFinding[], template: string) => {
      if (group.length) drafts.push({ slot, reason: 'unclear', text: template.replace('{quotes}', () => quoteList(group)), findingIds: group.map((f) => f.id) });
    };
    if (slot === 'features') for (const f of unclear) ask([f], FEATURE_UNCLEAR);
    else if (slot === 'context') for (const f of unclear) ask([f], UNCLEAR_QUESTIONS.context);
    else if (slot === 'deliverables') {
      ask(unclear.filter((f) => f.kind !== 'pages'), UNCLEAR_QUESTIONS.deliverables);
      ask(unclear.filter((f) => f.kind === 'pages'), PAGES_UNCLEAR);
    } else if (slot === 'deadline' && own.some(isStatedDate)) {
      // A stated date answers "ASAP": asking again would repeat a settled point.
      const groups: Array<[string[], string]> = [[['yearless'], DEADLINE_YEAR], [['partial', 'date'], UNCLEAR_QUESTIONS.deadline], [['other-date'], OTHER_DATE]];
      for (const [kinds, template] of groups) ask(unclear.filter((f) => kinds.includes(f.kind)), template);
      const flexible = unclear.filter((f) => f.kind === 'flexible');
      if (flexible.length) ask(flexible, FLEXIBLE_DATE.replace('{quotes}', () => quoteList([own.find((f): f is EvidenceFinding => f.status !== 'missing' && isStatedDate(f))!, ...flexible])));
      const stated = own.find((f): f is EvidenceFinding => f.status !== 'missing' && isStatedDate(f))!;
      const events = unclear.filter((f) => f.kind === 'mentioned');
      ask(events, (events.length > 1 ? EVENT_DATES : EVENT_DATE).replace('{deadline}', () => quoteList([stated])));
      const asked = new Set(drafts.flatMap((q) => q.findingIds));
      superseded += unclear.filter((f) => !asked.has(f.id)).length;
    } else ask(unclear, UNCLEAR_QUESTIONS[slot]);
    for (const f of own) {
      if (f.status !== 'missing') continue;
      const text = MISSING_QUESTIONS[`${slot}.${f.kind}`];
      if (text) drafts.push({ slot, reason: 'missing', text, findingIds: [f.id] });
    }
  }
  const count = (status: Finding['status']) => findings.filter((f) => f.status === status).length;
  const [unclear, missing] = [count('unclear'), count('missing')];
  const questions = rank(drafts, findings);
  const merged = questions.reduce((n, q) => n + q.findingIds.length - 1, 0);
  return {
    questions,
    coverage: { unclear, missing, gaps: unclear + missing, questions: questions.length, merged, superseded },
  };
}

/** States exactly how the questions relate to the gaps, e.g. "12 questions for 14 ...". */
export function coverageToText({ gaps, questions, merged, superseded }: QuestionCoverage): string {
  if (!gaps) return 'No questions to ask. All twelve decisions are settled in this request.';
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const notes = [
    merged ? `${merged} ${merged === 1 ? 'shares' : 'share'} a question with a related point` : '',
    superseded ? `${superseded} ${superseded === 1 ? 'needs' : 'need'} no question because a date is stated` : '',
  ].filter(Boolean);
  return `${plural(questions, 'question')} for ${plural(gaps, 'Unclear or Missing point')}${notes.length ? `: ${notes.join(', and ')}` : ''}.`;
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
