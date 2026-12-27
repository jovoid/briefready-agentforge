export type Joiner = 'start' | 'comma' | 'and' | 'or' | 'but' | 'break';

export interface Clause {
  start: number;
  end: number;
  text: string;
  joiner: Joiner;
}

export interface Sentence {
  start: number;
  end: number;
  text: string;
  isQuestion: boolean;
  clauses: Clause[];
  /** Heading that governs this line, e.g. "Nice to have:" above a list. */
  heading: { start: number; end: number } | null;
}

/**
 * Same-length copy for matching: curly quotes and odd spaces become plain ones.
 * Every replacement is one UTF-16 unit for one, so positions stay valid in the
 * original. Quotations are always sliced from the original, never from this.
 */
export function matchable(text: string): string {
  return text
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u00A0\u2007\u202F\t]/g, ' ');
}

/** Lets a word-list phrase match across any run of spaces or a line break. */
export function looseSpaces(pattern: string): string {
  return pattern.replace(/\[[^\]]*\]| \?| /g, (m) => (m === ' ' ? '\\s+' : m === ' ?' ? '\\s*' : m));
}

const ABBREVIATION = /(?:^|[\s(])(?:rs|e\.g|i\.e|mr|mrs|ms|dr|no|approx|vs|inc|ltd|st|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec|a\.s\.a\.p)$/i;

/** A title is always followed by a name, so it never ends a sentence. */
const TITLE = /(?:^|[\s(])(?:mr|mrs|ms|dr|prof)$/i;

const DANGLING = 'a|an|the|and|or|with|for|to|of|our|my|your|in|on|at|by|from|is|are|will|should|can|that|which|also|need|want|have';

/** An email may break lines mid-sentence; a chat message puts one point per line. */
function isWrapped(line: string, next: string): boolean {
  if (!/^[a-z]/.test(next) || /[.!?:;]\s*$/.test(line)) return false;
  if (new RegExp(`\\b(?:${DANGLING})\\s*$`, 'i').test(line)) return true;
  return line.length >= 50 && (next.length >= 45 || new RegExp(`^(?:${DANGLING})\\b`).test(next));
}

/**
 * No real sentence is this long. Pasted text without any full stop is read in
 * parts, so analysis time grows with the length and not with its square.
 */
const LONGEST_SENTENCE = 800;

/** Where to end a part: after a comma, else at a space, else at the limit. */
function cutPoint(norm: string, from: number): number {
  const part = norm.slice(from, from + LONGEST_SENTENCE);
  const at = [part.lastIndexOf(', ') + 1, part.lastIndexOf(' ')].find((i) => i > LONGEST_SENTENCE / 2);
  // Never cut an emoji in half.
  return from + (at ?? (/[\uD800-\uDBFF]$/.test(part) ? part.length - 1 : part.length));
}

function splitRanges(norm: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let from = 0;
  const push = (to: number) => {
    let a = from;
    let b = to;
    while (a < b && /\s/.test(norm[a]!)) a++;
    while (b > a && /\s/.test(norm[b - 1]!)) b--;
    while (b - a > LONGEST_SENTENCE) {
      const cut = cutPoint(norm, a);
      out.push([a, cut]);
      a = cut;
      while (a < b && /\s/.test(norm[a]!)) a++;
    }
    if (b > a) out.push([a, b]);
    from = to;
  };
  let lineStart = 0;
  for (let i = 0; i < norm.length; i++) {
    const ch = norm[i]!;
    if (ch === '\n' || ch === '\r') {
      const wrapped = isWrapped(norm.slice(lineStart, i), norm.slice(i).replace(/^\r?\n/, '').split(/[\r\n]/, 1)[0]!);
      if (!wrapped) push(i + 1);
      lineStart = i + 1;
    } else if (/[.!?]/.test(ch)) {
      let end = i + 1;
      while (end < norm.length && /[.!?"')]/.test(norm[end]!)) end++;
      const next = norm[end];
      const glued = ch === '.' && /[a-z]/.test(norm[i - 1] ?? '') && /[A-Z]/.test(next ?? '') && !/^(?:JS|IO|NET)\b/.test(norm.slice(end));
      const boundary = next === undefined || /\s/.test(next) || glued;
      const word = norm.slice(Math.max(0, i - 10), i);
      const abbreviation = ch === '.' && end === i + 1 && next !== undefined && (TITLE.test(word) || ABBREVIATION.test(word) && !/^\s+[A-Z]/.test(norm.slice(end, end + 12)));
      if (boundary && !abbreviation) {
        push(end);
        i = end - 1;
      }
    }
  }
  push(norm.length);
  return out;
}

const SEPARATOR = /;|,(?=\s|$)|\s[-\u2013\u2014]+\s|\u2014|[()]|\b(?:and|or|but|however|although|though|plus)\b|&|\s\+\s/gi;

function splitClauses(norm: string, start: number, end: number): Clause[] {
  const body = norm.slice(start, end);
  const clauses: Clause[] = [];
  let from = 0;
  let joiner: Joiner = 'start';
  const push = (to: number) => {
    let a = from;
    let b = to;
    while (a < b && /[\s*\u2022]/.test(body[a]!)) a++;
    while (b > a && /\s/.test(body[b - 1]!)) b--;
    if (b > a) {
      clauses.push({ start: start + a, end: start + b, text: body.slice(a, b), joiner });
      return true;
    }
    return false;
  };
  for (const m of body.matchAll(SEPARATOR)) {
    const pushed = push(m.index);
    const word = m[0].trim().toLowerCase();
    const next: Joiner = word === 'and' || word === '&' || word === 'plus' || word === '+' ? 'and' : word === 'or' ? 'or' : /^(but|however|although|though)$/.test(word) ? 'but' : word === ',' ? 'comma' : 'break';
    // ", and" counts as "and": the word says more than the comma.
    if (pushed || next !== 'comma') joiner = next;
    from = m.index + m[0].length;
  }
  push(body.length);
  return clauses;
}

export function segmentText(text: string): Sentence[] {
  const norm = matchable(text);
  const sentences: Sentence[] = [];
  let heading: Sentence['heading'] = null;
  let previousEnd = 0;
  for (const [start, end] of splitRanges(norm)) {
    const body = norm.slice(start, end);
    if (/\n[ \r]*\n/.test(norm.slice(previousEnd, start))) heading = null;
    previousEnd = end;
    const isHeading = /:$/.test(body) && body.length <= 60;
    if (isHeading) heading = { start, end };
    sentences.push({ start, end, text: body, isQuestion: /\?["')]*$/.test(body), clauses: splitClauses(norm, start, end), heading: isHeading ? null : heading });
  }
  return sentences;
}
