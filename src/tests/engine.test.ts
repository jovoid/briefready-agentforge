import { describe, expect, it } from 'vitest';
import { analyse, briefToText, checklistToText, coverageToText, questionsToMessage, TO_BE_CONFIRMED, type EvidenceFinding, type Finding, type SlotId, type Status } from '../engine';
import { segmentText } from '../engine/segment';
import { detectVagueTerms } from '../engine/vagueTerms';
import { DECISION_SLOTS } from '../data/dictionaries';
import { IMPACT_ORDER } from '../data/impact';
import { SAMPLES } from './samples';

const find = (text: string, name: string) => analyse(text).findings.find((f) => f.name.toLowerCase() === name.toLowerCase());
const statusOf = (text: string, name: string) => find(text, name)?.status;
const quoteOf = (text: string, name: string) => (find(text, name) as EvidenceFinding | undefined)?.quote;
const slot = (text: string, id: SlotId): Status => analyse(text).slots.find((s) => s.id === id)!.status;
const section = (text: string, id: string) => analyse(text).brief.find((s) => s.id === id)!;

function checkEvidence(text: string, findings: Finding[]) {
  for (const f of findings) {
    if (f.status === 'missing') {
      expect(f).not.toHaveProperty('quote');
      expect(f).not.toHaveProperty('start');
      expect(f).not.toHaveProperty('end');
    } else {
      expect(f.quote.length).toBeGreaterThan(0);
      expect(text.slice(f.start, f.end)).toBe(f.quote);
    }
  }
}

describe('synthetic sample requests', () => {
  it('has 20 varied samples', () => expect(SAMPLES).toHaveLength(20));

  describe.each(SAMPLES)('$id', ({ text, confirmed, unclear, slots }) => {
    const result = analyse(text);
    const named = (status: Status) => result.findings.filter((f) => f.status === status).map((f) => f.name);

    it('finds the expected Confirmed and Unclear items', () => {
      expect(named('confirmed')).toEqual(expect.arrayContaining(confirmed));
      expect(named('unclear')).toEqual(expect.arrayContaining(unclear));
    });
    it('gives the expected decision statuses', () => {
      const actual = Object.fromEntries(Object.keys(slots).map((id) => [id, result.slots.find((s) => s.id === id)!.status]));
      expect(actual).toEqual(slots);
    });
    it('quotes the request exactly and never quotes a Missing item', () => checkEvidence(text, result.findings));
    it('covers all twelve decisions', () => expect(result.slots.map((s) => s.id)).toEqual(DECISION_SLOTS.map((s) => s.id)));
    it('asks only about Unclear and Missing findings', () => {
      const byId = new Map(result.findings.map((f) => [f.id, f]));
      for (const q of result.questions) {
        expect(q.findingIds.length).toBeGreaterThan(0);
        for (const id of q.findingIds) expect(byId.get(id)!.status).toBe(q.reason);
      }
      for (const s of result.slots.filter((x) => x.status === 'missing')) expect(result.questions.some((q) => q.slot === s.id)).toBe(true);
    });
    it('keeps Unclear items out of the brief and checklist', () => {
      const output = `${briefToText(result.brief)}\n${checklistToText(result.checklist)}`.toLowerCase();
      const facts = result.findings.filter((f): f is EvidenceFinding => f.status === 'confirmed').map((f) => `${f.name} ${f.quote}`.toLowerCase()).join(' ');
      for (const f of result.findings) if (f.status === 'unclear' && f.slot === 'features' && !facts.includes(f.name.toLowerCase())) expect(output).not.toContain(f.name.toLowerCase());
    });
    it('gives the same result every time', () => expect(analyse(text)).toEqual(result));
  });
});

