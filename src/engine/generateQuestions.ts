import { AREA_WORDS, IMPACT_ORDER, MESSAGE_GROUPS } from '../data/impact';
import { DEADLINE_YEAR, EVENT_DATE, EVENT_DATES, FEATURE_UNCLEAR, MISSING_QUESTIONS, OTHER_DATE, PAGES_UNCLEAR, UNCLEAR_QUESTIONS } from '../data/questionBank';
import { isStatedDate } from './extractors/schedule';
import type { EvidenceFinding, Finding, Question, QuestionCoverage } from './types';

const tidy = (quote: string) => quote.replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '');
const joinList = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const quoteList = (findings: EvidenceFinding[]) => {
  const quotes = [...new Set(findings.map((f) => `“${tidy(f.quote)}”`))];
  return joinList(quotes);
};

type Draft = Pick<Question, 'slot' | 'reason' | 'text' | 'findingIds'>;

/** Sorts by impact on scope, deadline and cost. The rule is in data/impact.ts. */
function rankByImpact(drafts: Draft[]): Question[] {
  const place = (q: Draft) => IMPACT_ORDER.findIndex((i) => i.slot === q.slot);
  const isMissing = (q: Draft) => Number(q.reason === 'missing');
  return [...drafts]
    .sort((a, b) => place(a) - place(b) || isMissing(a) - isMissing(b))
    .map((q, i) => {
      const { tier, areas, reason } = IMPACT_ORDER[place(q)]!;
      return { ...q, id: `q${i + 1}`, rank: i + 1, impactTier: tier, impactAreas: [...areas], impactReason: reason };
    });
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
  const questions = rankByImpact(drafts);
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

/**
 * One message, ready to send, from the questions as the user edited them.
 * Blank questions are left out. With nothing left to ask, there is no message.
 */
export function questionsToMessage(questions: Pick<Question, 'text' | 'impactTier' | 'impactAreas'>[]): string {
  const asked = questions.filter((q) => q.text.trim());
  if (!asked.length) return '';
  const areas = AREA_WORDS.filter(([area]) => asked.some((q) => q.impactAreas.includes(area))).map(([, word]) => word);
  const count = asked.length === 1 ? 'one quick question' : 'a few quick questions';
  let number = 0;
  const groups = MESSAGE_GROUPS.flatMap(({ tier, heading }) => {
    const own = asked.filter((q) => q.impactTier === tier);
    return own.length ? [`${heading}:\n${own.map((q) => `${++number}. ${q.text.trim()}`).join('\n')}`] : [];
  });
  return [
    'Hi,',
    `Thank you for sharing the brief. Before we start, we have ${count} to confirm the ${joinList(areas)}.`,
    ...groups,
    `Once ${asked.length === 1 ? 'this is' : 'these are'} confirmed, we will update the brief and share the plan.`,
  ].join('\n\n');
}
