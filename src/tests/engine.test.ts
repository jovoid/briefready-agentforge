import { describe, expect, it } from 'vitest';
import { analyse, briefToText, checklistToText, questionsToText, TO_BE_CONFIRMED, type EvidenceFinding, type Finding, type SlotId, type Status } from '../engine';
import { segmentText } from '../engine/segment';
import { detectVagueTerms } from '../engine/vagueTerms';
import { DECISION_SLOTS } from '../data/dictionaries';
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
    expect(section(text, 'deadline').value).toBe('Before 15 January (year not stated in the request)');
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

describe('budget', () => {
  it('confirms an amount with its currency', () => expect(slot('Budget is ₹50,000 fixed.', 'budget')).toBe('confirmed'));
  it.each(['Budget around 30k.', 'Budget is 30k.', 'Budget: 50000', 'We have a limited budget.', 'Budget TBD.', 'Budget $500-$700.', 'Something affordable please.', 'Our budget is ₹40,000 but flexible.'])('keeps an incomplete budget Unclear: %s', (text) => expect(slot(text, 'budget')).toBe('unclear'));
  it('says when the currency is not stated', () => expect(find('Budget is 30k.', 'Budget')!.explanation).toContain('currency is not stated'));
  it('never adds a currency to the output', () => {
    const r = analyse('Need a website. Budget is 30k.');
    expect(briefToText(r.brief) + questionsToText(r.questions)).not.toMatch(/[₹$€£]|rupee|dollar|INR|USD/i);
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
  it('asks nothing when all twelve decisions are settled', () => expect(analyse(SAMPLES[2]!.text).questions).toEqual([]));
  it('formats text for copying', () => {
    expect(checklistToText([{ text: 'Website', done: true }, { text: 'Logo', done: false }])).toBe('DELIVERABLES CHECKLIST\n\n[x] Website\n[ ] Logo');
    expect(questionsToText([{ text: 'When?', include: true }, { text: 'Skipped?', include: false }, { text: '  ', include: true }, { text: 'Who?', include: true }]))
      .toBe('Hi,\n\nThank you for your message. Before we start, could you please help with these points? The most important ones come first.\n\n1. When?\n2. Who?\n\nThank you!');
    expect(questionsToText([{ text: 'When?', include: true }])).toContain('help with this point?\n\n1. When?');
    expect(questionsToText([{ text: 'When?', include: false }])).toBe('');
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
