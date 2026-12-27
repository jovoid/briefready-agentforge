import { clauseAt, hitsIn, makeCandidate, read, unionSpan, type Context } from '../classify';
import type { Sentence } from '../segment';
import type { Candidate, Finding } from '../types';

const MONTHS = ['jan(?:uary)?', 'feb(?:ruary)?', 'mar(?:ch)?', 'apr(?:il)?', 'may', 'june?', 'july?', 'aug(?:ust)?', 'sept?(?:ember)?', 'oct(?:ober)?', 'nov(?:ember)?', 'dec(?:ember)?'];
const MONTH = `(?:${MONTHS.join('|')})`;
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
const YEAR = '(?:,?\\s+(?:in\\s+)?(\\d{4})\\b)?';
const WEEKDAY = '(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?';

/** `key` is the day and month; `year` is set only when the client wrote one. */
interface FoundDate { start: number; end: number; key: string; year?: string; doubt: string; note: string }
interface FirmDate { candidate: Candidate; key: string; year?: string; clause: string }

const DATE_PATTERNS: Array<{ regex: RegExp; make: (m: RegExpMatchArray) => Omit<FoundDate, 'start' | 'end'> }> = [
  { regex: new RegExp(`\\b${DAY}\\s*(?:or|to|and|-|–|/)\\s*${DAY}\\s+(?:of\\s+)?${MONTH}\\b${YEAR}`, 'gi'), make: (m) => ({ key: m[0], doubt: 'A range or choice of dates is given, not one final date.', note: '' }) },
  { regex: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s-]+(${MONTH})\\b(?:\\.(?=,?\\s+\\d{4}))?${YEAR}`, 'gi'), make: (m) => dayMonth(m[1]!, m[2]!, m[3]) },
  { regex: new RegExp(`\\b(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*(?:k\\b|lakh|%|pages?|:|users?))${YEAR}`, 'gi'), make: (m) => dayMonth(m[2]!, m[1]!, m[3]) },
  { regex: /\b(\d{4})-(\d{2})-(\d{2})\b/g, make: (m) => dayMonth(m[3]!, MONTH_NAMES[Number(m[2]) - 1] ?? '', m[1]) },
  { regex: /(?<![\d/.-])(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})(?![\d/-])/g, make: (m) => numeric(m[1]!, m[3]!, m[4]!) },
  { regex: /(?<![\d/.-])(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g, make: (m) => numeric(m[1]!, m[2]!, m[3]!) },
  { regex: /(?<=\b(?:by|before|on|until|deadline(?: is)?:?)\s)(\d{1,2})\/(\d{1,2})(?![\d/])/gi, make: (m) => ({ key: m[0], doubt: 'The day, month and year of this date are not certain.', note: '' }) },
];

const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const PARTIAL_DATES: Array<{ regex: RegExp; why: string }> = [
  { regex: new RegExp(`\\b(?:by|before|in|until|for|during|around|from|(?:the\\s+)?(?:start|beginning|middle|mid|end) of|early|mid|late)[\\s-]+(?:the\\s+)?(?:(?:start|beginning|middle|mid|end) of\\s+|early\\s+|mid[\\s-]+|late\\s+)?${MONTH}\\b(?!\\s+\\d{1,2}\\b)(?:\\s+\\d{4})?`, 'gi'), why: 'A month is given, but no exact day.' },
  { regex: /\b(?:(?:by|before|in|until|for|during)\s+)?(?:(?:the\s+)?(?:start|beginning|middle|mid|end) of\s+|early\s+|mid[\s-]+|late\s+)?Q[1-4](?:\s+(?:of\s+)?|-)\d{4}\b|\b(?:by|before|in|until|for|during|end of|start of|early|mid|late)\s+Q[1-4]\b/gi, why: 'A quarter is given, but no exact day.' },
  { regex: new RegExp(`\\b(?:by|before|on|this|next|until)\\s+(?:(?:this|next|coming)\\s+)?${WEEKDAY}\\b`, 'gi'), why: 'A weekday is given, but no calendar date.' },
  { regex: /\b(?:by|before|on)\s+(?:the\s+)?\d{1,2}(?:st|nd|rd|th)\b/gi, why: 'A day is given, but no month.' },
  { regex: /\b(?:by|before|for|around|until)\s+(?:diwali|deepavali|christmas|new year(?:'s)?|eid|holi|easter|dussehra|navratri|pongal|onam|ramadan|valentine'?s?(?: day)?|thanksgiving)\b/gi, why: 'An occasion is given, but no calendar date.' },
  { regex: /\bno (?:fixed |strict |specific |particular |hard )?(?:deadline|end date)\b/gi, why: 'The client says no deadline is set. An end date still has to be agreed.' },
  { regex: /\b(?:deadline|timeline|time ?frame|turnaround|duration|time)\s*(?::|is|of)?\s*(?:about |around |max(?:imum)? )?\d{1,3}(?:\s?(?:-|to)\s?\d{1,3})?\s*(?:days?|weeks?|months?)\b/gi, why: 'A duration is given, but no start or end date.' },
];

function dayMonth(day: string, month: string, year: string | undefined): Omit<FoundDate, 'start' | 'end'> {
  const index = MONTH_NAMES.findIndex((name) => name.startsWith(month.toLowerCase().slice(0, 3)));
  const d = Number(day);
  // A leap year is assumed only to test whether 29 February can exist.
  const last = index < 0 ? 0 : new Date(Date.UTC(year ? Number(year) : 2028, index + 1, 0)).getUTCDate();
  const valid = index >= 0 && d >= 1 && d <= last;
  return {
    key: `${d}-${index}`,
    year,
    doubt: valid ? '' : 'This is not a valid calendar date.',
    note: year ? '' : 'The year is not stated.',
  };
}

function numeric(a: string, b: string, year: string): Omit<FoundDate, 'start' | 'end'> {
  const [x, y] = [Number(a), Number(b)];
  if (x <= 12 && y <= 12 && x !== y) return { key: `${a}/${b}`, doubt: 'It could be read as day/month or month/day.', note: '' };
  const [day, month] = x > 12 ? [x, y] : [y, x];
  return dayMonth(String(day), MONTH_NAMES[month - 1] ?? '', year.length === 2 ? `20${year}` : year);
}

const DUE = /\b(?:by|before|until|till|deadline|due|launch\w*|go(?:es|ing)? live|live|ready|deliver\w*|finish\w*|complet\w*|done|need(?:s|ed)?|want|submit\w*|no later than|latest|target|timeline)\b/i;
const NOT_PROJECT = /\b(?:meet(?:ing)?|call|talk|discuss|speak|catch up|chat|visit|founded|established|since|started|opened|born)\b/i;
const CONTENT_PROMISE = /\b(?:send|share|provide|give|supply|upload|email)\b[^.;]*\b(?:photos?|pictures?|images?|text|content|copy|logo|videos?|menu|material|details|bios?|clips?|footage)\b/i;
/** "Content ready next month": the client's material, not the project. */
const CONTENT_READY = /^\W*(?:(?:the|our|my|all)\s+)*(?:content|text|copy|photos?|images?|pictures?|material|clips?|footage)\s+(?:is\s+|are\s+)?ready\b/i;
const MILESTONE = /\b(?:drafts?|mock-?ups?|wireframes?|prototypes?|first (?:version|batch|set|\d+|two|three|few)|beta|demo|samples?|milestones?)\b/i;
const FINAL = /\b(?:final|launch\w*|live|deadline|complete\w*|finished)\b/i;
const EVENT = /(?:\b(?:our|my|the|an?)\s+(?:[\w-]+\s+){0,2}?)?\b(?:event|wedding|reception|engagement|ceremony|party|dinner|gala|conference|summit|seminar|webinar|workshop|meetup|concert|expo|exhibition|festival|anniversary|birthday|opening|inauguration)\b(?:([^.]*)\b(?:is|on)\b|[\s:,-]*$)/i;
/** Loosens a date, where "ASAP" only adds pressure to it. */
const FLEXIBLE = /^(?:flexible|no rush|no hurry)$/i;
const LEAD = /(?:\b(?:definitely|absolutely|strictly|the|final|latest|at the latest|no later than|deadline|due|date|is|launch(?:es|ing)?|go(?:es|ing)?[- ]live|delivery|ready|needed|need it|it|by|before|on|until|till)\b[\s:]*)+$/i;

/** Background or unrelated time talk, not the project schedule. */
function isOtherSchedule(s: Sentence, start: number, end: number): boolean {
  const at = start - s.start;
  const cuts = [...s.text.matchAll(/[,;]\s|\bbut\b|\s[-–—]\s/gi)].map((m) => m.index);
  const from = cuts.filter((c) => c < at).at(-1) ?? 0;
  const to = cuts.find((c) => c >= end - s.start) ?? s.text.length;
  const local = s.text.slice(from, to);
  if (CONTENT_PROMISE.test(local) || CONTENT_READY.test(local)) return true;
  if (/\b(?:content|text|photos?|images?|pictures?|logo|menu|copy|material|clips?|footage)\b[^.;]*\b(?:will be|be) (?:ready|sent|shared|provided|uploaded)/i.test(local)) return true;
  return NOT_PROJECT.test(local) && !/\b(?:launch|deadline|deliver|ready|finish)\w*\b/i.test(local);
}

/** For text that ends in "... (...)": that phrase, back to the last comma. */
function bracketedLead(before: string): string {
  const text = before.trimEnd();
  if (!text.endsWith(')')) return '';
  const open = text.lastIndexOf('(');
  return open < 0 ? '' : text.slice(Math.max(text.lastIndexOf(',', open), text.lastIndexOf(';', open)) + 1);
}

export function extractDeadlines(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  const firm: FirmDate[] = [];
  /** Which day each finding is about, so a second day is never lost. */
  const days = new Map<Candidate, string>();
  for (const s of ctx.sentences) {
    const dates: FoundDate[] = [];
    for (const { regex, make } of DATE_PATTERNS) {
      for (const m of s.text.matchAll(regex)) {
        const start = s.start + m.index;
        const end = start + m[0].length;
        // "I may 5 ..." is the verb, not the month.
        if (/^may\b/.test(m[0]) && !/\b(?:by|before|on|until|till|is|:)\s*$/i.test(s.text.slice(0, m.index))) continue;
        if (!dates.some((d) => start < d.end && d.start < end)) dates.push({ start, end, ...make(m) });
      }
    }
    for (const d of dates) {
      if (isOtherSchedule(s, d.start, d.end)) continue;
      const clause = clauseAt(s, d.start);
      const local = ctx.norm.slice(clause.start, Math.max(clause.end, d.end));
      const before = ctx.norm.slice(clause.start, d.start);
      // "before we open on 14 February": "before" is part of the deadline.
      const start = clause.start + (/\b(?:before|by the time)\s+(?=[a-z])[^,;]{1,40}$/i.exec(before) ?? LEAD.exec(before) ?? { index: before.length }).index;
      const value = ctx.text.slice(start, d.end).replace(/^(?:definitely|absolutely|strictly|(?:the )?(?:final )?(?:deadline|due date|date)(?: is)?:?|need it|needed|ready|due|it)\s+/gi, '');
      // "Milestone 1 (wireframes) due 10 February": the brackets split the clause.
      const subject = bracketedLead(ctx.norm.slice(s.start, clause.start)) + local;
      const milestone = MILESTONE.test(subject) && !FINAL.test(subject);
      const name = milestone ? 'Milestone date' : 'Deadline';
      const kind = milestone ? 'milestone' : 'date';
      const reading = read(ctx, s, d.start);
      const flexible = hitsIn(ctx, s.start, s.end, ['time']).filter((h) => FLEXIBLE.test(h.quote));
      const hits = reading.kind === 'unclear' ? reading.hits : [...hitsIn(ctx, Math.max(s.start, start - 12), d.start, ['quantity']), ...flexible];
      const isDue = DUE.test(local) || DUE.test(s.text.slice(0, d.start - s.start)) || s.text.length < 40 && !/\b(?:is|are|was)\b/i.test(s.text);
      const event = EVENT.exec(before);
      const notDue = /\bnot\s+(?:before|until|by)\b/i.test(before) || event !== null && !DUE.test(event[1] ?? '') && !/\b(?:by|before)\s+(?:the\s+)?$/i.test(before.slice(0, event.index)) && !/\b(?:by|before)\s+(?:the\s+)?$/i.test(before);
      const why = [reading.kind === 'unclear' ? reading.why : hits.length ? `“${hits[0]!.quote}” means this date is not firm.` : '', d.doubt, !isDue || notDue ? 'A date is mentioned, but not as the project deadline.' : ''].filter(Boolean).join(' ');
      if (why) {
        const isDeadline = isDue && !notDue;
        // Quote what the date is for: "Our wedding is on 5 March".
        const [a, b] = unionSpan(event && !isDeadline ? clause.start + event.index : start, d.end, hits, s);
        out.push(makeCandidate(ctx, { slot: 'deadline', kind: isDeadline || milestone ? kind : 'mentioned', status: 'unclear', name: isDeadline ? name : 'Date mentioned', start: a, end: b, explanation: why, hits }));
        days.set(out.at(-1)!, `${d.key}-${d.year ?? ''}`);
      } else {
        // A deadline without a year is firm wording, but not yet an exact date.
        const yearless = kind === 'date' && Boolean(d.note);
        const candidate = makeCandidate(ctx, { slot: 'deadline', kind: yearless ? 'yearless' : kind, status: yearless ? 'unclear' : 'confirmed', name, start, end: d.end, value, explanation: d.note });
        out.push(candidate);
        days.set(candidate, `${d.key}-${d.year ?? ''}`);
        if (kind === 'date') firm.push({ candidate, key: d.key, year: d.year, clause: local });
      }
    }
    const used = dates.map((d) => [d.start, d.end] as [number, number]);
    const addPartial = (start: number, end: number, why: string, name = 'Deadline', kind = 'partial') => {
      if (used.some(([a, b]) => start < b && a < end) || isOtherSchedule(s, start, end)) return;
      used.push([start, end]);
      const reading = read(ctx, s, start);
      if (reading.kind === 'background') return;
      const hits = [...(reading.kind === 'unclear' ? reading.hits : []), ...hitsIn(ctx, start, end, ['time', 'relativeDate'])];
      const [a, b] = unionSpan(start, end, reading.kind === 'unclear' ? reading.hits : [], s);
      out.push(makeCandidate(ctx, { slot: 'deadline', kind, status: 'unclear', name, start: a, end: b, explanation: why, hits }));
    };
    for (const { regex, why } of PARTIAL_DATES) for (const m of s.text.matchAll(regex)) addPartial(s.start + m.index, s.start + m.index + m[0].length, why);
    for (const h of hitsIn(ctx, s.start, s.end, ['relativeDate'])) {
      if (/^within|^in /i.test(h.quote)) addPartial(h.start, h.end, `“${h.quote}” is relative, so there is no exact date.`);
      else if (!/\b(?:event|wedding|exam)\b/i.test(clauseAt(s, h.start).text)) addPartial(h.start, h.end, `“${h.quote}” is relative, so there is no exact date.`);
    }
    for (const h of hitsIn(ctx, s.start, s.end, ['time'])) {
      if (/\bbudget|price\b/i.test(clauseAt(s, h.start).text)) continue;
      if (FLEXIBLE.test(h.quote)) addPartial(h.start, h.end, `“${h.quote}” means the timing is not firm.`, 'Flexible timing', 'flexible');
      else addPartial(h.start, h.end, `“${h.quote}” gives no date or duration.`, 'Urgency or timing', 'urgency');
    }
    // "Deadline: TBD", "not sure about the deadline"
    for (const m of s.text.matchAll(/\b(?:deadline|timeline|launch date|delivery date)\b/gi)) {
      const start = s.start + m.index;
      const reading = read(ctx, s, start);
      if (reading.kind === 'unclear' && !out.some((c) => c.start >= s.start && c.end <= s.end)) {
        const [a, b] = unionSpan(start, start + m[0].length, reading.hits, s);
        out.push(makeCandidate(ctx, { slot: 'deadline', kind: 'partial', status: 'unclear', name: 'Deadline', start: a, end: b, explanation: reading.why, hits: reading.hits }));
      }
    }
  }
  settleConflicts(firm, (c) => isCorrection(ctx, c, out));
  reopenCorrected(ctx, out, days);
  keepEachDate(out, days);
  const deadlines = settleYearless(out);
  if (deadlines.some(isStatedDate)) {
    for (const c of deadlines) if (c.kind === 'urgency') c.explanation += ' The stated date is used instead.';
  }
  return deadlines;
}

/**
 * Findings with one name are folded into one, so each further date gets a name
 * of its own. The first open deadline keeps the plain name: it still casts
 * doubt on a firm date elsewhere.
 */
function keepEachDate(all: Candidate[], days: Map<Candidate, string>): void {
  const what = (c: Candidate) => days.get(c) ?? c.quote.toLowerCase().replace(/\s+/g, ' ');
  for (const name of ['Date mentioned', 'Milestone date', 'Deadline']) {
    const own = all.filter((c) => c.name === name && (name !== 'Deadline' || c.status === 'unclear' && c.kind !== 'yearless'));
    if (new Set(own.map(what)).size < 2) continue;
    const first = what(own[0]!);
    for (const c of own) if (name !== 'Deadline' || what(c) !== first) c.name = `${name} (${c.quote})`;
  }
}

/** One calendar date is given as the deadline, with or without its year. */
export const isStatedDate = (f: Pick<Finding, 'kind' | 'status'>) => f.kind === 'yearless' || (f.kind === 'date' && f.status === 'confirmed');

/**
 * "By 15 January 2027 ... 15 January is final": the client gave the year once,
 * so the bare repeat is not in doubt. Next to a different vague deadline, a
 * yearless date keeps its own finding instead of being folded into the other.
 */
function settleYearless(all: Candidate[]): Candidate[] {
  if (!all.some((c) => c.kind === 'yearless')) return all;
  if (all.some((c) => c.kind === 'date' && c.status === 'confirmed')) return all.filter((c) => c.kind !== 'yearless');
  if (all.some((c) => c.name === 'Deadline' && c.kind !== 'yearless')) {
    for (const c of all) if (c.kind === 'yearless') c.name = `Deadline (${c.value})`;
  }
  return all;
}

/** Words that take back a date given earlier. */
const CORRECTION = /\b(?:actually|sorry|wait|scratch that|correction|instead|on second thoughts?|rather|no,|(?:mak|mov|push|chang|shift|bring|postpon|extend|prepon|delay)(?:e|es|ed|ing)?\s+(?:it|that|this|(?:the|our) (?:\w+ )?(?:date|deadline|launch))|(?:moved|postponed|pushed|shifted|changed|extended|delayed)\s+(?:back\s+|forward\s+)?to)/i;

/** Whether a date is introduced as a correction of one that comes before it. */
function isCorrection(ctx: Context, c: Candidate, all: Candidate[]): boolean {
  if (c.kind === 'milestone' || c.kind === 'urgency' || c.kind === 'flexible') return false;
  const s = ctx.sentences.find((x) => c.start >= x.start && c.start < x.end);
  if (!s) return false;
  const from = Math.max(s.start, ...all.filter((o) => o.end <= c.start).map((o) => o.end));
  const lead = ctx.norm.slice(from, c.end);
  return CORRECTION.test(lead) && !(c.kind === 'mentioned' && EVENT.test(ctx.norm.slice(from, c.end - 1).replace(/\d.*$/, '')));
}

/** A confirmed date is open again when a later one corrects it, however vague that is. */
function reopenCorrected(ctx: Context, all: Candidate[], days: Map<Candidate, string>): void {
  for (const later of all.filter((c) => c.status === 'unclear' && c.kind !== 'other-date' && isCorrection(ctx, c, all))) {
    for (const c of all) {
      if (c.kind !== 'date' || c.status !== 'confirmed' || c.end > later.start || days.get(c) === days.get(later)) continue;
      c.status = 'unclear';
      c.name = `Deadline (${c.value})`;
      c.explanation = `A later date is given (“${later.quote}”), and it is not stated which is final.`;
    }
  }
}

/** Two different firm deadlines cannot both be right unless one is final. */
function settleConflicts(firm: FirmDate[], corrects: (c: Candidate) => boolean): void {
  // A date without a year matches the same day elsewhere, if only one year is given for it.
  const dateOf = (f: FirmDate) => {
    const years = new Set(firm.filter((o) => o.key === f.key && o.year).map((o) => o.year));
    return `${f.key}-${f.year ?? (years.size === 1 ? [...years][0] : '')}`;
  };
  if (new Set(firm.map(dateOf)).size < 2) return;
  const finals = firm.filter((f) => FINAL.test(f.clause));
  // "Live by 10 March. Actually make that 2 March": the first date was taken back.
  const takenBack = firm.some((f) => !finals.includes(f) && corrects(f.candidate));
  const settled = !takenBack && new Set(finals.map(dateOf)).size === 1;
  for (const f of firm) {
    if (settled && finals.includes(f)) continue;
    f.candidate.status = 'unclear';
    f.candidate.name = settled ? 'Other date' : `Deadline (${f.candidate.value})`;
    f.candidate.kind = settled ? 'other-date' : 'date';
    f.candidate.explanation = settled ? 'Another date is given as the final one. What is due on this date is not stated.' : 'More than one date is given, and it is not stated which is final.';
  }
}
