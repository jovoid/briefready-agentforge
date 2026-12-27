import { describe, expect, it } from 'vitest';
import { analyse, assertEvidence, type EvidenceFinding } from '../engine';
import { STRESS_REQUESTS } from './reliabilitySuite';

/** 20 unseen SYNTHETIC stress tests, not real client messages. */
const quoted = (text: string) => analyse(text).findings.filter((f): f is EvidenceFinding => f.status !== 'missing');
const byId = (id: number) => STRESS_REQUESTS.find((r) => r.id === id)!.text;
/** "status name: quote" for one decision, in text order. */
const seen = (text: string, slot: string) => quoted(text).filter((f) => f.slot === slot).map((f) => `${f.status} ${f.name}: ${f.quote}`);
const names = (text: string, slot: string, status?: string) => quoted(text).filter((f) => f.slot === slot && (!status || f.status === status)).map((f) => f.name);
const missing = (text: string) => analyse(text).findings.filter((f) => f.status === 'missing').map((f) => f.slot);

describe('20 synthetic stress requests: rules that always hold', () => {
  it('has 20 separate requests', () => expect(new Set(STRESS_REQUESTS.map((r) => r.text)).size).toBe(20));
  it.each(STRESS_REQUESTS)('#$id $topic', ({ text }) => {
    const started = performance.now();
    const r = analyse(text);
    expect(performance.now() - started).toBeLessThan(1000);
    expect(r.text).toBe(text);
    expect(() => assertEvidence(text, r.findings)).not.toThrow();
    for (const f of r.findings) {
      if (f.status === 'missing') for (const key of ['quote', 'start', 'end']) expect(f).not.toHaveProperty(key);
      else expect(text.slice(f.start, f.end)).toBe(f.quote);
    }
    const { gaps, unclear, missing: absent, questions, merged, superseded } = r.coverage;
    expect(gaps).toBe(unclear + absent);
    expect(questions + merged + superseded).toBe(gaps);
    expect(r.questions).toHaveLength(questions);
    r.questions.forEach((q, i) => {
      expect(q.rank).toBe(i + 1);
      expect(['high', 'medium', 'standard']).toContain(q.impactTier);
      expect(q.impactAreas.length).toBeGreaterThan(0);
      expect(q.impactReason).toMatch(/^Affects /);
      expect(q.text).not.toMatch(/[{}]|undefined/);
    });
    for (const s of r.slots) if (s.status !== 'confirmed') expect(r.questions.some((q) => q.slot === s.id), s.id).toBe(true);
    expect(analyse(text)).toEqual(r);
  });
});

