import { createContext } from './classify';
import { resolveFindings, summariseSlots } from './decisionSlots';
import { extract } from './extract';
import { generateBrief } from './generateBrief';
import { generateChecklist } from './generateChecklist';
import { generateQuestions } from './generateQuestions';
import type { AnalysisResult, Finding } from './types';

export { checkInput } from './checkInput';
export { briefToText, TO_BE_CONFIRMED } from './generateBrief';
export { checklistToText } from './generateChecklist';
export { coverageToText, questionsToText } from './generateQuestions';
export type * from './types';

/** No quote, no fact: stops the analysis rather than show unproven evidence. */
export function assertEvidence(text: string, findings: Finding[]): void {
  for (const f of findings) {
    if (f.status === 'missing') {
      if ('quote' in f || 'start' in f || 'end' in f) throw new Error(`Missing finding "${f.name}" must not carry evidence.`);
    } else if (!f.quote || text.slice(f.start, f.end) !== f.quote) {
      throw new Error(`Evidence for "${f.name}" does not match the request.`);
    }
  }
}

export function isEmptyRequest(text: string): boolean {
  return !/[\p{L}\p{N}]/u.test(text);
}

/** Analyses one request. Pure and local: same text in, same result out. */
export function analyse(text: string): AnalysisResult {
  if (isEmptyRequest(text)) throw new Error('The request is empty.');
  const { candidates, gaps } = extract(createContext(text));
  const findings = resolveFindings(candidates, gaps);
  assertEvidence(text, findings);
  return { text, findings, slots: summariseSlots(findings), brief: generateBrief(findings), checklist: generateChecklist(findings), ...generateQuestions(findings) };
}
