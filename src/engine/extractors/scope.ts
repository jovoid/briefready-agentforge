import { ACTION_VERBS, DELIVERABLES, FEATURES, PAGE_NAMES, PLATFORMS, PROMOTABLE_FEATURES, type TermDefinition } from '../../data/dictionaries';
import { clauseAt, hasCue, hitsIn, makeCandidate, read, unionSpan, withLeadIn, type Context } from '../classify';
import { looseSpaces, type Sentence } from '../segment';
import type { Candidate, FindingSlot } from '../types';

const compile = (terms: TermDefinition[], flags = 'gi') => terms.map((t) => ({ ...t, regex: new RegExp(`(?<![\\w-])(?:${looseSpaces(t.pattern)})(?![\\w-])(?!\\.[a-z]{2,}|'s\\b)`, flags) }));
const DELIVERABLE_TERMS = compile(DELIVERABLES);
const FEATURE_TERMS = compile(FEATURES);
const PLATFORM_TERMS = [...compile(PLATFORMS), { name: 'React', pattern: 'React', regex: /\bReact(?:\.?js)?\b(?! Native)/g }];

interface Match { term: TermDefinition; start: number; end: number }

function matchTerms(sentence: Sentence, terms: Array<TermDefinition & { regex: RegExp }>): Match[] {
  const all: Match[] = [];
  for (const term of terms) {
    for (const m of sentence.text.matchAll(term.regex)) all.push({ term, start: sentence.start + m.index, end: sentence.start + m.index + m[0].length });
  }
  // The longest phrase wins: "newsletter sign-up" is not a user sign-up.
  all.sort((a, b) => b.end - b.start - (a.end - a.start));
  const found: Match[] = [];
  for (const m of all) if (!found.some((f) => m.start < f.end && f.start < m.end)) found.push(m);
  return found.sort((a, b) => a.start - b.start);
}

/** "website or app": either could be meant, so neither is settled. */
function isAlternative(ctx: Context, a: Match | undefined, b: Match | undefined): boolean {
  if (!a || !b || a.term.name === b.term.name) return false;
  return /^\s*(?:,\s*)?or\s+(?:a |an |the |maybe |even )*$/i.test(ctx.norm.slice(a.end, b.start));
}

function classifyMatches(ctx: Context, sentence: Sentence, matches: Match[], slot: FindingSlot, kind: string): Candidate[] {
  const out: Candidate[] = [];
  matches.forEach((match, i) => {
    const { term, start, end } = match;
    const base = { slot, kind, name: term.name, value: term.name };
    const reading = read(ctx, sentence, start, end);
    if (reading.kind === 'background') return;
    if (reading.kind === 'excluded') {
      if (/have/i.test(ctx.norm.slice(reading.start, start))) {
        // "We don't have a website" is background, unless "... and need one" follows.
        const one = /\b(?:need|want|would like|looking for) (?:one|it)\b/i.exec(ctx.norm.slice(end, sentence.end));
        if (one) out.push(makeCandidate(ctx, { ...base, status: 'confirmed', start, end: end + one.index + one[0].length }));
        return;
      }
      out.push(makeCandidate(ctx, { slot: 'context', kind: 'exclusion', status: 'confirmed', name: `Not wanted: ${term.name}`, value: term.name, start: reading.start, end: Math.max(end, reading.end ?? 0), explanation: 'The client rules this out.' }));
      return;
    }
    if (reading.kind === 'unclear') {
      const [a, b] = unionSpan(withLeadIn(sentence, start), end, reading.hits, sentence);
      out.push(makeCandidate(ctx, { ...base, status: 'unclear', start: a, end: b, explanation: reading.why, hits: reading.hits }));
      return;
    }
    if (reading.kind === 'mention') {
      out.push(makeCandidate(ctx, { ...base, kind: 'mention', status: 'unclear', start, end, explanation: 'This is mentioned, but not stated as a requirement.' }));
      return;
    }
    const previous = matches[i - 1];
    const next = matches[i + 1];
    if (isAlternative(ctx, previous, match) || isAlternative(ctx, match, next)) {
      const pair = isAlternative(ctx, match, next) ? [start, next!.end] : [previous!.start, end];
      out.push(makeCandidate(ctx, { ...base, status: 'unclear', start: pair[0]!, end: pair[1]!, explanation: 'Alternatives are given, and the choice is not made.' }));
      return;
    }
    const quantity = hitsIn(ctx, clauseAt(sentence, start).start, start, ['quantity']).find((h) => start - h.end <= 12);
    if (quantity) {
      out.push(makeCandidate(ctx, { ...base, status: 'unclear', start: quantity.start, end, explanation: `“${quantity.quote}” gives no exact number.`, hits: [quantity] }));
      return;
    }
    out.push(makeCandidate(ctx, { ...base, status: 'confirmed', start: withLeadIn(sentence, start), end }));
  });
  return out;
}

