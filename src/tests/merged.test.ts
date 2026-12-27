import { describe, expect, it } from 'vitest';
import { analyse, type EvidenceFinding } from '../engine';

/** Made-up messages from the team's own cross-testing, not real client messages. */
const quoted = (text: string) => analyse(text).findings.filter((f): f is EvidenceFinding => f.status !== 'missing');
const of = (text: string, slot: string) => quoted(text).filter((f) => f.slot === slot);
const confirmed = (text: string) => quoted(text).filter((f) => f.status === 'confirmed').map((f) => f.name);
const deadlines = (text: string) => of(text, 'deadline').map((f) => [f.status, f.quote]);

describe('sneaker shop', () => {
  const text = 'heyy bro need a site for my sneaker resale thing, something cool n bold, nothing boring. budget 40-45k, can stretch to 0.5 lakh if its really good. also insta reels maybe?? need it b4 my drop on 20th feb';
  it('keeps both amounts, and settles neither', () => {
    const budget = of(text, 'budget');
    expect(budget.map((f) => f.status)).toEqual(['unclear', 'unclear']);
    expect(budget.map((f) => f.quote).join(' ')).toMatch(/40-45k.*0\.5 lakh/);
  });
  it('keeps the date open, because the year is not stated', () => {
    expect(deadlines(text)).toHaveLength(1);
    expect(deadlines(text)[0]![0]).toBe('unclear');
    expect(deadlines(text)[0]![1]).toContain('20th feb');
  });
});

describe('homestay in two phases', () => {
  const text = 'Hello, following up on our call. Phase 1 is a booking website for our Coorg homestay (rooms, rates, reviews). Phase 2, later, is a staff app. Phase 1 should be live by 10 March. Actually the investors visit on 2 March 2027 so it must be ready before that. Total budget is Rs 3.5 lakh for phase 1, and we have kept another 2 lakh for phase 2. My co-founder Farhan will approve the designs.';
  it('does not confirm a deadline that the client then moved', () => {
    expect(of(text, 'deadline').every((f) => f.status === 'unclear')).toBe(true);
    const quotes = deadlines(text).map((d) => d[1]).join(' | ');
    expect(quotes).toContain('10 March');
    expect(quotes).toContain('2 March 2027');
    expect(analyse(text).slots.find((s) => s.id === 'deadline')!.status).toBe('unclear');
  });
  it('keeps both budgets', () => {
    const quotes = of(text, 'budget').map((f) => f.quote).join(' | ');
    expect(quotes).toContain('3.5 lakh');
    expect(quotes).toContain('2 lakh');
  });
});

describe('pottery workshop', () => {
  const text = 'Need a landing page for my pottery workshop. I was thinking of online payment but let\'s drop that, people can pay at the door. Keep a sign up form and a map. Also no need for a gallery, my nephew will do photos. Two rounds of changes max. Go live 5 Feb 2027.';
  it('does not build what the client dropped, or paying in person', () => {
    expect(of(text, 'features').filter((f) => /pay/i.test(f.quote) && f.status === 'confirmed')).toEqual([]);
    expect(confirmed(text)).toContain('Registration form');
    expect(confirmed(text)).toContain('Not wanted: Photo gallery');
  });
  it('still confirms the full date', () => expect(deadlines(text)).toEqual([['confirmed', 'Go live 5 Feb 2027']]));
});

describe('replaced and dropped items', () => {
  it.each(['Need a website. Replace green theme with blue.', 'Need a website. Replace the green theme with blue.', 'Need a website. Change the colours from green to blue.'])('does not confirm the old colour: %s', (text) => {
    const design = of(text, 'design');
    expect(design.filter((f) => f.status === 'confirmed' && /green/i.test(f.quote))).toEqual([]);
    expect(design.some((f) => /blue/i.test(f.quote))).toBe(true);
  });
  it('confirms only the new theme', () => expect(of('Need a website. Replace our dark theme with a light theme.', 'design').map((f) => f.quote)).toEqual(['light theme']));
  it('reads short videos and labels', () => expect(confirmed('Need a teaser video, two reels and packaging labels.')).toEqual(expect.arrayContaining(['Video', 'Packaging or labels'])));
  it.each(['Add a click-to-call button.', 'We need a website with a click to call button.'])('reads a call button: %s', (text) => expect(confirmed(text)).toContain('Call button'));
  it.each(['Restaurant website. Customers can pay in cash.', 'Need a site. Guests can pay on arrival.', 'Need a site. Customers can pay in person.'])('does not turn paying in person into a feature: %s', (text) => expect(of(text, 'features')).toEqual([]));
  it('still reads paying on the site as a feature', () => expect(of('Need a site. Customers can pay online.', 'features').some((f) => f.status === 'confirmed')).toBe(true));
});

describe('long repeated text stays quick', () => {
  const fill = (unit: string, n: number) => (`x${unit.repeat(Math.ceil(n / unit.length))}`).slice(0, n);
  it.each(['₹500 or ', 'Budget 30k. ', 'before 15 January, ', 'and a blog ', 'a', '(', 'maybe '])('repeated %j', (unit) => {
    const started = performance.now();
    analyse(fill(unit, 50000));
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
