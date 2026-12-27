import { clauseAt, hasCue, hitsIn, makeCandidate, mergeRepeats, read, type Context } from './classify';
import { extractBudget } from './extractors/budget';
import { extractDesign } from './extractors/design';
import { extractAcceptance, extractBusiness, extractContent, extractHosting, extractMaintenance, extractResponsibilities, extractRevisions, type Gap } from './extractors/people';
import { extractDeadlines } from './extractors/schedule';
import { extractDeliverables, extractFeatures, extractPages, extractPlatforms, promoteFeatures } from './extractors/scope';
import type { Candidate } from './types';

export interface Extraction { candidates: Candidate[]; gaps: Gap[] }

const SMALL_TALK = /\b(?:let (?:me|us) know|talk|call|meet|discuss|help(?! (?:page|section))|thank|get back|reply|contact me|message me|question|reach out)\b/i;

/** "Just fix the mobile layout": an order to change something. */
const CHANGE = /^\W*(?:(?:just|please|also|then|only)\s+)*(?:fix|update|improve|repair|replace|change|speed|migrate)\s+\w/i;
/** "a click-to-call button", "progress charts": a part of a product, in few words. */
const PART = /^\W*(?:[\w'-]+\s+){1,5}(?:buttons?|forms?|widgets?|charts?|graphs?|logs?|trackers?|calculators?|pop-?ups?|sliders?|carousels?|embeds?|integrations?)\W*$/i;

/**
 * Requests the rules cannot place. They are shown as Unclear so nothing the
 * client asked for disappears, and they never become Confirmed.
 */
function extractUnrecognised(ctx: Context, found: Candidate[]): Candidate[] {
  const out: Candidate[] = [];
  const isFree = (a: number, b: number) => ![...found, ...out].some((c) => c.start < b && a < c.end);
  for (const s of ctx.sentences) {
    for (const c of s.clauses) {
      const strong = /\b(?:needs?|wants?|must|should|requires?|include|add|would like|'d like|please|has to|have to)\b/i.test(c.text) && hasCue(c.text) || CHANGE.test(c.text);
      const part = !strong && PART.test(c.text) && ['confirmed', 'unclear'].includes(read(ctx, s, c.start).kind);
      const words = c.text.replace(/[^\w\s]/g, '').trim().split(/\s+/).length;
      if (!(strong || part) || words < (part ? 2 : 3) || words > 40 || SMALL_TALK.test(c.text) || !isFree(c.start, c.end) || /^\W*(?:we|i)?\s*(?:need|want) (?:it|this|that|one)\W*$/i.test(c.text)) continue;
      const end = c.end - (/[.!?]+$/.exec(c.text)?.[0].length ?? 0);
      out.push(makeCandidate(ctx, { slot: 'context', kind: 'unrecognised', status: 'unclear', name: 'Other request', start: c.start, end, explanation: 'This looks like a request, but it does not match a known requirement. Please read it yourself.' }));
    }
    for (const h of hitsIn(ctx, s.start, s.end, ['deferred'])) {
      if (!isFree(h.start, h.end)) continue;
      const c = clauseAt(s, h.start);
      // A lone "later" belongs to the item before it, which is already listed.
      if (c.text.replace(/\W+$/, '').length <= h.end - h.start && found.some((f) => f.start >= s.start && f.end <= s.end)) continue;
      out.push(makeCandidate(ctx, { slot: 'context', kind: 'deferred', status: 'unclear', name: 'Information promised later', start: Math.min(c.start, h.start), end: Math.max(h.end, c.end), explanation: `“${h.quote}” postpones the detail, with no date given.`, hits: [h] }));
    }
  }
  return out;
}

export function extract(ctx: Context): Extraction {
  const gaps: Gap[] = [];
  const all = [
    ...extractBusiness(ctx),
    ...extractDeadlines(ctx),
    ...extractDeliverables(ctx),
    ...extractPages(ctx),
    ...extractFeatures(ctx),
    ...extractAcceptance(ctx, gaps),
    ...extractDesign(ctx),
    ...extractContent(ctx, gaps),
    ...extractBudget(ctx),
    ...extractPlatforms(ctx),
    ...extractHosting(ctx, gaps),
    ...extractRevisions(ctx),
    ...extractResponsibilities(ctx),
    ...extractMaintenance(ctx),
  ];
  const candidates = mergeRepeats(all);
  promoteFeatures(candidates);
  const other = extractUnrecognised(ctx, all);
  other.forEach((c, i) => { if (i) c.name = `${c.name} ${i + 1}`; });
  return { candidates: [...candidates, ...other], gaps };
}