/** "Our team will supply the Figma designs": theirs to give, not ours to make. */
const SUPPLIES = /\b(?:we|i|my \w+|our (?:[\w-]+ ){0,2}[\w-]+)(?:'ll| will| can)\s+(?:also\s+)?(?:send|share|provide|supply|give|upload|email)\b[^.;]*$/i;

function isSupplied(ctx: Context, s: Sentence, start: number): boolean {
  const m = SUPPLIES.exec(ctx.norm.slice(s.start, start));
  const clause = clauseAt(s, start);
  return m !== null && (clause.start <= s.start + m.index || !hasCue(clause.text));
}

const OWNED = /\b(?:our|my|the|existing|current)\s+(?:\w+\s+)?$/i;
const SENDING = /\b(?:we|i)(?:'ll| will| can|'ve| have)\b[^.;]*$/i;

export function extractDeliverables(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    const matches = matchTerms(s, DELIVERABLE_TERMS).filter((m) => {
      const before = ctx.norm.slice(s.start, m.start);
      if (m.term.skipIfOwned && (OWNED.test(before) || SENDING.test(clauseAt(s, m.start).text.slice(0, m.start - clauseAt(s, m.start).start)))) return false;
      if (isSupplied(ctx, s, m.start)) return false;
      // "our website is slow" describes a site that exists.
      if (/\b(?:our|my|the) (?:current |existing |old |present )?$/i.test(before) && /^\s+(?:is|isn't|looks|was|has|keeps|gets|feels|crashes|doesn't)\b/i.test(ctx.norm.slice(m.end, s.end)) && !hasCue(s.text)) return false;
      // Reference sites and apps are examples, not deliverables.
      return !/(?<!would )(?<!'d )\b(?:like (?:the )?|similar to (?:the )?|competitor'?s? |inspired by (?:the )?)(?:\w+ )?$/i.test(before);
    });
    // "a page added to our existing site": the site is there, the change is not.
    const kept = matches.filter((m) => {
      const change = m.term.paged && /\b(?:add(?:ed|ing)?|integrat(?:e|ed|ing)|connect(?:ed|ing)?|embed(?:ded|ding)?|needs?|wants?|put)\b[^.;!?]*\b(?:to|on|in|into|with|for) (?:our|my|the) (?:existing|current|present) (?:\w+ )?$/i.exec(ctx.norm.slice(s.start, m.start));
      if (!change) return true;
      if (read(ctx, s, m.start).kind === 'confirmed') out.push(makeCandidate(ctx, { slot: 'deliverables', kind: 'deliverable', status: 'confirmed', name: 'Change to the existing website', start: s.start + change.index, end: m.end }));
      return false;
    });
    out.push(...classifyMatches(ctx, s, kept, 'deliverables', 'deliverable'));
  }
  // "an online store ... the website": one deliverable, not two.
  const names = new Set(out.filter((c) => c.kind === 'deliverable').map((c) => c.name));
  const specific = ['E-commerce website', 'Portfolio website', 'Landing page', 'Web app'].some((n) => names.has(n));
  return out.filter((c) => {
    const the = /\b(?:the|this|our|my)\s+$/i.test(ctx.norm.slice(0, c.start)) || /^(?:the|this)\b/i.test(c.quote);
    if (c.name === 'Website' && specific) return !(names.has('E-commerce website') || names.has('Portfolio website') || the);
    if (c.name === 'App') return !names.has('Mobile app') && !names.has('Web app');
    return true;
  });
}

