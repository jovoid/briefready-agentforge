import { clauseAt, makeCandidate, read, type Context } from '../classify';
import type { Candidate, VagueHit } from '../types';

const COLOUR = '(?:(?:dark|light|navy|sky|royal|forest|bright|pastel|deep) )?(?:red|blue|green|yellow|orange|purple|pink|black|white|gr[ae]y|gold|golden|silver|brown|beige|teal|maroon|navy|cream|turquoise|lavender)';
const COLOURS = new RegExp(`(?:#[0-9a-f]{6}\\b|\\b${COLOUR})(?:(?:\\s*,\\s*|\\s*(?:and|&|/|with)\\s*|\\s+n\\s+)(?:#[0-9a-f]{6}|${COLOUR})\\b)*(?:\\s+(?:colou?rs?|theme|palette|scheme|tones?|shades?))?`, 'gi');
/** "Replace the green theme with blue", "from green to blue": the first colour is on its way out. */
const OLD_COLOUR = new RegExp(`\\b(?:(?:replace|swap|change|switch|remove|get rid of)\\s+(?:(?:the|our|this|that|old|current|existing)\\s+)*|from\\s+(?=[^.;!?]{0,40}\\bto\\b))((?:${COLOUR}|#[0-9a-f]{6}|(?:light|dark)(?= (?:theme|mode)))\\b(?:\\s*(?:,|and|&)\\s*${COLOUR}\\b)*)`, 'gi');
const REFERENCE = /\b(?:(?:look(?:s|ing)?|design(?:ed)?|style[d]?|layout|feel|theme)\b[^.;!?]{0,25}?\b(?:like|similar to|inspired by|based on)|(?:inspired by|[Rr]eference(?: site| website)?(?: is)?:?|same (?:style|look|design) as))\s+((?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?|[A-Z][\w&']*(?:\s+[A-Z][\w&']*)*)/g;
const LIKE_NAME = /\b(?:something |just |an? \w+ )?(?:like|similar to)\s+((?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?|[A-Z][\w&]*(?:\s+[A-Z][\w&]*)*)/g;

export function extractDesign(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  let reference = false;
  const covered: Array<[number, number]> = [];
  for (const s of ctx.sentences) {
    const add = (start: number, end: number, kind: string, name: string, unclear = '') => {
      if (covered.some(([a, b]) => start < b && a < end)) return;
      const reading = read(ctx, s, start);
      if (reading.kind === 'background' || reading.kind === 'excluded') return;
      covered.push([start, end]);
      const why = [reading.kind === 'unclear' ? reading.why : '', unclear].filter(Boolean).join(' ');
      if (kind === 'reference' && !why) reference = true;
      out.push(makeCandidate(ctx, { slot: 'design', kind, status: why ? 'unclear' : 'confirmed', name, start, end, explanation: why, hits: reading.kind === 'unclear' ? reading.hits : [] }));
    };
    for (const m of s.text.matchAll(REFERENCE)) add(s.start + m.index, s.start + m.index + m[0].length, 'reference', 'Design reference');
    for (const m of s.text.matchAll(LIKE_NAME)) add(s.start + m.index, s.start + m.index + m[0].length, 'comparison', 'Comparison to another product', 'It is not stated which parts should be similar.');
    for (const m of s.text.matchAll(/\b(?:brand(?:ing)? (?:guidelines?|guide|colou?rs?|book)|style guide|(?:our|the|existing) brand kit)\b/gi)) add(s.start + m.index, s.start + m.index + m[0].length, 'brand', 'Brand guidelines');
    const outgoing = [...s.text.matchAll(OLD_COLOUR)].map((m) => [m.index + m[0].length - m[1]!.length, m.index + m[0].length] as const);
    for (const found of s.text.matchAll(COLOURS)) {
      let m: { 0: string; index: number } = found;
      const old = outgoing.find(([a, b]) => found.index < b && a < found.index + found[0].length);
      if (old) {
        // "green with blue" is read as one group, so keep only what follows the old colour.
        const rest = /^[^#]*?\bwith\s+/i.exec(found[0].slice(old[1] - found.index));
        if (!rest) continue;
        const at = old[1] - found.index + rest[0].length;
        m = { 0: found[0].slice(at), index: found.index + at };
      }
      const clause = clauseAt(s, s.start + m.index);
      const isPair = /^black (?:and|&) white$/i.test(m[0]) && ctx.vague.some((h) => h.group === 'style' && h.start >= s.start && h.end <= s.end) || /\b(?:and|&)\b|,/.test(m[0]) && /\bin\s+$/i.test(s.text.slice(0, m.index));
      const isDesign = isPair || outgoing.length > 0 || /#|colou?r|theme|palette|scheme|tone|shade/i.test(m[0]) || /\b(?:colou?rs?|theme|palette|scheme|background|look|design|logo|style|website|site)\b/i.test(clause.text) && /\b(?:in|use|using|with|colou?rs?|theme|prefer|be|is)\b[^.]*[.!]*$/i.test(clause.text);
      if (isDesign) add(s.start + m.index, s.start + m.index + m[0].length, 'colour', 'Colours');
    }
    for (const m of s.text.matchAll(/\b(?:font|typeface)s?\s*(?::|is|should be|like)?\s*[A-Z][\w]+(?:\s[A-Z]\w+)*/g)) add(s.start + m.index, s.start + m.index + m[0].length, 'font', 'Font');
    for (const m of s.text.matchAll(/\b(?:design|style|look|colou?rs?)\b[^.,;!?]{0,20}\bup to you\b/gi)) add(s.start + m.index, s.start + m.index + m[0].length, 'delegated', 'Design left to the project team');
    for (const m of s.text.matchAll(/\b(?:keep|use|reuse|retain) (?:the |our )?(?:same|current|existing) (?:logo|colou?rs?|design|branding|style|look)(?:(?:,| and| &)+ (?:logo|colou?rs?|design|branding|style|look))*\b/gi)) add(s.start + m.index, s.start + m.index + m[0].length, 'existing', 'Existing look kept');
    for (const m of s.text.matchAll(/\b(?:light|dark) (?:theme|mode)\b/gi)) {
      if (outgoing.some(([a, b]) => m.index < b && a < m.index + m[0].length)) continue;
      add(s.start + m.index, s.start + m.index + m[0].length, 'theme', 'Theme');
    }
    if (/\b(?:design|theme|style|look)\b/i.test(s.text)) {
      const m = /\b(?:design|theme|style|look)\b(?: (?:direction|preferences?))?/i.exec(s.text)!;
      const reading = read(ctx, s, s.start + m.index);
      if (reading.kind === 'unclear' && reading.hits.some((h) => h.group === 'deferred') && !covered.some(([a]) => a >= s.start && a < s.end)) add(s.start, s.end, 'open', 'Design direction');
    }
  }
  // Style words are judged last: a named reference gives them a meaning.
  const groups: VagueHit[][] = [];
  for (const h of ctx.vague.filter((v) => v.group === 'style')) {
    const last = groups.at(-1);
    if (last && /^[\s,]*(?:and|but|&|yet)?\s*$/i.test(ctx.norm.slice(last.at(-1)!.end, h.start))) last.push(h);
    else groups.push([h]);
  }
  for (const hits of groups) {
    const start = hits[0]!.start;
    const end = hits.at(-1)!.end;
    const s = ctx.sentences.find((x) => start >= x.start && start < x.end)!;
    const reading = read(ctx, s, start);
    if (reading.kind === 'background' || covered.some(([a, b]) => start < b && a < end)) continue;
    const quote = ctx.text.slice(start, end);
    if (reading.kind === 'excluded') continue;
    const tentative = reading.kind === 'unclear';
    out.push(makeCandidate(ctx, {
      slot: 'design',
      kind: 'style',
      name: `Style: ${quote.toLowerCase()}`,
      status: reference && !tentative ? 'confirmed' : 'unclear',
      start,
      end,
      hits,
      explanation: reference && !tentative ? 'Read together with the design reference the client named.' : `${hits.length > 1 ? 'These words have' : 'This word has'} no measurable meaning without a reference.`,
    }));
  }
  return out;
}