describe('20 synthetic stress requests: what each one must show', () => {
  it('#1 reads "12k maybe 15 max" whole, and a festival without an apostrophe', () => {
    expect(seen(byId(1), 'budget')).toEqual(['unclear Budget: budget 12k maybe 15 max']);
    expect(seen(byId(1), 'deadline')).toEqual(['unclear Deadline: before valentines']);
    expect(names(byId(1), 'content', 'unclear')).toHaveLength(1);
  });
  it('#2 lists every page, and leaves out the designs the client supplies', () => {
    expect(quoted(byId(2)).some((f) => f.quote === 'pages: Home, Pricing, About, Case Studies, Contact')).toBe(true);
    expect(names(byId(2), 'deliverables')).toEqual(['Website', 'Number of pages', 'Named pages']);
    expect(names(byId(2), 'platform')).toEqual(['Webflow', 'Next.js']);
    expect(seen(byId(2), 'hosting')).toEqual(['confirmed Hosting: Hosting will be on our Vercel account']);
    expect(names(byId(2), 'acceptance', 'confirmed')).toEqual(['Who approves the work']);
  });
  it('#3 reads lakh as "L", and keeps both budgets and both deadlines', () => {
    expect(quoted(byId(3)).filter((f) => f.slot === 'budget').map((f) => [f.status, f.quote])).toEqual([['unclear', 'Total budget around ₹1.2L'], ['unclear', 'don\'t go above 95k if possible']]);
    expect(quoted(byId(3)).filter((f) => f.slot === 'deadline').map((f) => f.quote)).toEqual(['in 6 weeks', 'before Diwali']);
  });
  it('#4 does not turn "a startup idea" into a business', () => expect(names(byId(4), 'context')).toEqual([]));
  it('#5 records both events and asks about both', () => {
    expect(quoted(byId(5)).filter((f) => f.kind === 'mentioned').map((f) => f.quote)).toEqual(['a tech conference on 12 July 2027', 'a partner dinner on 14 July 2027']);
    expect(names(byId(5), 'features')).toEqual(['Registration or RSVP']);
  });
  it('#6 separates what exists from what is wanted', () => {
    expect(names(byId(6), 'platform')).toEqual(['Existing platform: WordPress']);
    expect(names(byId(6), 'context')).toEqual(['Not wanted: Chatbot', 'Not wanted: Newsletter sign-up']);
  });
  it('#7 treats "drafts by" as a milestone', () => {
    expect(seen(byId(7), 'deadline')).toEqual(['confirmed Milestone date: by 20 Jan 2027', 'confirmed Deadline: by 5 Feb 2027']);
    expect(names(byId(7), 'design')).not.toContain('Brand guidelines');
  });
  it('#8 shows both budgets, the milestone and the features it has no name for', () => {
    expect(quoted(byId(8)).filter((f) => f.slot === 'budget').map((f) => [f.status, f.quote])).toEqual([['unclear', 'Budget range 25k-35k?'], ['unclear', 'around ₹2.5 lakh']]);
    expect(names(byId(8), 'deadline')).toEqual(['Milestone date', 'Deadline']);
    expect(quoted(byId(8)).filter((f) => f.kind === 'unrecognised').map((f) => f.quote)).toEqual(['workout log', 'progress charts']);
  });
  it('#9 does not take the content date for the deadline', () => {
    expect(missing(byId(9))).toContain('deadline');
    expect(seen(byId(9), 'content')).toEqual(['unclear Content: content: Content ready sometime next month']);
    expect(names(byId(9), 'hosting', 'confirmed')).toEqual(['Hosting', 'Domain']);
  });
  it('#10 lists each fix the client orders', () => expect(quoted(byId(10)).filter((f) => f.kind === 'unrecognised').map((f) => f.quote)).toEqual(['just fix mobile layout', 'speed it up', 'update the banner images we emailed yesterday']));
  it('#11 confirms no budget', () => expect(seen(byId(11), 'budget')).toEqual(['unclear Budget: No cash budget right now']));
  it('#12 ignores the email header and phone signature', () => {
    expect(missing(byId(12))).toContain('platform');
    expect(seen(byId(12), 'hosting')).toEqual(['unclear Domain: not including domain']);
    expect(names(byId(12), 'budget', 'confirmed')).toEqual(['Budget']);
  });
  it('#13 never confirms a price per unit as the budget', () => {
    expect(seen(byId(13), 'budget')).toEqual(['unclear Budget: Budget ₹1,500 per reel']);
    expect(names(byId(13), 'deadline')).toEqual(['Milestone date']);
  });
  it('#14 does not refuse the blog that a form must stay out of', () => {
    expect(names(byId(14), 'context')).toEqual([]);
    expect(names(byId(14), 'features', 'confirmed')).toEqual([]);
  });
  it('#15 keeps "Dr. Meera" in one sentence', () => {
    expect(seen(byId(15), 'acceptance')).toEqual(['confirmed Who approves the work: Dr. Meera signs off before going live']);
    expect(quoted(byId(15)).some((f) => f.quote === 'pages (Home, Treatments, Book Appointment)')).toBe(true);
  });
  it('#16 reads a quarter, and a domain the client owns', () => {
    expect(seen(byId(16), 'deadline')).toEqual(['unclear Deadline: end of Q1 2027']);
    expect(seen(byId(16), 'hosting')).toEqual(['confirmed Domain: Domain: we already own it', 'unclear Hosting: Hosting: to be discussed']);
  });
  it('#17 does not confirm features that are taken back', () => {
    expect(names(byId(17), 'features', 'unclear').sort()).toEqual(['Notifications and reminders', 'Online payments']);
    expect(seen(byId(17), 'deadline')).toEqual(['confirmed Deadline: before admissions open on 1 April 2027']);
  });
  it('#18 has no false style word in "cleaning" or "About page"', () => expect(names(byId(18), 'design')).toEqual(['Style: simple']));
  it('#19 takes no budget or date from other numbers', () => {
    expect(names(byId(19), 'budget', 'confirmed')).toEqual([]);
    expect(names(byId(19), 'deadline', 'unclear')).toEqual(['Deadline']);
    expect(quoted(byId(19)).some((f) => /₹50|9am|42|98450/.test(f.quote))).toBe(false);
  });
  it('#20 keeps positions exact after emoji, and doubt in its own sentence', () => {
    expect(seen(byId(20), 'deadline')).toEqual(['confirmed Deadline: Deadline: 2027-02-28']);
    expect(seen(byId(20), 'budget')).toEqual(['unclear Budget: Budget: €1,200 (approx)']);
    expect(names(byId(20), 'hosting', 'confirmed')).toEqual([]);
  });
});