const NUMBER = '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty)';
const PAGE_COUNT = new RegExp(`(?<![\\w.])(?:(${NUMBER})\\s?(?:-|–|to|or)\\s?)?(${NUMBER})[\\s-]*(?:(?!per )\\w+ )?(pages?|screens?)\\b`, 'gi');
const VAGUE_PAGES = /\b(?:a few|some|several|lots of|a lot of|many|a couple of|multiple)\s+(?:\w+\s+)?(?:pages|screens)\b/gi;
const PAGE = `(?:${PAGE_NAMES.join('|')})`;
/** "Pages: Home, Case Studies, Contact": capitals mark names no word list has. */
const TITLED = "[A-Z][\\w'-]*(?:\\s+[A-Z][\\w'-]*){0,2}";
const PAGE_TITLES = new RegExp(`\\b[Pp]ages?\\s*[:(]\\s*(${TITLED}(?:\\s*(?:,|&|/|\\band\\b)\\s*(?:and\\s+)?${TITLED})+)()`, 'g');
const PAGE_LIST = new RegExp(`(?<![\\w-])${PAGE}(?:(?:\\s+pages?)?(?:\\s*(?:,|&|/|\\band\\b)\\s*(?:and\\s+)?|\\s+)(?:an? |the |our )?${PAGE})*\\s+(?:pages?|screens?)\\b`, 'gi');
const PAGE_LIST_AFTER = new RegExp(`\\b(?:pages?|screens?)\\b(?:\\s+(?:like|such as|for|are|will be|should be|needed|required|include|including))*\\s*[:(\\-–]?\\s*((?:an? |the |our )?${PAGE}(?:\\s*(?:,|&|/|\\band\\b)\\s*(?:and\\s+)?(?:an? |the |our )?${PAGE})+)(\\s*,?\\s*(?:etc|and so on|and more|\\.\\.\\.))?`, 'gi');

export function extractPages(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  const taken: Array<[number, number, boolean]> = [];
  const free = (a: number, b: number, named: boolean) => !taken.some(([x, y, n]) => n === named && a < y && x < b);
  const add = (s: Sentence, start: number, end: number, name: string, value: string, doubt: string) => {
    const named = name === 'Named pages';
    if (!free(start, end, named)) return;
    if (named && out.some((c) => c.name === name)) name = `Named pages: ${ctx.text.slice(start, end)}`;
    const reading = read(ctx, s, start);
    if (reading.kind === 'background' || reading.kind === 'excluded') return;
    if (reading.kind === 'mention' && out.some((c) => c.name === name)) return;
    taken.push([start, end, named]);
    if (reading.kind === 'unclear') {
      const [a, b] = unionSpan(start, end, reading.hits, s);
      out.push(makeCandidate(ctx, { slot: 'deliverables', kind: 'pages', name, status: 'unclear', start: a, end: b, explanation: reading.why, hits: reading.hits }));
      return;
    }
    const near = hitsIn(ctx, Math.max(s.start, start - 12), Math.min(s.end, end + 7), ['quantity']);
    if (near.length || doubt || reading.kind === 'mention') {
      const [a, b] = unionSpan(start, end, near, s);
      const why = doubt || (near.length ? `“${near[0]!.quote}” gives no exact number.` : 'This is mentioned, but not stated as a requirement.');
      out.push(makeCandidate(ctx, { slot: 'deliverables', kind: 'pages', name, status: 'unclear', start: a, end: b, explanation: why, hits: near }));
    } else out.push(makeCandidate(ctx, { slot: 'deliverables', kind: 'pages', name, status: 'confirmed', start, end, value }));
  };
  for (const s of ctx.sentences) {
    for (const m of [...s.text.matchAll(PAGE_TITLES), ...s.text.matchAll(PAGE_LIST_AFTER)]) {
      const start = s.start + m.index;
      const list = m[1]!;
      add(s, start, start + m[0].length, 'Named pages', ctx.text.slice(start + m[0].indexOf(list), start + m[0].indexOf(list) + list.length), m[2] ? 'The list is left open, so the full set of pages is not known.' : '');
    }
    for (const m of s.text.matchAll(PAGE_LIST)) {
      const start = s.start + m.index;
      add(s, start, start + m[0].length, 'Named pages', ctx.text.slice(start, start + m[0].length), '');
    }
    for (const m of s.text.matchAll(PAGE_COUNT)) {
      const before = s.text.slice(0, m.index);
      if (/\b(?:saw|document|pdf|book|facebook|instagram|page)\W*(?:\w+\W+)?$/i.test(before)) continue;
      const start = s.start + m.index;
      const unit = /^s/i.test(m[3]!) ? 'screens' : 'pages';
      if (/^(?:1|one)$/i.test(m[2]!) && !m[1] && unit === 'pages') continue; // Covered by "Landing page".
      add(s, start, start + m[0].length, `Number of ${unit}`, `${ctx.text.slice(start, start + m[0].length)}`, m[1] ? 'A range is given, not a final number.' : '');
    }
    for (const m of s.text.matchAll(VAGUE_PAGES)) add(s, s.start + m.index, s.start + m.index + m[0].length, 'Number of pages', '', 'No exact number is given.');
  }
  return out;
}

