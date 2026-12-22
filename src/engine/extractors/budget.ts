import { clauseAt, hitsIn, makeCandidate, read, unionSpan, type Context } from '../classify';
import type { Candidate } from '../types';

const CURRENCY = '(?:₹|rs\\.?|inr|us\\$|\\$|usd|€|eur|£|gbp|aed)';
const UNIT = '(?:k|lakhs?|lacs?|crores?|thousand|million)';
const WORD = '(?:rupees|dollars|euros?|pounds|inr|usd|eur|gbp|aed|rs)';
const AMOUNT = '\\d[\\d,]*(?:\\.\\d+)?';
const MONEY = new RegExp(`(?<![\\w.])(?:${CURRENCY}\\s?)?${AMOUNT}(?:\\s?${UNIT})?(?:\\s?(?:-|–|to|or)\\s?(?:${CURRENCY}\\s?)?${AMOUNT}(?:\\s?${UNIT})?)?(?:\\s?/-)?(?:\\s${WORD})?(?![\\w%])`, 'gi');
const BUDGET_WORD = /\bbudget\b(?!\s*(?:hotel|travel|track\w*|plan\w*|app|airline|friendly))(?!-)/gi;
const BUDGET_CUE = /\b(?:budget|pay|spend|afford|quote|price range|total cost|project cost|cost|invest)\b/i;
const THEIR_PRICES = /\b(?:sell\w*|products?|per (?:hour|day|month|person|kg|item|piece|night)|each|delivery (?:charge|fee)|shipping|orders? (?:above|over)|free delivery|revenue|turnover|salary|worth|starting (?:from|at)|charge (?:our )?(?:customers|clients)|we charge)\b/i;

export function extractBudget(ctx: Context): Candidate[] {
  const out: Candidate[] = [];
  for (const s of ctx.sentences) {
    let found = false;
    for (const m of s.text.matchAll(MONEY)) {
      const start = s.start + m.index;
      const end = start + m[0].length + (/^\s*\(?(?:max(?:imum)?|fixed|total|only)\b\)?/i.exec(s.text.slice(m.index + m[0].length))?.[0].length ?? 0);
      const hasCurrency = new RegExp(CURRENCY + '|\\b' + WORD + '\\b|/-', 'i').test(m[0]);
      const hasUnit = new RegExp(`\\d\\s?${UNIT}\\b`, 'i').test(m[0]);
      const clause = clauseAt(s, start);
      const isBudget = BUDGET_CUE.test(clause.text) || /\bbudget\b/i.test(s.text.slice(0, m.index));
      if (!hasCurrency && !hasUnit && !(BUDGET_CUE.test(clause.text) && /\d{3,}/.test(m[0].replace(/,/g, '')))) continue;
      if (!hasCurrency && !isBudget) continue; // "30k followers"
      if (THEIR_PRICES.test(clause.text) && !/\bbudget\b/i.test(clause.text)) continue;
      const reading = read(ctx, s, start);
      const before = ctx.norm.slice(clause.start, start);
      const lead = /(?:\b(?:our|my|the|total|maximum|max|fixed|budget|is|of|at|up to|under|below|not more than|no more than|at most|can (?:pay|spend)|around|about|roughly|approx(?:\.|imately)?)\b[\s:]*|~\s*)+$/i.exec(before);
      const from = lead ? clause.start + lead.index : start;
      const vagueAmount = hitsIn(ctx, from, end + 7, ['quantity']);
      const flexible = /\bflexible|negotiable\b/i.exec(ctx.norm.slice(end, s.end));
      const problems = [
        reading.kind === 'unclear' ? reading.why : '',
        vagueAmount.length ? `“${vagueAmount[0]!.quote}” makes the amount approximate.` : '',
        new RegExp(`\\d(?:\\s?${UNIT})?\\s?(?:-|–|to|or)\\s?(?:${CURRENCY}\\s?)?\\d`, 'i').test(m[0]) ? 'A range is given, not an agreed amount.' : '',
        hasCurrency ? '' : 'The currency is not stated.',
        flexible ? `“${flexible[0]}” means the amount is not settled.` : '',
        isBudget || s.text.length < 45 && !/\b(?:is|are|was|has)\b/i.test(s.text) ? '' : 'An amount is mentioned, but not as the project budget.',
      ].filter(Boolean);
      const local = ctx.norm.slice(from, Math.min(s.end, end + 25));
      const limited = /\b(?:fixed|max(?:imum)?|up to|under|below|(?:not|no) more than|at most)\b/i.test(local) || /\bnot (?:exceed|go over)\b/i.test(clause.text);
      if (problems.length) {
        const [a, b] = unionSpan(from, end, reading.kind === 'unclear' ? reading.hits : [], s);
        if (!limited && isBudget) problems.push('Whether it is fixed or a maximum is not stated.');
        out.push(makeCandidate(ctx, { slot: 'budget', kind: 'amount', status: 'unclear', name: 'Budget', start: a, end: b, explanation: problems.join(' '), hits: [...vagueAmount, ...(reading.kind === 'unclear' ? reading.hits : [])] }));
      } else {
        out.push(makeCandidate(ctx, { slot: 'budget', kind: 'amount', status: 'confirmed', name: 'Budget', start: from, end, value: ctx.text.slice(from, end).replace(/^(?:(?:our|my|the|total|budget|is|of|can (?:pay|spend))\b[\s:]*)+/i, ''), explanation: limited ? '' : 'Whether this is fixed or a maximum is not stated.' }));
      }
      found = true;
    }
    if (found) continue;
    for (const m of s.text.matchAll(BUDGET_WORD)) {
      const start = s.start + m.index;
      const reading = read(ctx, s, start);
      const clause = clauseAt(s, start);
      if (reading.kind === 'unclear' && /\bif\b/i.test(reading.hits[0]?.quote ?? '')) continue; // "if budget allows"
      const hits = reading.kind === 'unclear' ? reading.hits : [];
      out.push(makeCandidate(ctx, { slot: 'budget', kind: 'amount', status: 'unclear', name: 'Budget', start: clause.start, end: clause.end, explanation: ['Budget is mentioned, but no amount is given.', reading.kind === 'unclear' ? reading.why : ''].filter(Boolean).join(' '), hits }));
      found = true;
      break;
    }
    if (found) continue;
    const vague = /\b(?:cheap(?:est)?|affordable|low[- ]cost|not too expensive|costs? (?:should|must) be \w+|reasonabl[ey] priced?|best price|(?:how much|what)\b[^.?!]*\b(?:cost|charge|price)|send (?:me |us )?(?:a |your )?(?:quote|quotation|estimate))\b/i.exec(s.text);
    if (vague && !/\bour (?:products|prices)|we sell\b/i.test(s.text)) out.push(makeCandidate(ctx, { slot: 'budget', kind: 'amount', status: 'unclear', name: 'Budget', start: s.start + vague.index, end: s.start + vague.index + vague[0].length, explanation: 'Cost is mentioned, but no amount is given.' }));
  }
  return out;
}