describe('the new rules do not reach too far', () => {
  it('reads "do not forget" as a request', () => {
    for (const text of ['We need a website. Do not forget the contact form.', "We need a website. Don't skip the contact form.", 'We need a website. Never leave out the contact form.']) expect(seen(text, 'features')[0], text).toMatch(/^confirmed Contact form/);
    expect(names('We need a website with a gallery. Forget the gallery.', 'features', 'confirmed')).toEqual([]);
  });
  it('treats one amount written two ways as one budget', () => expect(names('We need a website. Budget is ₹30,000. Again, the budget is ₹30k.', 'budget')).toEqual(['Budget']));
  it('separates two different budgets, and confirms neither', () => {
    const text = 'We need a website. Budget ₹30,000. Our budget is ₹50,000.';
    expect(names(text, 'budget', 'confirmed')).toEqual([]);
    expect(names(text, 'budget')).toHaveLength(2);
    expect(analyse(text).brief.find((b) => b.id === 'budget')!.value).toBe('To be confirmed');
  });
  it('reads pages, not prices, as a page count', () => expect(seen("I'll pay ₹500 per page. We need 10 pages.", 'deliverables')).toEqual(['confirmed Number of pages: 10 pages']));
  it('keeps "From:" and "To:" in ordinary text', () => expect(names('We need a website. To: look modern.', 'design')).toEqual(['Style: modern']));
  it('still confirms a deadline for an event site', () => expect(names('Our event site must be live on 5 March 2027.', 'deadline', 'confirmed')).toEqual(['Deadline']));
  it('asks about each confirm request, and still confirms the next one', () => {
    expect(names('Please confirm hosting. We need a gallery.', 'hosting', 'unclear')).toEqual(['Hosting']);
    expect(names('Please confirm hosting. We need a gallery.', 'features', 'confirmed')).toEqual(['Photo gallery']);
  });
});

describe('hostile and very long input', () => {
  const fill = (unit: string, length = 20_000) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length);
  it.each(['asdf qwer zxcv', 'x!!! ??? ...', 'a🚀✨🎉', '1', '((((a', '"\'“”a', '<script>alert(1)</script>', 'a\u0000\u200b\ufeff', '\ud83d a', 'مرحبا نريد موقع', 'हमें वेबसाइट चाहिए'])('reads %j without failing', (text) => {
    const r = analyse(text);
    expect(r.slots).toHaveLength(12);
    expect(r.questions.length).toBeGreaterThan(0);
  });
  // Before the sentence limit, some of these took over 20 seconds.
  it.each(['on 5 March 2027 and ', '₹500 or ', 'hosting and domain ', 'photos, ', 'Home, ', '2 rounds of revisions, ', 'our wedding on 5 May 2027, ', 'draft (a) by 5 May 2027 ', '🚀✨ need a blog '])('reads 20,000 characters of %j quickly', (unit) => {
    const text = `x${fill(unit)}`;
    const started = performance.now();
    assertEvidence(text, analyse(text).findings);
    expect(performance.now() - started).toBeLessThan(4000);
  });
});
