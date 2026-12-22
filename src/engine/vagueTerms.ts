import { VAGUE_REASONS, VAGUE_TERMS } from '../data/dictionaries';
import { looseSpaces, matchable } from './segment';
import type { VagueGroupId, VagueHit } from './types';

const PATTERNS = (Object.keys(VAGUE_TERMS) as Array<keyof typeof VAGUE_TERMS>).map((group) => ({
  group,
  regex: new RegExp(`(?<![\\w-])(?:${[...VAGUE_TERMS[group]].sort((a, b) => b.length - a.length).map(looseSpaces).join('|')})(?![\\w-])`, 'gi'),
}));

/** Uses of a listed word that are not vague. Judged on the surrounding text. */
function isFalsePositive(group: VagueGroupId, term: string, before: string, after: string): boolean {
  const t = term.toLowerCase();
  if (group === 'quantity') {
    // "about us", "around the world": only a number makes these approximate.
    if (t === 'around' || t === 'about' || t === '~') return !/^\s*(?:₹|rs\.?|inr|\$|€|£|usd)?\s*(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|a dozen)/i.test(after);
    if (t === 'or so') return !/\d\s*\w*\s*$/.test(before);
    if (t === 'many') return /\b(?:how|so|too)\s*$/i.test(before);
    if (t === 'some') return /^(?:one|thing|time)\b/i.test(after);
  }
  if (group === 'time') {
    // Speed of the product, not of the project.
    if (/\b(?:load(?:s|ing)?|runs?|open(?:s|ing)?|find|book|order|check ?out|respond(?:s)?|search|reply|very|super|be)\s+(?:\w+\s+){0,2}$/i.test(before) && /^(?:quick(?:ly)?|fast|immediately)$/.test(t)) return true;
    if (t === 'quickly' && /^\s*(?:find|book|order|see|search|browse|check|pay|load|get|access)\b/i.test(after)) return true;
    if (/^(?:quick|fast)$/.test(t)) return !/^\s*(?:turnaround|delivery|job|project)/i.test(after) && !/\b(?:need (?:it|this)|done|delivered|finished|ready|as)\s+(?:\w+\s+)?$/i.test(before);
    if (t === 'immediately') return /\b(?:notif\w+|alert\w*|users?|customers?)\b[^.]*$/i.test(before);
    if (t === 'soon') return /\bcoming\s*$/i.test(before);
    if (/^urgent/.test(t)) return /^\s*care\b/i.test(after);
    if (t === 'flexible') return !/\b(?:date|deadline|time|timing|timeline|schedule|delivery)\b/i.test(before + after);
  }
  if (group === 'style') {
    if (t === 'nice') return /^\s*(?:to|day|weekend|one|evening)\b/i.test(after) || /\b(?:be|have a)\s*$/i.test(before);
    if (t === 'cool' || t === 'fresh') return !/^\s*(?:design|look|style|website|site|feel|logo)/i.test(after);
    if (t === 'professional') return /^\s*(?:photograph|service|team|clean|cook|compan|train|account|network|develop|experience|qualif|bod)/i.test(after) || /\ba\s*$/i.test(before) && /^\s*$/.test(after);
    if (t === 'modern') return /^\s*(?:art\b|dance|history|medicine|slavery)/i.test(after);
    if (t === 'attractive') return /^\s*(?:offer|price|discount|deal|package)/i.test(after);
    if (t === 'simple') return /^\s*(?:for|to|as|enough)\b/i.test(after);
    if (t === 'clean') return /^\s*(?:energy|water|room|house|home|car|air|the|up|our|code)\b/i.test(after) || /\b(?:to|we)\s*$/i.test(before);
    if (t === 'premium') return /^\s*(?:member|plan|account|user|subscri|version|product|tea|coffee)/i.test(after);
    if (t === 'fancy') return /\b(?:nothing|not|too)\s*$/i.test(before);
  }
  if (group === 'hedge') {
    if (t.startsWith('open to')) return /\b(?:is|are|be)\s*$/i.test(before) && /^\s*(?:the|all|every)/i.test(after);
    if (t === 'optional') return /^\s*(?:field|input)/i.test(after);
    if (t === 'may be') return !/^\s*(?:a|an|the|we|some|\d)\b/i.test(after);
  }
  return false;
}

/** Every vague expression in the text, longest match first, without overlaps. */
export function detectVagueTerms(text: string): VagueHit[] {
  const norm = matchable(text);
  const hits: VagueHit[] = [];
  for (const { group, regex } of PATTERNS) {
    for (const m of norm.matchAll(regex)) {
      const start = m.index;
      const end = start + m[0].length;
      const lineStart = Math.max(norm.lastIndexOf('\n', start - 1), norm.lastIndexOf('. ', start - 1)) + 1;
      const stop = norm.slice(end).search(/[.;!?\n]/);
      const after = stop < 0 ? norm.slice(end) : norm.slice(end, end + stop);
      if (!isFalsePositive(group, m[0], norm.slice(lineStart, start), after)) hits.push({ group, start, end, quote: text.slice(start, end) });
    }
  }
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: VagueHit[] = [];
  for (const hit of hits) if (!kept.some((k) => hit.start < k.end && k.start < hit.end)) kept.push(hit);
  return kept.sort((a, b) => a.start - b.start);
}

/** "“if possible” makes this tentative, not a firm requirement." */
export function explainHits(hits: VagueHit[]): string {
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const h of hits) {
    const text = h.group === 'question' ? `This ${VAGUE_REASONS.question}` : `“${h.quote}” ${VAGUE_REASONS[h.group]}`;
    if (!seen.has(text.toLowerCase())) parts.push(text);
    seen.add(text.toLowerCase());
  }
  return parts.length ? `${parts.join('. ')}.` : '';
}
