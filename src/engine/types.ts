export type Status = 'confirmed' | 'unclear' | 'missing';

export type SlotId =
  | 'deadline'
  | 'deliverables'
  | 'features'
  | 'acceptance'
  | 'design'
  | 'content'
  | 'budget'
  | 'platform'
  | 'hosting'
  | 'revisions'
  | 'responsibilities'
  | 'maintenance';

/** `context` holds useful facts that answer none of the twelve decisions. */
export type FindingSlot = SlotId | 'context';

export type VagueGroupId =
  | 'time'
  | 'relativeDate'
  | 'style'
  | 'quantity'
  | 'hedge'
  | 'deferred'
  | 'question';

export interface VagueHit {
  group: VagueGroupId;
  quote: string;
  start: number;
  end: number;
}

interface FindingBase {
  id: string;
  slot: FindingSlot;
  /** Distinguishes findings inside a slot, e.g. `pages` within deliverables. */
  kind: string;
  name: string;
  explanation: string;
}

/** Confirmed and Unclear findings always carry evidence. */
export interface EvidenceFinding extends FindingBase {
  status: 'confirmed' | 'unclear';
  quote: string;
  start: number;
  end: number;
  /** Short text the brief may use. Only ever read from Confirmed findings. */
  value: string;
  vagueTerms: VagueHit[];
}

/** Missing findings have no evidence fields at all, so none can be invented. */
export interface MissingFinding extends FindingBase {
  status: 'missing';
}

export type Finding = EvidenceFinding | MissingFinding;

export type Candidate = Omit<EvidenceFinding, 'id'>;

export interface SlotSummary {
  id: SlotId;
  label: string;
  tier: 1 | 2;
  status: Status;
  note: string;
}

export interface BriefSection {
  id: string;
  label: string;
  value: string;
  resolved: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  unresolved: boolean;
}

export type ImpactTier = 'high' | 'medium' | 'standard';
export type ImpactArea = 'scope' | 'deadline' | 'cost';

export interface Question {
  id: string;
  slot: FindingSlot;
  text: string;
  /** Why this is being asked; always an Unclear or Missing finding. */
  reason: 'unclear' | 'missing';
  findingIds: string[];
  /** Position in the list, from 1. The first question matters most. */
  rank: number;
  impactTier: ImpactTier;
  impactAreas: ImpactArea[];
  impactReason: string;
}

/**
 * How the questions account for every Unclear and Missing finding:
 * gaps = unclear + missing = questions + merged + superseded.
 */
export interface QuestionCoverage {
  unclear: number;
  missing: number;
  gaps: number;
  questions: number;
  /** Findings that share a question with an earlier finding. */
  merged: number;
  /** Findings that need no question, because a stated date replaces them. */
  superseded: number;
}

export interface AnalysisResult {
  text: string;
  findings: Finding[];
  slots: SlotSummary[];
  brief: BriefSection[];
  checklist: ChecklistItem[];
  questions: Question[];
  coverage: QuestionCoverage;
}