describe('classification', () => {
  it('confirms explicit requirements', () => {
    expect(statusOf('Include a contact form.', 'Contact form')).toBe('confirmed');
  });
  it('marks conditional requirements Unclear', () => {
    for (const t of ['Online ordering if possible.', 'Maybe online ordering.', 'Online ordering, if possible.', 'If possible, online ordering.', 'Online ordering would be nice.', 'We might want online ordering.', 'Not sure if we need online ordering.', 'Do we need online ordering?', 'Optional: online ordering', 'Add online ordering later.']) {
      expect(statusOf(t, 'Online ordering'), t).toBe('unclear');
    }
  });
  it('keeps vague style apart from the requirement it describes', () => {
    const text = 'Build a modern website with a contact form.';
    expect(statusOf(text, 'Website')).toBe('confirmed');
    expect(statusOf(text, 'Contact form')).toBe('confirmed');
    expect(statusOf(text, 'Style: modern')).toBe('unclear');
    expect(slot(text, 'design')).toBe('unclear');
  });
  it('limits a hedge to the requirement it belongs to', () => {
    const text = 'Build a website with a contact form and online ordering if possible.';
    expect(statusOf(text, 'Contact form')).toBe('confirmed');
    expect(statusOf(text, 'Online ordering')).toBe('unclear');
  });
  it('spreads a leading hedge over a bare list', () => {
    for (const name of ['Blog', 'Photo gallery']) expect(statusOf('We need a website. Maybe a blog and a gallery.', name)).toBe('unclear');
  });
  it('separates several requirements in one clause', () => {
    const names = analyse('It should have a contact form, a photo gallery and a search bar.').findings.filter((f) => f.status === 'confirmed').map((f) => f.name);
    expect(names).toEqual(['Contact form', 'Photo gallery', 'Search']);
  });
  it('never confirms a request it does not recognise', () => {
    const f = find('We need the thing to hum at dawn.', 'Other request')!;
    expect(f.status).toBe('unclear');
  });
  it('ignores past and third-party facts', () => {
    const { findings } = analyse('Our competitor has online ordering. My cousin built a website last year.');
    expect(findings.filter((f) => f.status === 'confirmed')).toEqual([]);
  });
  it('flags an item that is both requested and ruled out', () => {
    expect(statusOf('Add a blog. We do not want a blog.', 'Blog')).toBe('unclear');
  });
  it('lets doubt win when a repeated phrase is also hedged', () => {
    expect(statusOf('We need a blog. Maybe a blog.', 'Blog')).toBe('unclear');
  });
});

describe('deadlines', () => {
  it.each([
    ['Deadline is 15 January 2027.', 'The year'],
    ['Finish by January 15th, 2027.', 'The year'],
    ['Deliver on 2027-01-15.', 'The year'],
    ['Must be live by 15/01/2027.', 'The year'],
  ])('confirms an exact date: %s', (text, yearNote) => {
    expect(slot(text, 'deadline')).toBe('confirmed');
    expect(find(text, 'Deadline')!.explanation).not.toContain(yearNote);
  });
  it('never invents a year', () => {
    const text = 'Finish before 15 January.';
    expect(find(text, 'Deadline')!.explanation).toContain('year is not stated');
    expect(slot(text, 'deadline')).toBe('unclear');
    expect(section(text, 'deadline').value).toBe(TO_BE_CONFIRMED);
    expect(briefToText(analyse(text).brief)).not.toMatch(/20\d\d/);
  });
  it.each(['Need a website ASAP.', 'Need it next week.', 'Finish by the end of the month.', 'Ready by Friday.', 'Launch in March.', 'Done in 3 weeks.', 'Maybe by 15 January 2027.', 'Around 15 January 2027.', 'By 15 or 20 January 2027.', 'By 31 February 2027.', 'Deadline: 03/04/2027', 'Deadline: TBD', 'Ready before Diwali.', 'The deadline is 5 May 2027 but it is flexible.'])('keeps an uncertain deadline Unclear: %s', (text) => {
    expect(slot(text, 'deadline')).toBe('unclear');
  });
  it('does not choose between two dates', () => {
    const { findings, brief } = analyse('Ready by 10 April 2027. Deliver before 2 April 2027.');
    expect(findings.filter((f) => f.slot === 'deadline').map((f) => f.status)).toEqual(['unclear', 'unclear']);
    expect(brief.find((s) => s.id === 'deadline')!.value).toBe(TO_BE_CONFIRMED);
  });
  it('does not mistake other dates for a deadline', () => {
    expect(slot('We will send the photos by 5 January 2027.', 'deadline')).toBe('missing');
    expect(slot('We opened on 5 March 2015 and need a logo.', 'deadline')).toBe('missing');
    expect(slot('Our wedding is on 5 March 2027. We need a website.', 'deadline')).toBe('unclear');
  });
  it('does not ask again about ASAP when a date is given', () => {
    const qs = analyse('Need a logo ASAP, before 15 January 2027.').questions;
    expect(qs.some((q) => q.slot === 'deadline')).toBe(false);
  });
});

