import { clauseAt, hitsIn, makeCandidate, read, unionSpan, type Context } from '../classify';
import type { Sentence } from '../segment';
import type { Candidate, FindingSlot, VagueHit } from '../types';

const CONTENT = '(?:photo(?:graph)?s?|pictures?|images?|pics|text|texts|copy|content|contents|logos?|videos?|(?:product |menu )?descriptions?|write-?ups?|assets|artwork|clips|footage|recordings|bios?|material|menu(?: items| text)?)';
const LIST = `${CONTENT}\\b(?:(?:\\s*(?:,|&|/|and|or)\\s*(?:and\\s+)?)+(?:all |the |our |some )*${CONTENT}\\b)*`;
const WHEN = '(?:\\s*,?\\s*(?:later(?: on)?|soon|tomorrow|next \\w+|this (?:week|month)|in a (?:few|couple of) \\w+|by [^,.;!?]{3,25}|before [^,.;!?]{3,25}|on (?:the )?\\d[^,.;!?]{2,15}|once [^,.;!?]{3,40}|when [^,.;!?]{3,40}))?';
const CLIENT = "(?:we|i|my \\w+|our \\w+(?: team)?)";
const BUILDER = '(?:you|your team|the (?:developer|designer|freelancer|agency))';
const SENDS = '(?:send|share|provide|give|supply|write|upload|email|prepare|take|arrange|be (?:sending|sharing|providing))';

const CONTENT_RULES: Array<{ regex: RegExp; owner: 'client' | 'builder' | 'unknown' }> = [
  { regex: new RegExp(`\\b${CLIENT}(?:\\s+(?:will|can|shall|would|are going to|am going to|have to)|'ll)\\s+(?:also\\s+)?${SENDS}\\b[^.;!?]{0,40}?\\b${LIST}${WHEN}`, 'gi'), owner: 'client' },
  // "Will share menu pics": the client leaves out "I".
  { regex: new RegExp(`(?<=^\\W*|[,.;!]\\s*)(?:will|can)\\s+(?:also\\s+)?${SENDS}\\b[^.;!?]{0,40}?\\b${LIST}${WHEN}(?!\\?)`, 'gi'), owner: 'client' },
  // "We provide bios and photos by 5 January": a time shows it is a promise, not their trade.
  { regex: new RegExp(`\\b${CLIENT}\\s+(?:send|share|provide|give|supply|upload|email)\\b[^.;!?]{0,40}?\\b${LIST}\\s+(?:by|before|on|next|this|later|tomorrow|once|when)\\b[^,.;!?]{0,30}`, 'gi'), owner: 'client' },
  { regex: new RegExp(`\\b${CLIENT}(?:\\s+(?:already\\s+)?have|'ve(?: got)?)\\s+(?:already\\s+)?(?:all\\s+|the\\s+|our\\s+|some\\s+|good\\s+|professional\\s+|high[- ]quality\\s+)*${LIST}(?:\\s+(?:ready|prepared|available))?`, 'gi'), owner: 'client' },
  { regex: new RegExp(`\\b${LIST}\\s+(?:is|are)\\s+(?:already\\s+|all\\s+)?(?:ready|attached|available|done|prepared)`, 'gi'), owner: 'client' },
  { regex: new RegExp(`^\\W*(?:content|text|copy|photos?|images?|pictures?|material)\\s+ready\\b${WHEN}`, 'gi'), owner: 'client' },
  { regex: new RegExp(`\\b${LIST}\\s+(?:will|to)\\s+be\\s+(?:provided|supplied|sent|shared|given|written|uploaded)(?:\\s+(?:by|from)\\s+(?:us|me|our (?:side|team)|my side))?${WHEN}`, 'gi'), owner: 'unknown' },
  { regex: new RegExp(`\\b${BUILDER}(?:\\s+(?:will|should|must|can|need to|needs to|have to|would))?(?:'ll|'d)?\\s+(?:also\\s+|please\\s+)?(?:have to |need to )?(?:write|create|provide|supply|source|find|arrange|take|handle|prepare)\\b[^.;!?]{0,30}?\\b${LIST}`, 'gi'), owner: 'builder' },
  { regex: new RegExp(`\\b(?:please|need (?:someone|you|help) to|need)\\s+(?:(?:write|source|find|arrange)\\b[^.;!?]{0,25}?\\b${LIST}|copywriting|content writing)`, 'gi'), owner: 'builder' },
  { regex: /\b(?:use|using) (?:free )?stock (?:photos|images|pictures)\b/gi, owner: 'builder' },
];

