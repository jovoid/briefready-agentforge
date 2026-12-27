import type { FindingSlot, ImpactArea, ImpactTier } from '../engine/types';

export interface Impact {
  slot: FindingSlot;
  tier: ImpactTier;
  areas: ImpactArea[];
  /** One line, shown beside the question. */
  reason: string;
}

/**
 * How much an open point can change scope, deadline or cost. Questions follow
 * this list from top to bottom, so the order inside a tier matters too.
 *
 * Tie-breaker for questions about the same decision: points the client did
 * mention (Unclear) come before points never mentioned (Missing). After that,
 * the order in which the questions were generated is kept.
 */
export const IMPACT_ORDER: Impact[] = [
  // High: work cannot be planned or priced without the answer.
  { slot: 'deadline', tier: 'high', areas: ['deadline'], reason: 'Affects deadline: sets when the work must be finished' },
  { slot: 'deliverables', tier: 'high', areas: ['scope', 'cost'], reason: 'Affects scope and cost: sets what has to be built' },
  { slot: 'features', tier: 'high', areas: ['scope', 'deadline', 'cost'], reason: 'Affects scope, deadline and cost: every feature adds work' },
  { slot: 'budget', tier: 'high', areas: ['scope', 'cost'], reason: 'Affects cost and scope: sets what is affordable' },
  // Medium: can hold up the work, or cause it to be redone.
  { slot: 'content', tier: 'medium', areas: ['deadline'], reason: 'Affects deadline: late content holds up the work' },
  { slot: 'platform', tier: 'medium', areas: ['scope', 'cost'], reason: 'Affects scope and cost: a late change means rework' },
  { slot: 'acceptance', tier: 'medium', areas: ['scope', 'deadline'], reason: 'Affects scope and deadline: decides when the work is finished' },
  { slot: 'responsibilities', tier: 'medium', areas: ['scope', 'cost'], reason: 'Affects scope and cost: decides who does what' },
  { slot: 'context', tier: 'medium', areas: ['scope'], reason: 'Affects scope: may add work that is not planned yet' },
  // Standard: direction, setup and terms after launch.
  { slot: 'design', tier: 'standard', areas: ['scope'], reason: 'Affects scope: sets the visual direction' },
  { slot: 'hosting', tier: 'standard', areas: ['cost'], reason: 'Affects cost: someone has to arrange and pay for it' },
  { slot: 'revisions', tier: 'standard', areas: ['scope', 'cost'], reason: 'Affects scope and cost: limits the rounds of changes' },
  { slot: 'maintenance', tier: 'standard', areas: ['cost'], reason: 'Affects cost: covers the work after launch' },
];

/** Headings in the client message, in the order they appear. */
export const MESSAGE_GROUPS: Array<{ tier: ImpactTier; heading: string }> = [
  { tier: 'high', heading: 'To confirm before we start' },
  { tier: 'medium', heading: 'Needed to plan the work' },
  { tier: 'standard', heading: 'Also helpful to clarify' },
];

/** Client-friendly words for the areas, in the order they are listed. */
export const AREA_WORDS: Array<[ImpactArea, string]> = [['scope', 'scope'], ['deadline', 'timeline'], ['cost', 'budget']];