describe('deadlines without a year', () => {
  const asked = (text: string) => analyse(text).questions.filter((q) => q.slot === 'deadline').map((q) => q.text);

  it('keeps the exact words and asks which year is meant', () => {
    const text = 'Need a logo, definitely before 15 January.';
    expect(find(text, 'Deadline')).toMatchObject({ status: 'unclear', quote: 'definitely before 15 January', explanation: 'The year is not stated.' });
    expect(asked(text)).toEqual(['You mentioned “definitely before 15 January”. Which year do you mean?']);
    expect(JSON.stringify(analyse(text))).not.toMatch(/20\d\d/);
  });
  it('confirms the same date once the year is given', () => {
    const text = 'Need a logo, definitely before 15 January 2027.';
    expect(slot(text, 'deadline')).toBe('confirmed');
    expect(asked(text)).toEqual([]);
  });
  it('accepts a year stated elsewhere for the same date', () => {
    for (const text of ['Launch by 15 January 2027. Remember, the deadline is 15 January.', 'The deadline is 15 January. Launch by 15 January 2027.']) {
      expect(slot(text, 'deadline'), text).toBe('confirmed');
      expect(asked(text), text).toEqual([]);
    }
  });
  it('still reports two different dates as a conflict', () => {
    const text = 'Ready by 10 April. Deliver before 2 April.';
    expect(analyse(text).findings.filter((f) => f.slot === 'deadline').map((f) => [f.status, f.name])).toEqual([['unclear', 'Deadline (by 10 April)'], ['unclear', 'Deadline (before 2 April)']]);
    expect(asked(text)).toEqual(['You mentioned “Ready by 10 April” and “before 2 April”. What is the exact deadline, including day, month and year?']);
  });
  it('asks about every other vague deadline given beside it', () => {
    for (const [text, other] of [['Ready by Friday. Deliver before 15 January.', 'by Friday'], ['Deliver before 15 January. Maybe ready by 20 January.', '20 January']] as const) {
      const questions = asked(text);
      expect(questions, text).toHaveLength(2);
      expect(questions.some((q) => q.includes('before 15 January') && q.includes('Which year')), text).toBe(true);
      expect(questions.some((q) => q.includes(other) && q.includes('exact deadline')), text).toBe(true);
    }
  });
});

describe('ASAP beside a deadline', () => {
  const deadline = (text: string) => {
    const { slots, findings, questions, coverage } = analyse(text);
    return { status: slots.find((s) => s.id === 'deadline')!.status, findings: findings.filter((f) => f.slot === 'deadline'), asked: questions.filter((q) => q.slot === 'deadline').map((q) => q.text), coverage };
  };

  it('is settled by a full date, but stays listed and counted', () => {
    const r = deadline('Need a logo ASAP, before 15 January 2027.');
    expect(r.status).toBe('confirmed');
    expect(r.findings.map((f) => [f.status, f.name])).toEqual([['unclear', 'Urgency or timing'], ['confirmed', 'Deadline']]);
    expect(r.findings[0]!.explanation).toContain('The stated date is used instead.');
    expect(r.asked).toEqual([]);
    expect(r.coverage).toEqual({ unclear: 1, missing: 10, gaps: 11, questions: 10, merged: 0, superseded: 1 });
  });
  it('stays Unclear with no date, a date without a year, or conflicting dates', () => {
    for (const text of ['Need a logo ASAP.', 'Need a logo ASAP, before 15 January.', 'Need a logo ASAP. Ready by 10 April 2027. Deliver before 2 April 2027.']) {
      const r = deadline(text);
      expect(r.status, text).toBe('unclear');
      expect(r.asked, text).toHaveLength(1);
      expect(r.coverage.questions + r.coverage.merged + r.coverage.superseded, text).toBe(r.coverage.gaps);
    }
  });
  it('does not hide that the timing is flexible', () => {
    for (const text of ['Need a logo by 5 May 2027. The timing is flexible.', 'Need a logo ASAP, by 5 May 2027. The timing is flexible.', 'Need a logo by 5 May 2027. No rush.']) {
      const r = deadline(text);
      expect(r.status, text).toBe('unclear');
      expect(r.asked, text).toHaveLength(1);
    }
  });
});

describe('the same day in different years', () => {
  it('is a conflict, and the client is asked', () => {
    const text = 'Ready by 15 January 2027. Deliver before 15 January 2028.';
    const { findings, questions, brief } = analyse(text);
    expect(slot(text, 'deadline')).toBe('unclear');
    const own = findings.filter((f) => f.slot === 'deadline');
    expect(own.map((f) => f.status)).toEqual(['unclear', 'unclear']);
    for (const f of own) expect(f.explanation).toBe('More than one date is given, and it is not stated which is final.');
    expect(questions.find((q) => q.slot === 'deadline')!.text).toBe('You mentioned “Ready by 15 January 2027” and “before 15 January 2028”. What is the exact deadline, including day, month and year?');
    expect(brief.find((s) => s.id === 'deadline')!.value).toBe(TO_BE_CONFIRMED);
  });
  it('is not settled by repeating the day without a year', () => expect(slot('Ready by 15 January 2027. Deliver before 15 January 2028. So it is due by 15 January.', 'deadline')).toBe('unclear'));
  it('is not confused with one date written in two ways', () => expect(slot('Ready by 15/01/27. Deliver before 15 January 2027.', 'deadline')).toBe('confirmed'));
});

