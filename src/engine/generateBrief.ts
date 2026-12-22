import type { BriefSection, EvidenceFinding, Finding, FindingSlot } from './types';

export const TO_BE_CONFIRMED = 'To be confirmed';

type Confirmed = EvidenceFinding & { status: 'confirmed' };

/** The generators' only way in: nothing but Confirmed findings gets through. */
export function confirmedOnly(findings: Finding[]): Confirmed[] {
  return findings.filter((f): f is Confirmed => f.status === 'confirmed');
}

const lines = (items: string[]) => items.map((i) => `- ${i}`).join('\n');
const joinNames = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function generateBrief(findings: Finding[]): BriefSection[] {
  const facts = confirmedOnly(findings);
  const of = (slot: FindingSlot, kind?: string) => facts.filter((f) => f.slot === slot && (!kind || f.kind === kind));
  const isOpen = (slot: FindingSlot, kind?: string) => findings.some((f) => f.slot === slot && f.status !== 'confirmed' && (!kind || f.kind === kind));
  const section = (id: string, label: string, value: string): BriefSection => ({ id, label, value: value || TO_BE_CONFIRMED, resolved: Boolean(value) });

  const deliverables = of('deliverables').filter((f) => f.kind !== 'pages').map((f) => f.name);
  const pages = of('deliverables', 'pages');
  const features = of('features').map((f) => f.value);
  const deadline = of('deadline', 'date')[0];
  const milestones = of('deadline', 'milestone');
  const business = of('context', 'business')[0]?.value;
  const article = business && !/^(?:the|our|my|a|an)\b/i.test(business) ? (/^[aeiou]/i.test(business) ? 'an ' : 'a ') : '';

  const title = deliverables.length ? `${joinNames(deliverables)}${business ? ` for ${article}${business}` : ''}` : '';
  const description = deliverables.length || business || features.length
    ? [
        deliverables.length ? `The client has asked for: ${joinNames(deliverables)}.` : `Project type: ${TO_BE_CONFIRMED}.`,
        business ? `About the client: ${business}.` : '',
        features.length ? `Requested features: ${features.join('; ')}.` : '',
      ].filter(Boolean).join(' ')
    : '';

  const deliverableLines = [...deliverables];
  if (pages.length) deliverableLines.push(...pages.map((p) => (p.name.startsWith('Number') ? capitalise(p.value) : `Pages: ${p.value}`)));
  if (deliverableLines.length && isOpen('deliverables', 'pages')) deliverableLines.push(`Pages or screens: ${TO_BE_CONFIRMED}`);
  if (deliverableLines.length && (isOpen('deliverables', 'deliverable') || isOpen('deliverables', 'type'))) deliverableLines.push(`Other deliverables: ${TO_BE_CONFIRMED}`);
  const featureLines = [...features];
  if (features.length && isOpen('features')) featureLines.push(`Other features the client mentioned: ${TO_BE_CONFIRMED}`);

  const list = (slot: FindingSlot, rest = 'Remaining details') => {
    const values = of(slot).map((f) => capitalise(f.value));
    return values.length ? lines(isOpen(slot) ? [...values, `${rest}: ${TO_BE_CONFIRMED}`] : values) : '';
  };

  const sections = [
    section('title', 'Project title', title),
    section('description', 'Project description', description),
    section('deliverables', 'Deliverables', lines(deliverableLines)),
    section('features', 'Features', lines(featureLines)),
    section('deadline', 'Deadline', deadline ? `${capitalise(deadline.value)}${deadline.explanation ? ' (year not stated in the request)' : ''}` : ''),
    section('design', 'Design direction', list('design')),
    section('content', 'Content', list('content')),
    section('budget', 'Budget', of('budget')[0] ? capitalise(of('budget')[0]!.value) : ''),
    section('platform', 'Platform and technology', list('platform')),
    section('hosting', 'Hosting and domain', list('hosting')),
    section('responsibilities', 'Responsibilities', list('responsibilities')),
    section('revisions', 'Revisions', list('revisions')),
    section('acceptance', 'Acceptance and approval', list('acceptance')),
    section('maintenance', 'After-launch maintenance', list('maintenance')),
  ];
  if (milestones.length) sections.splice(5, 0, section('milestones', 'Milestones', lines(milestones.map((m) => m.quote))));
  const excluded = of('context', 'exclusion');
  if (excluded.length) sections.push(section('excluded', 'Not wanted', lines(excluded.map((e) => e.value))));
  return sections;
}

export function briefToText(sections: Pick<BriefSection, 'label' | 'value'>[]): string {
  return ['PROJECT BRIEF', ...sections.map((s) => `${s.label}\n${s.value.trim() || TO_BE_CONFIRMED}`)].join('\n\n');
}
