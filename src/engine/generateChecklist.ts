import { confirmedOnly, TO_BE_CONFIRMED } from './generateBrief';
import type { ChecklistItem, Finding } from './types';

export function generateChecklist(findings: Finding[]): ChecklistItem[] {
  const items: Array<Omit<ChecklistItem, 'id' | 'done'>> = [];
  const facts = confirmedOnly(findings);
  for (const f of facts) {
    if (f.slot === 'deliverables') items.push({ text: f.kind === 'pages' ? (f.name === 'Named pages' ? `Pages: ${f.value}` : f.value) : f.name, unresolved: false });
  }
  if (!facts.some((f) => f.slot === 'deliverables')) items.push({ text: `Main deliverable: ${TO_BE_CONFIRMED}`, unresolved: true });
  else {
    if (findings.some((f) => f.slot === 'deliverables' && f.kind === 'pages' && f.status !== 'confirmed')) items.push({ text: `Pages or screens: ${TO_BE_CONFIRMED}`, unresolved: true });
    if (findings.some((f) => f.slot === 'deliverables' && f.kind !== 'pages' && f.status !== 'confirmed')) items.push({ text: `Other deliverables: ${TO_BE_CONFIRMED}`, unresolved: true });
  }
  for (const f of facts) if (f.slot === 'features') items.push({ text: f.value, unresolved: false });
  if (findings.some((f) => f.slot === 'features' && f.status !== 'confirmed')) {
    items.push({ text: `${facts.some((f) => f.slot === 'features') ? 'Other features' : 'Features'}: ${TO_BE_CONFIRMED}`, unresolved: true });
  }
  return items.map((item, i) => ({ ...item, id: `c${i + 1}`, done: false }));
}

export function checklistToText(items: Pick<ChecklistItem, 'text' | 'done'>[]): string {
  return ['DELIVERABLES CHECKLIST', '', ...items.map((i) => `[${i.done ? 'x' : ' '}] ${i.text.trim()}`)].join('\n');
}