describe('an event date beside the deadline', () => {
  it('asks which date is the deadline, quoting both', () => {
    for (const join of ['. The', ', so the']) {
      const text = `Our wedding is on 5 March 2027${join} site must be live by 1 February 2027.`;
      const { questions, coverage: c } = analyse(text);
      expect(slot(text, 'deadline'), text).toBe('unclear');
      expect(quoteOf(text, 'Date mentioned')).toBe('Our wedding is on 5 March 2027');
      expect(questions.filter((q) => q.slot === 'deadline').map((q) => q.text)).toEqual(['You mentioned “Our wedding is on 5 March 2027”. Is “by 1 February 2027” the final delivery deadline, with the other date only for reference?']);
      expect(c).toEqual({ unclear: 1, missing: 11, gaps: 12, questions: 12, merged: 0, superseded: 0 });
    }
  });
  it('records every event date, and names each one in the question', () => {
    const events = 'Our wedding is on 5 March 2027 and our reception is on 8 March 2027.';
    const mentioned = (text: string) => analyse(text).findings.filter((f): f is EvidenceFinding => f.kind === 'mentioned');
    const asked = (text: string) => analyse(text).questions.filter((q) => q.slot === 'deadline').map((q) => q.text);
    expect(mentioned(events).map((f) => [f.quote, f.start, f.end])).toEqual([['Our wedding is on 5 March 2027', 0, 30], ['our reception is on 8 March 2027', 35, 67]]);
    expect(asked(events)).toEqual(['You mentioned “Our wedding is on 5 March 2027” and “our reception is on 8 March 2027”. What is the exact deadline, including day, month and year?']);
    expect(analyse(events).coverage).toMatchObject({ unclear: 2, merged: 1, superseded: 0 });
    const three = `${events} The brunch party is on 9 March 2027. The site must be live by 1 February 2027.`;
    expect(mentioned(three)).toHaveLength(3);
    expect(asked(three)).toEqual(['You mentioned “Our wedding is on 5 March 2027”, “our reception is on 8 March 2027” and “The brunch party is on 9 March 2027”. Is “by 1 February 2027” the final delivery deadline, with the other dates only for reference?']);
    const { gaps, questions, merged, superseded } = analyse(three).coverage;
    expect(questions + merged + superseded).toBe(gaps);
    expect(mentioned('Our wedding is on 5 March 2027. Yes, the wedding is on 5 March 2027. We need a website.')).toHaveLength(1);
  });
  it('keeps every milestone', () => {
    const text = 'We need a website. First draft by 5 January 2027, second draft by 12 January 2027, launch on 1 February 2027.';
    expect(analyse(text).brief.find((b) => b.id === 'milestones')!.value).toBe('- by 5 January 2027\n- by 12 January 2027');
    expect(slot(text, 'deadline')).toBe('confirmed');
  });
  it('never leaves an open decision without a question, whatever is combined', () => {
    const parts = ['Our wedding is on 5 March 2027', 'the site must be live by 1 February 2027', 'ready by 1 February', 'ASAP', 'The timing is flexible', 'maybe a draft by 10 January', 'First draft by 5 January 2027', 'by Friday', 'final launch on 20 January 2027', 'deadline TBD', 'no rush', 'deliver before 2 April 2027'];
    const sets = parts.flatMap((a, i) => parts.slice(i + 1).flatMap((b, j) => parts.slice(i + j + 2).map((c) => [a, b, c])));
    expect(sets).toHaveLength(220);
    for (const set of sets.flatMap((s) => [s, [...s].reverse()])) {
      const text = `We need a website. ${set.join('. ')}.`;
      const { slots, questions, coverage } = analyse(text);
      for (const s of slots) if (s.status !== 'confirmed' && !questions.some((q) => q.slot === s.id)) throw new Error(`No question about ${s.id}: ${text}`);
      if (coverage.questions + coverage.merged + coverage.superseded !== coverage.gaps) throw new Error(`Counts do not add up: ${text}`);
    }
  });
});

describe('questions ranked by impact', () => {
  const TIERS = ['high', 'medium', 'standard'];
  const bakery = analyse(SAMPLES[0]!.text).questions;

  it('puts the bakery questions in the expected order', () => {
    expect(bakery.map((q) => [q.rank, q.impactTier, q.slot])).toEqual([
      [1, 'high', 'deadline'], [2, 'high', 'deliverables'], [3, 'high', 'features'], [4, 'high', 'budget'],
      [5, 'medium', 'content'], [6, 'medium', 'platform'], [7, 'medium', 'acceptance'], [8, 'medium', 'responsibilities'],
      [9, 'standard', 'design'], [10, 'standard', 'hosting'], [11, 'standard', 'revisions'], [12, 'standard', 'maintenance'],
    ]);
    expect(bakery.slice(0, 4).map((q) => q.text)).toEqual([expect.stringContaining('definitely before 15 January'), 'Which pages or screens are required?', expect.stringContaining('Online ordering if possible'), expect.stringContaining('Budget around 30k')]);
  });
  it('gives every decision one place in the ranking', () => {
    expect(IMPACT_ORDER.map((i) => i.slot).sort()).toEqual([...DECISION_SLOTS.map((s) => s.id), 'context'].sort());
    for (const i of IMPACT_ORDER) for (const area of i.areas) expect(i.reason.split(':')[0]).toContain(area);
  });
  it('describes every question and never ranks a lower tier first', () => {
    for (const { text } of SAMPLES) {
      const { questions } = analyse(text);
      expect(questions.map((q) => q.rank)).toEqual(questions.map((_, i) => i + 1));
      const tiers = questions.map((q) => TIERS.indexOf(q.impactTier));
      expect(tiers).toEqual([...tiers].sort((a, b) => a - b));
      for (const q of questions) {
        expect(q.impactAreas.length).toBeGreaterThan(0);
        expect(q.impactReason).toMatch(/^Affects /);
      }
    }
  });
  it('asks about what the client said before what they left out', () => {
    const own = analyse('We need a website or an app for our school.').questions.filter((q) => q.slot === 'deliverables');
    expect(own.map((q) => q.reason)).toEqual(['unclear', 'missing']);
  });
});