const covers = (quote: string) => ({
  images: /photo|picture|image|pics|artwork|asset|material|\bcontents?\b/i.test(quote),
  text: /\btexts?\b|\bcopy\b|copywriting|writing|\bcontents?\b|description|write-?up|material|menu text/i.test(quote),
});

const VAGUE_WHEN: VagueHit['group'][] = ['time', 'relativeDate', 'deferred', 'hedge'];

export interface Gap { slot: FindingSlot; kind: string; name: string; explanation: string }

export function extractContent(ctx: Context, gaps: Gap[]): Candidate[] {
  const out: Candidate[] = [];
  const seen: Array<[number, number]> = [];
  for (const s of ctx.sentences) {
    for (const { regex, owner } of CONTENT_RULES) {
      for (const m of s.text.matchAll(regex)) {
        const start = s.start + m.index;
        let end = start + m[0].trimEnd().length;
        const late = ctx.vague.find((h) => ['time', 'relativeDate', 'deferred'].includes(h.group) && h.start >= end && h.start - end <= 18 && h.end <= s.end);
        if (late && !/[,.;]/.test(ctx.norm.slice(end, late.start))) end = late.end;
        if (seen.some(([a, b]) => start < b && a < end)) continue;
        if (/\bhave\b/i.test(m[0]) && /\b(?:don't|do not) have\b/i.test(m[0])) continue;
        seen.push([start, end]);
        const who = owner === 'builder' ? 'you' : owner === 'client' || /\b(?:by|from) (?:us|me|our|my)/i.test(m[0]) ? 'the client' : null;
        const what = [...m[0].matchAll(new RegExp(`\\b${CONTENT}\\b`, 'gi'))].map((x) => x[0].toLowerCase()).filter((x, i, all) => all.indexOf(x) === i);
        const label = what.length ? what.join(', ') : 'content';
        const hits = hitsIn(ctx, start, end, VAGUE_WHEN);
        const reading = read(ctx, s, start);
        const all = [...hits, ...(reading.kind === 'unclear' ? reading.hits.filter((h) => !hits.includes(h)) : [])];
        const why = [
          all.length ? (all[0]!.group === 'hedge' || all[0]!.group === 'question' ? 'This is tentative, not a firm commitment.' : 'It is promised, but no exact date is given.') : '',
          who ? '' : 'It is not stated who provides it.',
        ].filter(Boolean).join(' ');
        const missingParts = covers(m[0]);
        const extra = why && !missingParts.text && missingParts.images ? ' Written text is not mentioned.' : '';
        out.push(makeCandidate(ctx, { slot: 'content', kind: 'provider', status: why ? 'unclear' : 'confirmed', name: `Content: ${label}`, start, end, value: `${label.charAt(0).toUpperCase()}${label.slice(1)}: provided by ${who === 'you' ? 'the project team' : 'the client'} (“${ctx.text.slice(start, end)}”)`, explanation: why + extra, hits: all }));
      }
    }
    // "I'll write the text and send images by Monday": the same person does both.
    const promise = out.find((c) => c.start >= s.start && c.end <= s.end && /provided by the client/.test(c.value));
    if (promise) {
      const m = new RegExp(`^[^.;!?]{0,20}?\\band\\s+(?:also\\s+|will\\s+)?(${SENDS}\\b[^,.;!?]{0,30}?\\b(${LIST})${WHEN})`, 'i').exec(ctx.norm.slice(promise.end, s.end));
      if (m) {
        const start = promise.end + m[0].length - m[1]!.length;
        const end = start + m[1]!.trimEnd().length;
        const hits = hitsIn(ctx, start, end, VAGUE_WHEN);
        const label = m[2]!.toLowerCase();
        const open = hits.length > 0 || /\bby (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(m[1]!);
        out.push(makeCandidate(ctx, { slot: 'content', kind: 'provider', status: open ? 'unclear' : 'confirmed', name: `Content: ${label}`, start, end, value: `${label.charAt(0).toUpperCase()}${label.slice(1)}: provided by the client (“${ctx.text.slice(start, end)}”)`, explanation: open ? 'It is promised, but no exact date is given.' : '', hits }));
      }
    }
    if (!out.some((c) => c.start >= s.start && c.end <= s.end)) {
      const m = /\b(?:content|copywriting|photography|(?:website |page )text)\b(?! management)/i.exec(s.text);
      if (m) {
        const reading = read(ctx, s, s.start + m.index);
        if (reading.kind === 'unclear') {
          const [a, b] = unionSpan(s.start + m.index, s.start + m.index + m[0].length, reading.hits, s);
          out.push(makeCandidate(ctx, { slot: 'content', kind: 'provider', status: 'unclear', name: 'Content provider', start: a, end: b, explanation: reading.why, hits: reading.hits }));
        }
      }
    }
  }
  if (out.some((c) => c.status === 'confirmed')) {
    const all = covers(out.map((c) => c.quote).join(' '));
    if (!all.text) gaps.push({ slot: 'content', kind: 'text', name: 'Who writes the text', explanation: 'Some content is covered, but written text is not mentioned.' });
    if (!all.images) gaps.push({ slot: 'content', kind: 'images', name: 'Who supplies the images', explanation: 'Some content is covered, but images are not mentioned.' });
  }
  return out;
}

type Party = 'client' | 'builder' | null;

/** The stretch of a sentence that shares one actor with the word at `position`. */
function actorWindow(s: Sentence, position: number): { text: string; start: number; offset: number } {
  const at = position - s.start;
  const cut = /[,;]\s|\bbut\b|\s[-–—]\s/gi;
  let from = 0;
  let to = s.text.length;
  for (const m of s.text.matchAll(cut)) {
    if (m.index < at) from = m.index + m[0].length;
    else { to = m.index; break; }
  }
  return { text: s.text.slice(from, to), start: s.start + from, offset: at - from };
}

function partyFor(s: Sentence, position: number): { party: Party; start: number; end: number; lacks: boolean } {
  const w = actorWindow(s, position);
  const before = w.text.slice(0, w.offset);
  const actors = [...before.matchAll(/\b(?:(we|i|our \w+|my \w+)(?=\s|')|(you|your team|please|include|including|should include|set ?up|arrange|handle|take care of|manage)\b)/gi)];
  const last = actors.at(-1);
  const after = w.text.slice(w.offset);
  const passive = /\b(?:by|with|from|on) (us|me|our (?:side|end|team|(?:own )?(?:[\w-]+ )?(?:account|server|hosting))|my (?:side|end|(?:own )?(?:[\w-]+ )?(?:account|server|hosting))|you(?:r (?:side|end|team))?)\b/i.exec(after);
  const lacks = /\b(?:don't|do not|haven't|no|not) (?:\w+ )?(?:have|got|bought)?\b[^,;]*$/i.test(before) && !/\bno problem\b/i.test(before);
  const end = w.start + w.text.trimEnd().replace(/[.!?]+$/, '').length;
  if (passive) return { party: /^you/i.test(passive[1]!) ? 'builder' : 'client', start: w.start, end: position + passive.index + passive[0].length, lacks };
  if (/\bincluded\b/i.test(after)) return { party: 'builder', start: position, end, lacks };
  // "Hosting you handle", "Domain: we already own it": the owner comes second.
  const owner = /\b(?:(we|i)|you|your team)(?:\s+(?:will|can|should|already)|'ll|'ve)*\s+(?:own|have|got|bought|registered|handle|arrange|manage|provide|pay|take care|set up|do)\b(?!\s+(?:not?|any)\b)/i.exec(after);
  if (owner && !last) return { party: owner[1] ? 'client' : 'builder', start: w.start, end, lacks: false };
  if (!last) return { party: null, start: w.start, end, lacks };
  const start = w.start + last.index;
  if (last[2]) {
    // "we will arrange ...": the client is the one arranging.
    const subject = actors.length > 1 ? actors.at(-2) : undefined;
    if (subject?.[1] && /^\W*(?:we|i|our \w+|my \w+)(?:'ll| will| can| would)\s+(?:also\s+)?$/i.test(before.slice(subject.index, last.index))) return { party: 'client', start: w.start + subject.index, end, lacks };
    return { party: 'builder', start, end, lacks };
  }
  const verb = before.slice(last.index);
  const isTheirs = /\b(?:have|has|'ve|own|bought|purchased|registered|got|use|will (?:\w+ )?(?:provide|arrange|handle|buy|get|pay|take|manage|maintain|update|look|host|do)|'ll (?:\w+ )?(?:provide|arrange|handle|buy|get|pay|take|manage|maintain|update|look|host|do)|can (?:provide|arrange|handle|buy|maintain|manage|update))\b/i.test(verb + after.slice(0, 20));
  return { party: isTheirs ? 'client' : null, start, end, lacks };
}

/** "We have no hosting yet" states a gap. Only "no hosting needed" refuses it. */
function isRefusal(ctx: Context, from: number, itemStart: number, itemEnd: number): boolean {
  const words = ctx.norm.slice(from, itemStart);
  if (/\b(?:need|want|require|add|include|looking|interested|avoid|exclud\w+|instead|rather|skip)\b/i.test(words)) return true;
  return /^[^,;.!?]{0,15}\b(?:needed|required|necessary|wanted)\b/i.test(ctx.norm.slice(itemEnd, itemEnd + 40)) || from === itemStart;
}

export function extractHosting(ctx: Context, gaps: Gap[]): Candidate[] {
  const out: Candidate[] = [];
  const items = [
    { name: 'Hosting', regex: /\b(?:web ?)?hosting\b(?!\s+(?:an?|events?|parties|workshops?|guests|the|our)\b)|\b(?:web )?server\b/gi },
    { name: 'Domain', regex: /\bdomain(?: name)?s?\b(?!\s+(?:expert|knowledge|experience|specific))/gi },
  ];
  for (const s of ctx.sentences) {
    for (const { name, regex } of items) {
      for (const m of s.text.matchAll(regex)) {
        const start = s.start + m.index;
        const { party, start: a, end: b, lacks } = partyFor(s, start);
        // "₹18,000 (not including domain)" is about the price, not a refusal.
        const apart = /\b(?:not including|excluding|excl\.?|not incl\.?)\s+(?:the\s+)?(?:\w+\s+(?:and|or|&)\s+)?$/i.exec(s.text.slice(0, m.index));
        if (apart) {
          out.push(makeCandidate(ctx, { slot: 'hosting', kind: name.toLowerCase(), status: 'unclear', name, start: s.start + apart.index, end: start + m[0].length, explanation: 'The price leaves this out. Who arranges and pays for it is not stated.' }));
          continue;
        }
        const reading = read(ctx, s, start);
        if (reading.kind === 'excluded' && !isRefusal(ctx, reading.start, start, start + m[0].length)) {
          out.push(makeCandidate(ctx, { slot: 'hosting', kind: name.toLowerCase(), status: 'unclear', name, start: reading.start, end: start + m[0].length, explanation: 'The client does not have this yet, and who arranges it is not stated.' }));
          continue;
        }
        if (reading.kind === 'excluded') {
          out.push(makeCandidate(ctx, { slot: 'hosting', kind: name.toLowerCase(), status: 'confirmed', name: `No ${name.toLowerCase()} needed`, start: reading.start, end: Math.max(reading.end ?? 0, start + m[0].length) }));
          continue;
        }
        const soft = reading.kind === 'unclear' ? reading.hits : [];
        const from = Math.min(a, start);
        const to = Math.max(b, start + m[0].length);
        const why = soft.length ? (reading as { why: string }).why : lacks ? 'The client does not have this yet, and who arranges it is not stated.' : party ? '' : 'It is mentioned, but who arranges and pays for it is not stated.';
        const [x, y] = unionSpan(from, to, soft, s);
        out.push(makeCandidate(ctx, { slot: 'hosting', kind: name.toLowerCase(), status: why ? 'unclear' : 'confirmed', name, start: x, end: y, explanation: why, hits: soft, value: `${name}: ${party === 'builder' ? 'handled by the project team' : 'handled by the client'} (“${ctx.text.slice(from, to).trim()}”)` }));
      }
    }
  }
  const names = new Set(out.map((c) => c.name));
  if (out.some((c) => c.status === 'confirmed')) {
    for (const { name } of items) if (!names.has(name) && !names.has(`No ${name.toLowerCase()} needed`)) gaps.push({ slot: 'hosting', kind: name.toLowerCase(), name, explanation: `${name === 'Hosting' ? 'The domain' : 'Hosting'} is covered, but ${name === 'Hosting' ? 'hosting' : 'the domain'} is not mentioned.` });
  }
  return out;
}

const MAINTENANCE = /\b(?:maintenance|maintain(?:ed|ing)?|(?:ongoing|post[- ]launch|after[- ]launch|technical|continued) support|support after (?:the )?(?:launch|delivery|it goes live)|(?:updates?|changes|support|help) after (?:the )?(?:launch|delivery)|after (?:the )?launch|post[- ]launch|amc)\b(?!\s+(?:requests?|schedules?|compan\w+|services?|staff|logs?|work ?orders?|team is))/gi;

export function extractMaintenance(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    const all = [...s.text.matchAll(MAINTENANCE)];
    const m = all.find((x) => /maint|support/i.test(x[0])) ?? all[0];
    if (!m) continue;
    const before = s.text.slice(0, m.index);
    if (/\beasy to\s*$/i.test(before) || /\b(?:run|own|are)\b[^.]*\ba\s*(?:\w+ )?$/i.test(before)) continue;
    const start = s.start + m.index;
    const { party, start: a, end: b } = partyFor(s, start);
    const reading = read(ctx, s, start);
    const duration = /\b(?:\d+|one|two|three|six|twelve)[\s-]*(?:days?|weeks?|months?|years?)\b|\b(?:monthly|yearly|annual)\b/i.exec(s.text);
    const from = Math.min(a, start, duration ? s.start + duration.index : start);
    const to = Math.max(b, start + m[0].length);
    if (reading.kind === 'excluded' && /\bhave\b/i.test(ctx.norm.slice(s.start, start)) && !isRefusal(ctx, reading.start, start, start + m[0].length)) {
      out.push(makeCandidate(ctx, { slot: 'maintenance', kind: 'support', status: 'unclear', name: 'After-launch maintenance', start: reading.start, end: start + m[0].length, explanation: 'The client does not have this yet, and who provides it is not stated.' }));
      continue;
    }
    if (reading.kind === 'excluded') {
      out.push(makeCandidate(ctx, { slot: 'maintenance', kind: 'support', status: 'confirmed', name: 'No maintenance needed', start: reading.start, end: start + m[0].length }));
      continue;
    }
    const why = reading.kind === 'unclear' ? reading.why : party || duration ? '' : 'It is mentioned, but who provides it and for how long is not stated.';
    const hits = reading.kind === 'unclear' ? reading.hits : [];
    const [x, y] = unionSpan(from, to, hits, s);
    out.push(makeCandidate(ctx, { slot: 'maintenance', kind: 'support', status: why ? 'unclear' : 'confirmed', name: 'After-launch maintenance', start: x, end: y, explanation: why, hits }));
  }
  return out;
}

const COUNT = '(?:\\d{1,2}|one|two|three|four|five|six|unlimited)';
const REVISION = new RegExp(`(?:(?:up to|max(?:imum)?(?: of)?|at least)\\s+)?\\b(?:(${COUNT})(?:\\s?(?:-|to|or)\\s?(${COUNT}))?\\s+(?:free\\s+)?)?(?:rounds? of (?:revisions?|changes|edits|feedback|corrections)|revision rounds?|revisions?|iterations|rounds of review)\\b`, 'gi');

export function extractRevisions(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    const vague = /\b(?:a few|some|several|small|minor|free|multiple)\s+(?:\w+\s+)?(?:changes|corrections|edits|tweaks)\b/i.exec(s.text);
    for (const m of s.text.matchAll(REVISION)) {
      const start = s.start + m.index;
      const end = start + m[0].length;
      const reading = read(ctx, s, start);
      const near = hitsIn(ctx, Math.max(s.start, start - 10), end, ['quantity']);
      const hits = reading.kind === 'unclear' ? reading.hits : near;
      const why = reading.kind === 'unclear' ? reading.why : near.length || !m[1] ? 'Revisions are mentioned, but the number of rounds is not stated.' : m[2] ? 'A range is given, not a final number.' : '';
      const [a, b] = unionSpan(start, end, hits, s);
      out.push(makeCandidate(ctx, { slot: 'revisions', kind: 'rounds', status: why ? 'unclear' : 'confirmed', name: 'Revision rounds', start: a, end: b, explanation: why, hits }));
    }
    if (vague && !out.some((c) => c.start >= s.start && c.end <= s.end)) out.push(makeCandidate(ctx, { slot: 'revisions', kind: 'rounds', status: 'unclear', name: 'Revision rounds', start: s.start + vague.index, end: s.start + vague.index + vague[0].length, explanation: 'Changes are mentioned, but the number of rounds is not stated.' }));
  }
  return out;
}

const APP_OBJECT = /^\s*(?:(?:or|and) reject\s+)?(?:the\s+|all\s+|new\s+|pending\s+|each\s+|their\s+)*(?:orders?|users?|requests?|posts?|comments?|listings?|bookings?|leaves?|applications?|payments?|reviews?|accounts?|members?|sellers?|expenses?|documents?|invoices?)\b/i;

export function extractAcceptance(ctx: Context, gaps: Gap[]): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    const criteria = /\b(?:(?:we|i)(?:'ll| will) (?:accept|sign off|approve|pay)[^.;!?]{0,40}?\b(?:when|once|if|after)\b[^.;!?]+|(?:accepted|complete|completed|done|finished|approved)\s+(?:only\s+)?(?:when|once|if)\b[^.;!?]+|acceptance(?: criteria)?\s*(?::|is|are)\s*[^.;!?]+)/i.exec(s.text);
    if (criteria) {
      const start = s.start + criteria.index;
      const end = start + criteria[0].trimEnd().length;
      const soft = hitsIn(ctx, start, end, ['hedge', 'deferred', 'style']);
      const loose = /\b(?:happy|satisfied|good|great|nice|likes?|loves?|perfect|right|well)\b/i.exec(criteria[0]);
      const why = soft.length ? `“${soft[0]!.quote}” leaves the condition open.` : loose ? `“${loose[0]}” is a matter of opinion and cannot be checked.` : '';
      out.push(makeCandidate(ctx, { slot: 'acceptance', kind: 'criteria', status: why ? 'unclear' : 'confirmed', name: 'Acceptance criteria', start, end, explanation: why, hits: soft }));
    }
    const gives = /\b((?:we|i|(?:my|our|the) (?:\w+ ){0,2}?[\w-]+|[A-Z]\w+(?: [A-Z]\w+)?)\s+(?:(?:will|must|has to|have to)\s+)?(?:gives?|grants?) (?:us |you )?(?:the |a |final )*(?:approval|sign[- ]?off))\b(?!\s+(?:to|for|of)\b)([^.;!?]*)/i.exec(s.text)
      ?? /\b((?:the|our|my) (?:\w+ ){0,2}?[\w-]+(?:, ?[A-Z]\w+(?: [A-Z]\w+)?,)?\s+(?:will|must|has to|have to|needs to|should)\s+(?:also\s+|finally\s+)?(?:approve|sign off))\b([^.;!?]*)/i.exec(s.text);
    const approver = /\b((?:we|i|my \w+(?: [A-Z]\w+)?|our \w+(?: [A-Z]\w+)?|(?:(?:Dr|Mr|Mrs|Ms|Prof)\.?\s+)?[A-Z]\w+(?: [A-Z]\w+)?)(?:'ll| will| must| has to| have to| needs? to| should)\s+(?:also\s+|finally\s+)?(?:approve|sign off|give (?:the )?(?:final )?approval|review and approve))\b([^.;!?]*)/.exec(s.text)
      ?? /\b((?:we|i|my \w+|our \w+|the \w+)(?:'ll| will| must| has to| have to| needs? to| should)\s+(?:also\s+)?(?:approve|sign off))\b([^.;!?]*)/i.exec(s.text)
      ?? /\b((?:my \w+|our \w+|(?:(?:Dr|Mr|Mrs|Ms|Prof)\.?\s+)?[A-Z]\w+(?: [A-Z]\w+)?)\s+(?:signs off|gives (?:the )?(?:final )?approval|approves (?:the )?(?:final|work|designs?|site|website|project)))\b([^.;!?]*)/.exec(s.text)
      ?? /\b((?:final )?(?:approval|sign[- ]?off) (?:by|from|will be (?:by|from|given by)|is with|comes? from|rests with) (?:me|us|(?:my|our|the) \w+|[A-Z]\w+))\b([^.;!?]*)/i.exec(s.text)
      ?? gives;
    if (approver && !APP_OBJECT.test(approver[2]!) && !criteria) {
      const start = s.start + approver.index;
      const end = start + approver[0].trimEnd().length;
      const reading = read(ctx, s, start);
      const unclear = reading.kind === 'unclear';
      out.push(makeCandidate(ctx, { slot: 'acceptance', kind: 'approver', status: unclear ? 'unclear' : 'confirmed', name: 'Who approves the work', start, end, explanation: unclear ? reading.why : '', hits: unclear ? reading.hits : [] }));
    }
    if (!criteria && !approver) {
      const m = /\b(?:acceptance(?: criteria)?|sign[- ]?off|final approval|approval process)\b/i.exec(s.text);
      if (m) out.push(makeCandidate(ctx, { slot: 'acceptance', kind: 'criteria', status: 'unclear', name: 'Acceptance and approval', start: s.start + m.index, end: s.start + m.index + m[0].length, explanation: 'Approval is mentioned, but not who gives it or on what basis.' }));
    }
  }
  if (out.some((c) => c.kind === 'approver' && c.status === 'confirmed') && !out.some((c) => c.kind === 'criteria')) {
    gaps.push({ slot: 'acceptance', kind: 'criteria', name: 'Acceptance criteria', explanation: 'The approver is named, but not what must be true for approval.' });
  }
  return out;
}

const DUTY = /\b(?:(we|i|you|your team|our \w+(?: team)?|my \w+|the \w+ team|someone|[A-Z][a-z]+)(?:'ll| will| would| can| should| must|(?= (?:is|are) (?:responsible|in charge)))\s+(?:also\s+)?(?:handle|take care of|manage|look after|coordinate|be (?:responsible for|in charge of)|(?:is|are) (?:responsible for|in charge of)|do|lead|oversee)\s+)([^.,;!?]+)/g;

export function extractResponsibilities(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  const add = (s: Sentence, start: number, end: number, doubt: string) => {
    const reading = read(ctx, s, start);
    const why = reading.kind === 'unclear' ? reading.why : doubt;
    out.push(makeCandidate(ctx, { slot: 'responsibilities', kind: 'duty', status: why ? 'unclear' : 'confirmed', name: out.length ? `Responsibility ${out.length + 1}` : 'Responsibility', start, end, explanation: why, hits: reading.kind === 'unclear' ? reading.hits : [] }));
  };
  for (const s of ctx.sentences) {
    for (const m of s.text.matchAll(new RegExp(DUTY.source, 'gi'))) {
      const object = m[2]!;
      if (/^(?:users?|customers?|admins?|visitors?|students?|teachers?|staff|members?|managers?|it|they|this|that)$/i.test(m[1]!)) continue;
      // These have decision slots of their own.
      if (new RegExp(`\\b(?:hosting|domain|maintenance|${CONTENT})\\b`, 'i').test(object)) continue;
      const start = s.start + m.index;
      const open = /^\s*(?:it|this|that|the rest|everything|things|all)\b/i.test(object);
      const nobody = /^someone$/i.test(m[1]!);
      add(s, start, start + m[0].trimEnd().length, nobody ? 'The person is not named.' : open ? 'It is not stated what this covers.' : '');
    }
    const contact = /\b(?:point of contact|contact person|poc)\b[^.;!?]*/i.exec(s.text);
    if (contact) add(s, s.start + contact.index, s.start + contact.index + contact[0].trimEnd().length, /\b(?:is|will be|:)/i.test(contact[0]) ? '' : 'The person is not named.');
    if (!out.some((c) => c.start >= s.start && c.end <= s.end)) {
      const m = /\b(?:responsib\w+|who will (?:do|handle|manage|be))\b/i.exec(s.text);
      if (m) add(s, s.start + m.index, clauseAt(s, s.start + m.index).end, 'Responsibility is mentioned, but not who has it.');
    }
  }
  return out;
}

const NOT_A_BUSINESS = /^(?:bit|little|lot|fan|question|meeting|idea|website|site|app|domain|budget|deadline|logo|problem|few|plan|project|look|big fan|requirement)\b/i;
const BUSINESS_NOUN = '(?:bakery|cafe|café|restaurant|shop|store|boutique|salon|gym|clinic|school|academy|college|hotel|company|business|startup|start-up|agency|studio|firm|ngo|charity|farm|garage|pharmacy|hospital|library|club|team|brand|practice|kitchen|homestay|roastery)(?!\\s+(?:idea|plan|concept|app|site|website|page)\\b)';

export function extractBusiness(ctx: Context): Candidate[] {
  for (const s of ctx.sentences) {
    const m = new RegExp(`\\b(?:we|i)(?:(?:'re|\\s+are|'m|\\s+am)|\\s+(?:\\w+\\s+)?(?:run|own|manage|operate|started))\\s+an?\\s+([^,.;!?\\n]+?)(?=\\s+(?:and (?:we |i )?(?:need|want|would|are|am|have)|that needs?|who needs?|looking|which|but|so)\\b|[,.;!?\\n]|\\s[-–—]|$)`, 'i').exec(s.text)
      ?? new RegExp(`\\b(?:we|i) have an?\\s+((?:\\w+\\s+){0,2}${BUSINESS_NOUN}\\b(?:\\s+in\\s+[A-Z]\\w+)?)`, 'i').exec(s.text)
      ?? new RegExp(`\\bfor (?:my|our)\\s+((?:[\\w']+\\s+){0,2}${BUSINESS_NOUN}\\b(?:\\s+in\\s+[A-Z]\\w+)?)`, 'i').exec(s.text);
    if (!m || NOT_A_BUSINESS.test(m[1]!) || m[1]!.length > 80) continue;
    const start = s.start + m.index;
    const end = start + m[0].replace(/[^\p{L}\p{N})]+$/u, '').length;
    if (hitsIn(ctx, start, end, ['hedge', 'deferred']).length) continue;
    const at = start + m[0].lastIndexOf(m[1]!);
    return [makeCandidate(ctx, { slot: 'context', kind: 'business', status: 'confirmed', name: 'Business', start, end, value: ctx.text.slice(at, Math.min(end, at + m[1]!.length)) })];
  }
  return [];
}