const ACTOR = "(?:users?|customers?|clients?|visitors?|people|students?|teachers?|admins?|members?|staff|patients?|doctors?|guests?|employees?|managers?|parents?|buyers?|sellers?|drivers?|tenants?|volunteers?|donors?|it|app|(?:web)?site|system|they|everyone|anyone)";
const VERB = `(?:${ACTION_VERBS.join('|')})`;
const CAPABILITY = new RegExp(`(?:\\b${ACTOR}\\s+(?:should|must|can|could|will|needs? to|has to|have to)\\s+(?:also\\s+)?(?:be able to\\s+)?|\\b(?:able to\\s+|(?:lets?|allows?|enables?|helps?)\\s+(?:\\w+\\s+){1,2}?(?:to\\s+)?)|\\b(?:a way|something|software|an? (?:\\w+ ){0,2}(?:tool|system|app|website|site|dashboard|portal|bot|platform))\\s+(?:to|that|which)\\s+(?:can\\s+)?)(${VERB}s?)\\b`, 'i');
const BARE_VERB = new RegExp(`^(?:also\\s+|then\\s+)?(${VERB})\\b`, 'i');
const LOOSE = /\b(?:stuff|things?|something|everything|anything|etc|better|easily|well|whatever|and so on)\b/i;

/** Paying in person happens outside the product, so it is nothing to build. */
const IN_PERSON = /^pay(?:s|ing)?\b[^.;!?]*\b(?:(?:at|on) (?:the |our )?(?:door|counter|venue|desk|reception|shop|store|clinic|studio|arrival|day|spot|table)|in person|(?:in|by|with) cash|cash)\b/i;

/** Explicit capabilities the feature dictionary has no name for. */
function extractCapabilities(ctx: Context, known: Match[], sentence: Sentence): Candidate[] {
  const out: Candidate[] = [];
  let carrying = false;
  for (const clause of sentence.clauses) {
    const m = CAPABILITY.exec(clause.text);
    const bare: RegExpExecArray | null = carrying && (clause.joiner === 'and' || clause.joiner === 'or' || clause.joiner === 'comma') ? BARE_VERB.exec(clause.text) : null;
    carrying = Boolean(m) || Boolean(bare);
    if (!m && !bare) continue;
    const verbAt = m ? m.index + m[0].length - m[1]!.length : bare![0].length - bare![1]!.length;
    if (known.some((k) => k.end > clause.start + verbAt && k.start < clause.end)) continue;
    const phrase = clause.text.slice(verbAt).replace(/[.!?]+$/, '');
    if (phrase.split(/\s+/).length < 2 || IN_PERSON.test(phrase) && !/\bonline\b/i.test(phrase)) continue;
    const start = clause.start + (m ? m.index : verbAt);
    const end = clause.start + verbAt + phrase.length;
    const name = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    const base = { slot: 'features' as const, kind: 'feature', name: name.length > 70 ? `${name.slice(0, 67).trimEnd()}...` : name, value: name };
    const reading = read(ctx, sentence, clause.start + verbAt);
    if (reading.kind === 'background' || reading.kind === 'excluded') continue;
    const vague = hitsIn(ctx, start, end, ['quantity', 'style', 'time', 'relativeDate']);
    if (reading.kind === 'unclear') {
      const [a, b] = unionSpan(start, end, reading.hits, sentence);
      out.push(makeCandidate(ctx, { ...base, status: 'unclear', start: a, end: b, explanation: reading.why, hits: reading.hits }));
    } else if (LOOSE.test(phrase) || vague.length) {
      out.push(makeCandidate(ctx, { ...base, status: 'unclear', start, end, hits: vague, explanation: `“${vague[0]?.quote ?? LOOSE.exec(phrase)![0]}” leaves the exact behaviour open.` }));
    } else out.push(makeCandidate(ctx, { ...base, status: 'confirmed', start, end }));
  }
  return out;
}