describe('questions as one message', () => {
  const bakery = analyse(SAMPLES[0]!.text).questions;

  it('greets, groups, numbers and closes', () => {
    const message = questionsToMessage(bakery);
    expect(message.startsWith('Hi,\n\nThank you for sharing the brief. Before we start, we have a few quick questions to confirm the scope, timeline and budget.\n\nTo confirm before we start:\n1. You mentioned “definitely before 15 January”. Which year do you mean?\n2. ')).toBe(true);
    expect(message).toContain('\n\nNeeded to plan the work:\n5. ');
    expect(message).toContain('\n\nAlso helpful to clarify:\n9. ');
    expect(message.endsWith('\n\nOnce these are confirmed, we will update the brief and share the plan.')).toBe(true);
    expect(message.match(/^\d+(?=\. )/gm)!.map(Number)).toEqual(bakery.map((q) => q.rank));
    expect(message).not.toMatch(/@|\[|\{|regards|sincerely|undefined/i);
  });
  it('keeps edits, and skips blank questions without leaving a gap', () => {
    const edited = bakery.map((q, i) => ({ ...q, text: i === 0 ? '  Is it January 2027?  ' : i === 1 || q.impactTier === 'medium' ? ' \n ' : q.text }));
    const message = questionsToMessage(edited);
    expect(message).toContain('1. Is it January 2027?\n2. You mentioned “Online ordering');
    expect(message).not.toContain('Needed to plan the work');
    expect(message.match(/^\d+(?=\. )/gm)!.map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(message).not.toMatch(/^\d+\.\s*$/m);
  });
  it('fits a single question, and gives no message when nothing is left', () => {
    expect(questionsToMessage([{ text: 'Who hosts it?', impactTier: 'standard', impactAreas: ['cost'] }])).toBe('Hi,\n\nThank you for sharing the brief. Before we start, we have one quick question to confirm the budget.\n\nAlso helpful to clarify:\n1. Who hosts it?\n\nOnce this is confirmed, we will update the brief and share the plan.');
    expect(questionsToMessage([])).toBe('');
    expect(questionsToMessage(bakery.map((q) => ({ ...q, text: ' ' })))).toBe('');
  });
});

describe('partly answered decisions', () => {
  it('are Unclear when any finding in them is Unclear or Missing', () => {
    for (const { text } of SAMPLES) {
      const { findings, slots } = analyse(text);
      for (const s of slots) {
        const own = findings.filter((f) => f.slot === s.id && f.kind !== 'milestone');
        expect(s.status === 'confirmed', `${s.id}: ${text}`).toBe(own.length > 0 && own.every((f) => f.status === 'confirmed'));
      }
    }
  });
  it('covers features and says what is open', () => {
    const { slots } = analyse('Need a website with a contact form. Online ordering if possible.');
    expect(slots.find((s) => s.id === 'features')).toMatchObject({ status: 'unclear', note: 'Partly answered. Still unclear: online ordering.' });
  });
  it('are not reopened by a refusal', () => {
    const text = 'Need a website with a contact form. No blog.';
    expect(slot(text, 'features')).toBe('confirmed');
    expect(statusOf(text, 'Not wanted: Blog')).toBe('confirmed');
  });
});

describe('question coverage', () => {
  it('reconciles the bakery findings and questions exactly', () => {
    const { findings, questions, coverage } = analyse(SAMPLES[0]!.text);
    expect(findings.filter((f) => f.status === 'confirmed')).toHaveLength(4);
    expect(coverage).toEqual({ unclear: 7, missing: 7, gaps: 14, questions: 12, merged: 1, superseded: 1 });
    expect(questions[0]!.text).toBe('You mentioned “definitely before 15 January”. Which year do you mean?');
    expect(coverageToText(coverage)).toBe('12 questions for 14 Unclear or Missing points: 1 shares a question with a related point, and 1 needs no question because a date is stated.');
  });
  it('accounts for every gap in every sample', () => {
    for (const { text } of [...SAMPLES, { text: 'Our wedding is on 5 March 2027. Maybe a draft by 1 January 2027. The site must be live by 1 February 2027.' }]) {
      const { findings, questions, coverage: c } = analyse(text);
      expect(c.questions).toBe(questions.length);
      expect(c.gaps).toBe(findings.filter((f) => f.status !== 'confirmed').length);
      expect(c.questions + c.merged + c.superseded, text).toBe(c.gaps);
      const ids = questions.flatMap((q) => q.findingIds);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it('words the summary for simple cases', () => {
    const none = { unclear: 0, missing: 0, gaps: 0, questions: 0, merged: 0, superseded: 0 };
    expect(coverageToText(none)).toContain('All twelve decisions are settled');
    expect(coverageToText({ ...none, missing: 1, gaps: 1, questions: 1 })).toBe('1 question for 1 Unclear or Missing point.');
    expect(coverageToText({ ...none, unclear: 1, gaps: 1, superseded: 1 })).toBe('0 questions for 1 Unclear or Missing point: 1 needs no question because a date is stated.');
  });
});

describe('budget', () => {
  it('confirms an amount with its currency', () => expect(slot('Budget is ₹50,000 fixed.', 'budget')).toBe('confirmed'));
  it.each(['Budget around 30k.', 'Budget is 30k.', 'Budget: 50000', 'We have a limited budget.', 'Budget TBD.', 'Budget $500-$700.', 'Something affordable please.', 'Our budget is ₹40,000 but flexible.'])('keeps an incomplete budget Unclear: %s', (text) => expect(slot(text, 'budget')).toBe('unclear'));
  it('says when the currency is not stated', () => expect(find('Budget is 30k.', 'Budget')!.explanation).toContain('currency is not stated'));
  it('never adds a currency to the output', () => {
    const r = analyse('Need a website. Budget is 30k.');
    expect(briefToText(r.brief) + questionsToMessage(r.questions)).not.toMatch(/[₹$€£]|rupee|dollar|INR|USD/i);
  });
  it.each(['Our cakes cost ₹500 each and we need a website.', 'We have 30k followers and need a logo.', 'Free delivery on orders above ₹999. Need a website.'])('ignores other amounts: %s', (text) => expect(slot(text, 'budget')).toBe('missing'));
});

describe('missing decisions', () => {
  it('reports missing deliverables, features and budget', () => {
    expect(slot('Hello, are you free for some work?', 'deliverables')).toBe('missing');
    expect(slot('We need a website.', 'features')).toBe('missing');
    expect(slot('We need a website.', 'budget')).toBe('missing');
  });
  it('asks for pages only when pages apply', () => {
    expect(statusOf('We need a website.', 'Number of pages')).toBe('missing');
    expect(statusOf('We need a logo.', 'Number of pages')).toBeUndefined();
    expect(statusOf('We need a mobile app.', 'Number of screens')).toBe('missing');
  });
  it('reports the half of a decision that was not covered', () => {
    expect(statusOf('We have a domain.', 'Hosting')).toBe('missing');
    expect(statusOf('We will provide the photos.', 'Who writes the text')).toBe('missing');
  });
});

describe('vague terms', () => {
  const groups = (text: string) => detectVagueTerms(text).map((h) => `${h.group}:${h.quote}`);
  it.each([
    ['time', ['ASAP', 'soon', 'quickly', 'immediately', 'urgent']],
    ['relativeDate', ['next week', 'end of the month', 'in a few days']],
    ['style', ['modern', 'clean', 'simple', 'nice', 'professional', 'attractive']],
    ['quantity', ['a few', 'some', 'several', 'lots']],
    ['hedge', ['maybe', 'if possible', 'perhaps', 'probably', 'would be nice']],
    ['deferred', ['to be decided', 'TBD']],
  ])('knows the %s group', (group, terms) => {
    for (const t of terms) expect(groups(`We need this ${t} website`), t).toContain(`${group}:${t}`);
  });
  it('knows quantities, timing and promises that depend on context', () => {
    expect(groups('around 5 pages, about 20 products')).toEqual(['quantity:around', 'quantity:about']);
    expect(groups('The deadline is flexible')).toEqual(['time:flexible']);
    expect(groups('I will send photos later')).toEqual(['deferred:will send photos later']);
  });
  it.each(['an About page', 'tell the story about us', 'around the world', 'a cleaning company', 'we are professional photographers', 'nice to meet you', 'pages load quickly', 'customers can quickly find products', 'users are notified immediately', 'a modern art gallery', 'clean energy', 'no later than 5 May', 'attractive offers', 'flexible layout'])('ignores a non-vague use: %s', (text) => expect(detectVagueTerms(text)).toEqual([]));
});

describe('evidence accuracy', () => {
  it('keeps punctuation, spacing, case and curly quotes', () => {
    const text = '  We’d   like a “Contact   Form”!!  \r\n\r\n—Budget:  ₹ 20,000/- (max).  ';
    const { findings } = analyse(text);
    checkEvidence(text, findings);
    expect(quoteOf(text, 'Contact form')).toContain('Contact   Form');
    expect(quoteOf(text, 'Budget')).toContain('₹ 20,000/-');
  });
  it('leaves sentence punctuation out of a date', () => expect(quoteOf('Need it before 15 January. Thanks', 'Deadline')).toBe('Need it before 15 January'));
  it('uses UTF-16 positions after emoji and Devanagari text', () => {
    const text = '👩‍👩‍👧 नमस्ते 🎂 We need a website with a photo gallery 📷 by 5 May 2027.';
    checkEvidence(text, analyse(text).findings);
    expect(quoteOf(text, 'Photo gallery')).toBe('with a photo gallery');
  });
  it('points at the right copy of a repeated phrase', () => {
    const text = 'No blog. The old blog was bad. Add a contact form. A contact form is vital.';
    const f = find(text, 'Contact form') as EvidenceFinding;
    expect(f.start).toBe(text.indexOf('Add a contact form'));
  });
  it('does not change the text it is given', () => {
    const text = 'Need\ta website\u00a0now';
    expect(analyse(text).text).toBe(text);
  });
  it('holds for generated combinations of phrases', () => {
    const parts = ['We need a website', 'maybe a blog', 'if possible', 'by 5 May', 'ASAP', 'budget ~30k', '“modern” look', 'I’ll send photos later', 'no login', '5-6 pages', '🎉', '(contact form)', 'you handle hosting', '\n- search', 'or an app', 'Rs. 500', 'e.g. a map', '???', 'TBD:'];
    const joins = [' ', ', ', '. ', '\n', ' and ', ' but ', '; ', ' - '];
    let seed = 7;
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 1500; i++) {
      let text = '';
      for (let k = 0; k < 1 + next(8); k++) text += parts[next(parts.length)]! + joins[next(joins.length)]!;
      if (/[a-z]/i.test(text)) checkEvidence(text, analyse(text).findings);
    }
  });
});

describe('segmentation', () => {
  it('maps every sentence and clause to the original', () => {
    const text = SAMPLES.map((s) => s.text).join('\n\n');
    for (const s of segmentText(text)) for (const c of s.clauses) {
      expect(c.start).toBeGreaterThanOrEqual(s.start);
      expect(c.end).toBeLessThanOrEqual(s.end);
    }
  });
  it('does not split decimals, abbreviations or web addresses', () => {
    expect(segmentText('Budget is Rs. 1.5 lakh. See example.com for ideas.')).toHaveLength(2);
  });
});

describe('unusual input', () => {
  it.each(['', '   ', '\n\t', '...!?'])('rejects empty input %j', (text) => expect(() => analyse(text)).toThrow('empty'));
  it('handles unusual wording', () => {
    const r = analyse('gimme site!! must hv contact form n gallery, 5 pages, k thx');
    expect(r.findings.filter((f) => f.status === 'confirmed').map((f) => f.name)).toEqual(expect.arrayContaining(['Contact form', 'Photo gallery', 'Number of pages']));
  });
  it('treats markup as plain text', () => {
    const text = '<img src=x onerror=alert(1)> We need a website <script>alert("x")</script>';
    checkEvidence(text, analyse(text).findings);
  });
  it('handles a long multiline request quickly', () => {
    const text = Array.from({ length: 60 }, () => SAMPLES.map((s) => s.text).join('\n\n')).join('\n\n').slice(0, 60000);
    const from = performance.now();
    checkEvidence(text, analyse(text).findings);
    expect(performance.now() - from).toBeLessThan(5000);
  });
});

describe('generated outputs', () => {
  it('writes To be confirmed in every section when nothing is known', () => {
    expect(analyse('Hello there').brief.every((s) => s.value === TO_BE_CONFIRMED && !s.resolved)).toBe(true);
  });
  it('builds the bakery brief from Confirmed facts only', () => {
    const { brief, checklist } = analyse(SAMPLES[0]!.text);
    const value = (id: string) => brief.find((s) => s.id === id)!.value;
    expect(value('title')).toBe('Website for a bakery in Pune');
    expect(value('features')).toBe('- Menu display\n- Contact form\n- Other features the client mentioned: To be confirmed');
    for (const id of ['design', 'content', 'budget', 'platform', 'hosting', 'revisions', 'acceptance', 'maintenance', 'responsibilities']) expect(value(id)).toBe(TO_BE_CONFIRMED);
    expect(briefToText(brief)).not.toMatch(/modern|simple|clean|30k|ordering|ASAP|photos/i);
    expect(checklist.map((c) => c.text)).toEqual(['Website', 'Pages or screens: To be confirmed', 'Menu display', 'Contact form', 'Other features: To be confirmed']);
  });
  it('marks only the bakery placeholders as unresolved and copies them apart', () => {
    const { checklist } = analyse(SAMPLES[0]!.text);
    expect(checklist.filter((c) => c.unresolved).map((c) => c.text)).toEqual(['Pages or screens: To be confirmed', 'Other features: To be confirmed']);
    expect(checklistToText(checklist)).toBe('DELIVERABLES CHECKLIST\n\n[ ] Website\n[ ] Menu display\n[ ] Contact form\n\nPENDING CLIENT CONFIRMATION\n\n- Pages or screens: To be confirmed\n- Other features: To be confirmed');
    expect(checklistToText(analyse('Hello there').checklist)).toContain('No confirmed items yet.\n\nPENDING CLIENT CONFIRMATION');
  });
  it('asks nothing when all twelve decisions are settled', () => expect(analyse(SAMPLES[2]!.text).questions).toEqual([]));
  it('formats text for copying', () => {
    expect(checklistToText([{ text: 'Website', done: true }, { text: 'Logo', done: false }])).toBe('DELIVERABLES CHECKLIST\n\n[x] Website\n[ ] Logo');
  });
});

describe('regressions found with unseen wording', () => {
  it('reads a refusal that follows the item', () => {
    const text = 'Students should watch videos and take quizzes. Payment gateway is not needed right now.';
    expect(statusOf(text, 'Online payments')).toBeUndefined();
    expect(quoteOf(text, 'Not wanted: Online payments')).toBe('Payment gateway is not needed');
    expect(statusOf(text, 'Take quizzes')).toBe('confirmed');
  });
  it('does not turn cart emails into a shopping cart', () => {
    const text = 'Looking for a developer to fix our Shopify store. We need abandoned cart emails.';
    expect(statusOf(text, 'Shopping cart')).toBeUndefined();
    expect(statusOf(text, 'Abandoned cart emails')).toBe('confirmed');
    expect(statusOf(text, 'E-commerce website')).toBe('confirmed');
  });
  it('recognises a launch announcement and an open technology choice', () => {
    const text = "We're launching a food delivery app. We'd prefer Flutter but we're open to suggestions. Design is up to you.";
    expect(statusOf(text, 'App')).toBe('confirmed');
    expect(statusOf(text, 'Flutter')).toBe('unclear');
    expect(slot(text, 'design')).toBe('confirmed');
  });
  it('reads work on an existing site as the deliverable', () => {
    const text = 'Please redesign the homepage and about page of our current WordPress site. Keep the same logo and colours.';
    expect(statusOf(text, 'Website')).toBe('confirmed');
    expect(statusOf(text, 'Existing look kept')).toBe('confirmed');
    expect(statusOf(text, 'Existing platform: WordPress')).toBe('unclear');
  });
  it('reads content the project team has to write', () => {
    expect(slot("I have all the photos ready but you'd have to write the text.", 'content')).toBe('confirmed');
  });
  it('treats a comparison to another product as open, not as a design reference', () => {
    expect(statusOf('We want an app similar to Swiggy.', 'Comparison to another product')).toBe('unclear');
  });
  it('keeps "before" in a deadline tied to an event', () => {
    expect(quoteOf('It has to be ready before we open on 14 February 2027.', 'Deadline')).toBe('before we open on 14 February 2027');
  });
  it('treats approval by taste as Unclear', () => {
    expect(slot("I'll approve it once my professor likes it.", 'acceptance')).toBe('unclear');
  });
  it('reads a clear refusal of hosting', () => {
    expect(statusOf('Need a poster. No hosting needed.', 'No hosting needed')).toBe('confirmed');
  });
  it('keeps content Unclear when it is only promised for tomorrow', () => {
    expect(slot("We'll send the menu PDF tomorrow.", 'content')).toBe('unclear');
  });
  it('separates listed pages from features in the same sentence', () => {
    const text = 'We want a website with 8 pages, a blog and multilingual support. Pages: Home, Gallery and Contact.';
    expect(statusOf(text, 'Multiple languages')).toBe('confirmed');
    expect(statusOf(text, 'Blog')).toBe('confirmed');
    expect(statusOf(text, 'Photo gallery')).toBeUndefined();
  });
  it('reads a named approver, a written criterion and an absent deadline', () => {
    expect(statusOf('The principal has to approve the final version.', 'Who approves the work')).toBe('confirmed');
    expect(slot('Need a website. Acceptance: site passes our QA checklist.', 'acceptance')).toBe('confirmed');
    expect(slot('Need a logo. There is no fixed deadline.', 'deadline')).toBe('unclear');
  });
});
