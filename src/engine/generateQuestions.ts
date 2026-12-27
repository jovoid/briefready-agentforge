import { DEADLINE_YEAR, FEATURE_UNCLEAR, MISSING_QUESTIONS, OTHER_DATE, PAGES_UNCLEAR, UNCLEAR_QUESTIONS } from '../data/questionBank';
import { isStatedDate } from './extractors/schedule';
import type { EvidenceFinding, Finding, Question, QuestionCoverage } from './types';

const tidy = (quote: string) => quote.replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '');
const quoteList = (findings: EvidenceFinding[]) => {
  const quotes = [...new Set(findings.map((f) => `“${tidy(f.quote)}”`))];
  return quotes.length < 2 ? quotes.join('') : `${quotes.slice(0, -1).join(', ')} and ${quotes.at(-1)}`;
};

/**
 * Basic question list, in decision-slot order. It is not ranked by impact:
 * that is a Round 3 commitment.
 */
export function generateQuestions(findings: Finding[]): { questions: Question[]; coverage: QuestionCoverage } {
  const questions: Omit<Question, 'id'>[] = [];
  let superseded = 0;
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
    } else if (slot === 'deadline' && own.some(isStatedDate)) {
      // A stated date answers "ASAP": asking again would repeat a settled point.
      const groups: Array<[string[], string]> = [[['yearless'], DEADLINE_YEAR], [['partial', 'date'], UNCLEAR_QUESTIONS.deadline], [['other-date'], OTHER_DATE]];
      for (const [kinds, template] of groups) ask(unclear.filter((f) => kinds.includes(f.kind)), template);
      superseded += unclear.filter((f) => !groups.some(([kinds]) => kinds.includes(f.kind))).length;
    } else ask(unclear, UNCLEAR_QUESTIONS[slot]);
    for (const f of own) {
      if (f.status !== 'missing') continue;
      const text = MISSING_QUESTIONS[`${slot}.${f.kind}`];
      if (text) questions.push({ slot, reason: 'missing', text, findingIds: [f.id] });
    }
  }
  const count = (status: Finding['status']) => findings.filter((f) => f.status === status).length;
  const [unclear, missing] = [count('unclear'), count('missing')];
  const merged = questions.reduce((n, q) => n + q.findingIds.length - 1, 0);
  return {
    questions: questions.map((q, i) => ({ ...q, id: `q${i + 1}` })),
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

export function questionsToText(questions: Pick<Question, 'text'>[]): string {
  return ['QUESTIONS FOR THE CLIENT', '', ...questions.map((q, i) => `${i + 1}. ${q.text.trim()}`)].join('\n');
}
