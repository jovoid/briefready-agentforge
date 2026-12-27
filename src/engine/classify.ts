import { matchable, segmentText, type Clause, type Sentence } from './segment';
import type { Candidate, FindingSlot, VagueHit } from './types';
import { detectVagueTerms, explainHits } from './vagueTerms';

export interface Context {
  text: string;
  norm: string;
  sentences: Sentence[];
  vague: VagueHit[];
}

export function createContext(text: string): Context {
  const norm = matchable(text);
  const skipped = mailFurniture(norm);
  const all = segmentText(text);
  const kept = all.filter((s) => !skipped.some(([a, b]) => s.start >= a && s.start < b));
  if (!kept.length) return { text, norm, sentences: all, vague: detectVagueTerms(text) };
  const vague = detectVagueTerms(text).filter((h) => !skipped.some(([a, b]) => h.start >= a && h.start < b));
  return { text, norm, sentences: kept, vague };
}

/**
 * Address lines above an email and the line a phone adds below it. They are not
 * part of the request. The subject is kept, because it can name the project.
 */
function mailFurniture(norm: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const block = /^(?:[ >]*(?:from|to|cc|bcc|sent|date|subject|reply-to):[^\n]*(?:\n|$)){2,}/gim;
  for (const m of norm.matchAll(block)) {
    if (!/^[ >]*(?:from|subject):/im.test(m[0])) continue;
    for (const line of m[0].matchAll(/^[ >]*(?:from|to|cc|bcc|sent|date|reply-to):[^\n]*/gim)) out.push([m.index + line.index, m.index + line.index + line[0].length]);
  }
  for (const m of norm.matchAll(/^[ >]*(?:sent from my|sent via|sent from (?:outlook|mail|yahoo|gmail)|get outlook for)\b[^\n]*/gim)) out.push([m.index, m.index + m[0].length]);
  return out;
}