export function extractFeatures(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    // "Pages: Home, Blog, Gallery" names pages, not features.
    const pageLists = [...s.text.matchAll(PAGE_TITLES), ...s.text.matchAll(PAGE_LIST_AFTER), ...s.text.matchAll(PAGE_LIST)].map((m) => [s.start + m.index, s.start + m.index + m[0].length] as const);
    const matches = matchTerms(s, FEATURE_TERMS).filter((m) => {
      const after = ctx.norm.slice(m.end, m.end + 12);
      const before = ctx.norm.slice(Math.max(s.start, m.start - 90), m.start);
      if ((m.term.name !== 'Donations' && /^\s+(?:page|screen)s?\b/i.test(after)) || pageLists.some(([a, b]) => m.start >= a && m.end <= b)) return false;
      if (/\b(?:send|share|provide|email)\b[^,;]*$/i.test(before) && /\b(?:we|i)(?:'ll| will| can)\b/i.test(before)) return false; // Content promises.
      return !(m.term.name === 'Photo gallery' && /\bart $/i.test(before));
    });
    out.push(...classifyMatches(ctx, s, matches, 'features', 'feature'), ...extractCapabilities(ctx, matches, s));
    // "I don't want a blog or a shop": the refusal covers the plain item after "or".
    const items = [...matches, ...matchTerms(s, DELIVERABLE_TERMS)];
    s.clauses.forEach((c, i) => {
      const item = c.joiner === 'or' && i > 0 ? /^(?:an? |any |the )?([a-z][\w-]*(?: [a-z][\w-]*)?)[.!]*$/i.exec(c.text) : null;
      if (!item || items.some((m) => m.start < c.end && c.start < m.end)) return;
      const at = c.start + c.text.indexOf(item[1]!);
      const reading = read(ctx, s, at);
      if (reading.kind !== 'excluded' || !/\b(?:want|need|require|add|include|no|without|avoid|skip)\b/i.test(ctx.norm.slice(reading.start, at))) return;
      const name = item[1]!.charAt(0).toUpperCase() + item[1]!.slice(1);
      out.push(makeCandidate(ctx, { slot: 'context', kind: 'exclusion', status: 'confirmed', name: `Not wanted: ${name}`, value: name, start: reading.start, end: at + item[1]!.length, explanation: 'The client rules this out.' }));
    });
  }
  return out;
}

/** "I need a sales dashboard": with no other deliverable, that is the product. */
export function promoteFeatures(candidates: Candidate[]): void {
  if (candidates.some((c) => c.slot === 'deliverables' && c.kind !== 'pages')) return;
  const first = candidates.find((c) => c.slot === 'features' && c.status === 'confirmed' && PROMOTABLE_FEATURES.includes(c.name) && !/^with\b/i.test(c.quote) && /dashboard|panel|bot|blog|system|management/i.test(c.quote));
  if (!first) return;
  first.slot = 'deliverables';
  first.kind = 'deliverable';
}

export function extractPlatforms(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    const matches = matchTerms(s, PLATFORM_TERMS).filter((m) => !isSupplied(ctx, s, m.start));
    const current = /\b(?:currently|current|existing|already|old|(?:is|was) built (?:on|in|with|using)|runs? on|is on|was made)\b/i;
    for (const m of [...matches]) {
      if (current.test(clauseAt(s, m.start).text) && !hasCue(clauseAt(s, m.start).text)) {
        matches.splice(matches.indexOf(m), 1);
        out.push(makeCandidate(ctx, { slot: 'platform', kind: 'platform', status: 'unclear', name: `Existing platform: ${m.term.name}`, start: clauseAt(s, m.start).start + Math.max(0, clauseAt(s, m.start).text.search(/\b(?:our|my|the) (?:current|existing|old)\b/i)), end: m.end, explanation: 'This describes what exists now. Whether to keep it is not stated.' }));
      }
    }
    const platforms = classifyMatches(ctx, s, matches, 'platform', 'platform');
    const open = /\bopen to (?:suggestions|alternatives|other|ideas|anything)\b/i.exec(s.text);
    for (const p of platforms) if (open && p.status === 'confirmed') Object.assign(p, { status: 'unclear', explanation: `This is a preference only: the client is “${open[0]}”.` });
    out.push(...platforms);
    for (const m of s.text.matchAll(/\b(?:any|whatever|whichever)\s+(?:platform|technology|tech stack|tech|framework|cms)\b[^.,;!?]*|\bno (?:platform |technology |tech )?preference (?:on|for|about) (?:the )?(?:platform|technology|tech(?: stack)?)\b|\byou (?:can )?(?:choose|decide|pick) (?:on )?(?:the |a )?(?:platform|technology|tech(?: stack)?)\b|\b(?:platform|technology|tech(?: stack)?) is up to you\b/gi)) {
      out.push(makeCandidate(ctx, { slot: 'platform', kind: 'platform', status: 'confirmed', name: 'No platform preference', value: 'No preference stated by the client', start: s.start + m.index, end: s.start + m.index + m[0].length }));
    }
    for (const m of s.text.matchAll(/\b(?:platform|tech(?:nology)? stack|technology|framework)\b/gi)) {
      const start = s.start + m.index;
      const reading = read(ctx, s, start);
      if (reading.kind === 'unclear' && !out.some((c) => c.start >= s.start && c.end <= s.end)) {
        const [a, b] = unionSpan(start, start + m[0].length, reading.hits, s);
        out.push(makeCandidate(ctx, { slot: 'platform', kind: 'platform', status: 'unclear', name: 'Platform choice', start: a, end: b, explanation: reading.why, hits: reading.hits }));
      }
    }
  }
  return out;
}
