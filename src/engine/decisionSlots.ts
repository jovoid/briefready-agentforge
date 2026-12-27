import { DECISION_SLOTS, DELIVERABLES } from '../data/dictionaries';
import type { Gap } from './extractors/people';
import type { Candidate, Finding, MissingFinding, SlotSummary } from './types';

const PAGED = new Set(DELIVERABLES.filter((d) => d.paged).map((d) => d.name));

/** Turns candidates into findings and adds a Missing finding for every gap. */
export function resolveFindings(candidates: Candidate[], gaps: Gap[]): Finding[] {
  const missing: Omit<MissingFinding, 'id'>[] = gaps.map((g) => ({ ...g, status: 'missing' }));
  for (const slot of DECISION_SLOTS) {
    if (!candidates.some((c) => c.slot === slot.id && !isSideDate(c))) {
      missing.push({ slot: slot.id, kind: 'slot', status: 'missing', name: slot.label, explanation: slot.missing });
    }
  }
  const deliverables = candidates.filter((c) => c.slot === 'deliverables');
  if (deliverables.length && deliverables.every((c) => c.kind === 'pages')) {
    missing.push({ slot: 'deliverables', kind: 'type', status: 'missing', name: 'What is being built', explanation: 'Pages are mentioned, but not what they belong to.' });
  }
  const paged = deliverables.filter((c) => PAGED.has(c.name));
  if (paged.length && !deliverables.some((c) => c.kind === 'pages')) {
    const screens = paged.every((c) => /app/i.test(c.name));
    missing.push({ slot: 'deliverables', kind: 'pages', status: 'missing', name: `Number of ${screens ? 'screens' : 'pages'}`, explanation: `The number and names of ${screens ? 'screens' : 'pages'} are not mentioned.` });
  }
  const order = [...DECISION_SLOTS.map((s) => s.id as string), 'context'];
  const rank = (slot: string) => order.indexOf(slot);
  const all = [...candidates, ...missing];
  return all
    .map((finding, i) => ({ finding, i }))
    .sort((a, b) => rank(a.finding.slot) - rank(b.finding.slot) || position(a.finding) - position(b.finding) || a.i - b.i)
    .map(({ finding }, i) => ({ ...finding, id: `f${i + 1}` }) as Finding);
}

const isSideDate = (c: Candidate) => c.slot === 'deadline' && c.kind === 'milestone';
const position = (f: Candidate | Omit<MissingFinding, 'id'>) => (f.status === 'missing' ? Number.MAX_SAFE_INTEGER : f.start);

/** One status for each of the twelve decisions, whatever the request says. */
export function summariseSlots(findings: Finding[]): SlotSummary[] {
  return DECISION_SLOTS.map(({ id, label, tier }) => {
    const all = findings.filter((f) => f.slot === id && !(id === 'deadline' && f.kind === 'milestone'));
    // A full date settles "ASAP". The finding stays listed, but leaves nothing open.
    const dated = id === 'deadline' && all.some((f) => f.kind === 'date' && f.status === 'confirmed');
    const own = dated ? all.filter((f) => f.kind !== 'urgency') : all;
    const confirmed = own.filter((f) => f.status === 'confirmed');
    const unclear = own.filter((f) => f.status === 'unclear');
    const missing = own.filter((f) => f.status === 'missing');
    const base = { id, label, tier };
    const names = (list: Finding[]) => list.map((f) => f.name.toLowerCase()).join(', ');
    if (!confirmed.length && !unclear.length) return { ...base, status: 'missing', note: missing[0]?.explanation ?? 'Not mentioned.' };
    if (!confirmed.length) return { ...base, status: 'unclear', note: (unclear.find((f) => f.kind !== 'urgency') ?? unclear[0]!).explanation };
    // Partly answered is not settled, for every decision alike.
    if (missing.length || unclear.length) {
      const open = [missing.length ? `Not mentioned: ${names(missing)}.` : '', unclear.length ? `Still unclear: ${names(unclear)}.` : ''];
      return { ...base, status: 'unclear', note: ['Partly answered.', ...open].filter(Boolean).join(' ') };
    }
    return { ...base, status: 'confirmed', note: confirmed[0]!.explanation };
  });
}