/** The client asks for something. */
const CUE = /\b(?:needs?|needed|want(?:s|ed)?|requires?|required|must|should|would like|'d like|'d love|would love|looking (?:for|to)|look for|please|add(?:ing)?|includ(?:e|es|ing)|integrate|redesign|re-?build|revamp|re-?do|set ?up|allow|let|enable|able to|has to|have to|planning (?:to|for)|interested in|hire|help (?:me|us)|will (?:need|have|include|show)|can (?:users?|customers?|you|we)|(?:users?|customers?|clients?|people|visitors?|students?|admins?|they|members?) can|(?:don't|do not|never) (?:forget|skip|leave out)|keep it|(?:it|this|project)(?:'s| is| will be) (?:for )?an?|(?:'re|'m|are|am) (?:now )?(?:launching|building|creating|developing|making|planning)|prefer|expecting|features?:|deliverables?:|pages?:|scope:|requirements?:)/i;
/** Building verbs are requests, unless the client describes their own trade. */
const BUILD = /\b(?:build|create|design|develop|make|show|display|provide|deliver|update|improve|fix|launch(?! date)|change|replace|remove)\b/i;
const OWN_TRADE = /\b(?:we|i|they|who|that|he|she|company|team|agency)\s+(?:also\s+|mainly\s+|usually\s+)?(?:build|create|design|develop|make|sell|offer|provide|deliver|show|display)\b/i;
/** Background facts: what exists, what they do, what others have. */
const BACKGROUND = /\b(?:(?:we|i)(?:'ve| have| already| currently| had| run| own| manage| operate| sell| offer| are|'re| am|'m| started| use| make| built)|i'm|already (?:have|has|got)|currently|(?:our|my|the) (?:current|existing|old|previous) |competitors?|used to|last (?:year|month|time)|previous(?:ly)?|(?:built|made)(?! (?:on|in|with|using|for|by)\b) |(?:hired|had) )/i;
const REWORK = /\b(?:redesign|re-?build|revamp|refresh|update|improve|fix|migrate|redo)\b/i;
const NEGATION = /\b(?:no need (?:for|of)|don't (?:need|want|require|add|include|have|use)|do not (?:need|want|require|add|include)|doesn't (?:need|have to)|does not need|not (?:need(?:ed)?|required|want|looking for|a|an|interested in)|without|avoid|exclud(?:e|ing)|instead of|rather than|(?<!n't |not |never )(?:skip(?: the)?|forget(?: about)?(?! (?:your )?password)|scrap|leave out|remov(?:e|ing)|get rid of)|no)\b(?! (?:later|more|less|longer|rush|hurry|idea|problem|issue))/gi;
const POLITE_REQUEST = /^\W*(?:(?:hi|hello|hey|dear)\b[^,.!]{0,25}[,.!]?\s*)?(?:so |and |also )?(?:can|could|would|will) (?:you|u|someone|anyone)\b/i;

/** "Need a site, maybe 5 pages?" asks about the pages, not about the site. */
const INTERROGATIVE = /^\W*(?:(?:and|so|also|but)\s+)?(?:do|does|did|should|shall|is|are|can|could|would|will|what|how|which|where|when|who|why|any|maybe|perhaps|is it)\b/i;

export type Reading =
  | { kind: 'confirmed' }
  | { kind: 'unclear'; hits: VagueHit[]; why: string }
  | { kind: 'excluded'; start: number; end?: number }
  | { kind: 'mention' }
  | { kind: 'background' };

export function sentenceAt(ctx: Context, position: number): Sentence {
  return ctx.sentences.find((s) => position >= s.start && position < s.end) ?? ctx.sentences[0]!;
}

function clauseIndexAt(sentence: Sentence, position: number): number {
  const index = sentence.clauses.findIndex((c) => position < c.end);
  return index < 0 ? sentence.clauses.length - 1 : index;
}

export function clauseAt(sentence: Sentence, position: number): Clause {
  return sentence.clauses[clauseIndexAt(sentence, position)]!;
}

export function hasCue(text: string): boolean {
  return CUE.test(text) || (BUILD.test(text) && !OWN_TRADE.test(text));
}

const isBackground = (text: string) => BACKGROUND.test(text) || OWN_TRADE.test(text);

export function hitsIn(ctx: Context, start: number, end: number, groups?: VagueHit['group'][]): VagueHit[] {
  return ctx.vague.filter((h) => h.start < end && start < h.end && (!groups || groups.includes(h.group)));
}

const softHits = (ctx: Context, start: number, end: number) => hitsIn(ctx, start, end, ['hedge', 'deferred']);

/** The clause holds a hedge and nothing else, e.g. ", if possible,". */
function isHedgeOnly(ctx: Context, clause: Clause): boolean {
  const hits = softHits(ctx, clause.start, clause.end);
  if (!hits.length) return false;
  let rest = clause.text;
  for (const h of hits) rest = rest.replace(ctx.norm.slice(h.start, h.end), '');
  return rest.replace(/\b(?:only|then|also|so|that|is|it|this)\b|[^a-z]/gi, '').length === 0;
}

/**
 * Which hedges govern the phrase at this position. Scope is deliberately local:
 * a hedge reaches its own clause, a neighbour it clearly attaches to, and items
 * joined to it by "and"/"or" that carry no request verb of their own.
 */
export function hedgesFor(ctx: Context, sentence: Sentence, position: number): VagueHit[] {
  const clauses = sentence.clauses;
  const index = clauseIndexAt(sentence, position);
  const clause = clauses[index]!;
  const own = softHits(ctx, clause.start, clause.end);
  if (own.length) return own;

  const previous = clauses[index - 1];
  const next = clauses[index + 1];
  if (previous && isHedgeOnly(ctx, previous) && clause.joiner !== 'but') {
    const leads = index === 1 || previous.joiner !== 'comma' && previous.joiner !== 'break';
    if (leads) return softHits(ctx, previous.start, previous.end);
  }
  if (next && isHedgeOnly(ctx, next) && (next.joiner === 'comma' || next.joiner === 'break')) return softHits(ctx, next.start, next.end);

  // "maybe a blog and a gallery": carried forward until a new request or "but".
  for (let i = index; i > 0; i--) {
    const c = clauses[i]!;
    if (c.joiner === 'but' || c.joiner === 'break' || hasCue(c.text) || isBackground(c.text)) break;
    const before = clauses[i - 1]!;
    if (c.joiner === 'comma' && i - 1 !== 0) {
      const opensList = softHits(ctx, clauses[0]!.start, clauses[0]!.end)[0];
      if (!opensList || opensList.start - clauses[0]!.start > 25) break;
    }
    const lead = softHits(ctx, before.start, before.end).filter((h) => h.start - before.start <= 25 && before.end - h.end > 2);
    if (lead.length) return lead;
  }
  // "ordering and payments if possible": carried back over bare list items.
  if (!hasCue(clause.text) && !/\bwith\b/i.test(clause.text)) {
    for (let i = index + 1; i < clauses.length; i++) {
      const c = clauses[i]!;
      if ((c.joiner !== 'and' && c.joiner !== 'or') || hasCue(c.text)) break;
      const trail = softHits(ctx, c.start, c.end).filter((h) => c.end - h.end <= 2);
      if (trail.length) return trail;
    }
  }
  if (sentence.heading) return softHits(ctx, sentence.heading.start, sentence.heading.end);
  const colon = sentence.text.indexOf(':');
  if (colon > 0 && colon < 40 && position > sentence.start + colon) return softHits(ctx, sentence.start, sentence.start + colon);
  return [];
}

/** "no contact form inside the blog": the blog is a place, not what is refused. */
const PLACE = /\S\s+(?:in|inside|on|within|for|at)\s+(?:(?:the|our|my|a|an|this|that)\s+)?$/i;

function negationBefore(sentence: Sentence, position: number): { start: number; place: boolean } | null {
  const clauses = sentence.clauses;
  let index = clauseIndexAt(sentence, position);
  let limit = position;
  for (;;) {
    const clause = clauses[index]!;
    const before = clause.text.slice(0, Math.max(0, limit - clause.start));
    const found = [...before.matchAll(NEGATION)].filter((m) => !/^\s+(?:only|just|sure)\b/i.test(before.slice(m.index + m[0].length))).at(-1);
    if (found) {
      const between = before.slice(found.index + found[0].length);
      return between.length <= 45 && !CUE.test(between) ? { start: clause.start + found.index, place: PLACE.test(between) } : null;
    }
    if (index === 0 || (clause.joiner !== 'or' && clause.joiner !== 'and') || hasCue(before)) return null;
    index--;
    limit = clauses[index]!.end;
  }
}

/** Is this phrase requested, directly or through an earlier clause? */
function requestState(sentence: Sentence, position: number): 'requested' | 'background' | 'mention' {
  const index = clauseIndexAt(sentence, position);
  for (let i = index; i >= 0; i--) {
    const text = sentence.clauses[i]!.text;
    if (hasCue(text)) return 'requested';
    // "Redesign the home and about page of our current site"
    if (REWORK.test(sentence.text.slice(0, position - sentence.start))) return 'requested';
    if (isBackground(text)) return 'background';
  }
  // A fragment such as "Contact form, gallery" is a plain list of requirements.
  const narrative = /\b(?:we|i|he|she|they|you|is|are|was|were|has|have|had|did|does|saw|got)\b/i.test(sentence.text);
  return narrative ? 'mention' : 'requested';
}

/** "A payment gateway is not needed": the refusal follows the item. */
const NOT_NEEDED = /^[^,;.!?]{0,30}?\b(?:(?:is|are)(?: not|n't)|not|(?:do|does)(?: not|n't) (?:have to|need to) be) (?:really |currently )?(?:needed|required|necessary|wanted|included|a priority)\b/i;

/** "Please confirm hosting" asks about hosting. It does not order it. */
const ASKS_TO_CONFIRM = /^\W*(?:(?:please|pls|kindly|also|can you|could you)\s+)*(confirm|clarify|advise)\b/i;

function askedToConfirm(ctx: Context, sentence: Sentence, position: number): VagueHit | null {
  for (let i = clauseIndexAt(sentence, position); i >= 0; i--) {
    const clause = sentence.clauses[i]!;
    const m = ASKS_TO_CONFIRM.exec(clause.text);
    if (m) {
      const end = clause.start + m[0].length;
      const start = end - m[1]!.length;
      return end <= position ? { group: 'question', start, end, quote: ctx.text.slice(start, end) } : null;
    }
    if (hasCue(clause.text)) return null;
  }
  return null;
}

/** "keep payments out": the refusal goes round the item. */
function keptOut(ctx: Context, start: number, end: number): { start: number; end: number } | null {
  const lead = /\b(?:keep|leave)\s+(?:the\s+)?$/i.exec(ctx.norm.slice(Math.max(0, start - 12), start));
  const out = /^\s+out\b(?!\s+of\b)/i.exec(ctx.norm.slice(end, end + 8));
  return lead && out ? { start: start - lead[0].length, end: end + out[0].length } : null;
}

export function read(ctx: Context, sentence: Sentence, start: number, end = start): Reading {
  const refused = NOT_NEEDED.exec(ctx.norm.slice(end, Math.max(end, clauseAt(sentence, start).end)));
  if (refused) return { kind: 'excluded', start, end: end + refused[0].length };
  const hedges = hedgesFor(ctx, sentence, start);
  const out = keptOut(ctx, start, end);
  if (hedges.length) return { kind: 'unclear', hits: hedges, why: explainHits(hedges) + (out ? ` It may be left out (“${ctx.text.slice(out.start, out.end)}”).` : '') };
  const negated = negationBefore(sentence, start);
  if (negated) return negated.place ? { kind: 'mention' } : { kind: 'excluded', start: negated.start };
  if (out) return { kind: 'excluded', ...out };
  const asked = askedToConfirm(ctx, sentence, start);
  if (asked) return { kind: 'unclear', hits: [asked], why: explainHits([asked]) };
  const state = requestState(sentence, start);
  const asks = INTERROGATIVE.test(sentence.text) || clauseAt(sentence, start) === sentence.clauses.at(-1);
  if (sentence.isQuestion && asks && !POLITE_REQUEST.test(sentence.text) && state !== 'background') {
    const hit: VagueHit = { group: 'question', start: sentence.end - 1, end: sentence.end, quote: ctx.text.slice(sentence.end - 1, sentence.end) };
    return { kind: 'unclear', hits: [hit], why: explainHits([hit]) };
  }
  if (state === 'requested') return { kind: 'confirmed' };
  return { kind: state };
}

const LEAD_IN = /\b(?:need(?:s|ed)?|want(?:s)?|require|add|include|including|have|has|with|show|display|build|create|design|develop|make|integrate|redesign|revamp|set up|looking for)\b(?!.*\b(?:need|want|add|include|including|have|has|with|show|display|build|create|design|develop|make|integrate|redesign|revamp|set up|looking for)\b)/i;

/** Widens a bare match to the request verb before it: "have a contact form". */
export function withLeadIn(sentence: Sentence, start: number): number {
  const clause = clauseAt(sentence, start);
  const before = clause.text.slice(0, Math.max(0, start - clause.start));
  const m = LEAD_IN.exec(before);
  return m && before.length - m.index <= 50 ? clause.start + m.index : start;
}

/** Joins a phrase with the words that make it unclear, when they are close. */
export function unionSpan(start: number, end: number, hits: VagueHit[], sentence: Sentence): [number, number] {
  let a = start;
  let b = end;
  for (const h of hits) {
    if (h.start < sentence.start || h.end > sentence.end) continue;
    const lo = Math.min(a, h.start);
    const hi = Math.max(b, h.end);
    if (hi - lo <= 110) [a, b] = [lo, hi];
  }
  return [a, b];
}

/** The only place evidence is created. The quote is a slice of the original. */
export function makeCandidate(
  ctx: Context,
  fields: { slot: FindingSlot; kind: string; status: 'confirmed' | 'unclear'; name: string; start: number; end: number; explanation?: string; value?: string; hits?: VagueHit[] },
): Candidate {
  let { start, end } = fields;
  while (start < end && /\s/.test(ctx.text[start]!)) start++;
  while (end > start && /\s/.test(ctx.text[end - 1]!)) end--;
  // Never cut a quote just before its closing bracket.
  if (ctx.text[end] === ')' && ctx.text.slice(start, end).lastIndexOf('(') > ctx.text.slice(start, end).lastIndexOf(')')) end++;
  if (start >= end) throw new Error('A finding needs evidence: empty quotation.');
  const quote = ctx.text.slice(start, end);
  return {
    slot: fields.slot,
    kind: fields.kind,
    status: fields.status,
    name: fields.name,
    explanation: fields.explanation ?? '',
    value: fields.value ?? quote,
    vagueTerms: fields.hits ?? [],
    quote,
    start,
    end,
  };
}

/**
 * Folds repeated mentions of one item into one finding. Doubt wins: if any
 * mention is tentative or contradictory, the item is not Confirmed.
 */
export function mergeRepeats(candidates: Candidate[]): Candidate[] {
  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) {
    const key = `${c.slot}|${c.name.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const merged: Candidate[] = [];
  for (const group of groups.values()) {
    const strong = group.filter((c) => c.kind !== 'mention');
    const pool = strong.length ? strong : group;
    const unclear = pool.find((c) => c.status === 'unclear');
    const confirmed = pool.find((c) => c.status === 'confirmed');
    if (unclear && confirmed) merged.push({ ...unclear, explanation: `${unclear.explanation} It is also stated elsewhere, so please check which is right.`.trim() });
    else merged.push((unclear ?? confirmed)!);
  }
  // Wanted in one place, ruled out in another.
  return merged.map((c) => {
    if (c.kind !== 'exclusion') return c;
    const wanted = merged.find((o) => o !== c && o.kind !== 'exclusion' && o.name === c.value);
    if (!wanted) return c;
    wanted.status = 'unclear';
    wanted.explanation = `The request asks for this and also rules it out (“${c.quote}”).`;
    return null;
  }).filter((c): c is Candidate => c !== null);
}
