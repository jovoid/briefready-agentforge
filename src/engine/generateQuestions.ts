import { FEATURE_UNCLEAR, MISSING_QUESTIONS, PAGES_UNCLEAR, UNCLEAR_QUESTIONS } from '../data/questionBank';
import type { EvidenceFinding, Finding, Question } from './types';

const tidy = (quote: string) => quote.replace(/\s+/g, ' ').replace(/[.,;:!?]+$/, '');
const quoteList = (findings: EvidenceFinding[]) => {
  const quotes = [...new Set(findings.map((f) => `“${tidy(f.quote)}”`))];
  return quotes.length < 2 ? quotes.join('') : `${quotes.slice(0, -1).join(', ')} and ${quotes.at(-1)}`;
};

/**
 * Basic question list, in decision-slot order. It is not ranked by impact:
 * that is a Round 3 commitment.
 */
export function generateQuestions(findings: Finding[]): Question[] {
  const questions: Omit<Question, 'id'>[] = [];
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
  return questions.map((q, i) => ({ ...q, id: `q${i + 1}` }));
}

export function questionsToText(questions: Pick<Question, 'text'>[]): string {
  return ['QUESTIONS FOR THE CLIENT', '', ...questions.map((q, i) => `${i + 1}. ${q.text.trim()}`)].join('\n');
}
