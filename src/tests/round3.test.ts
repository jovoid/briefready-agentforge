import { describe, expect, it } from 'vitest';
import { analyse, briefToText, checklistToText } from '../engine';
import { ROUND3_SAMPLES } from './round3Samples';

describe('Round 3 reliability set', () => {
  it('has 20 requests', () => expect(ROUND3_SAMPLES).toHaveLength(20));

  describe.each(ROUND3_SAMPLES)('$id', ({ text, confirmed, unclear, never, slots }) => {
    const r = analyse(text);
    const named = (status: string) => r.findings.filter((f) => f.status === status).map((f) => f.name);

    it('confirms nothing the client did not say', () => {
      for (const name of never) expect(named('confirmed')).not.toContain(name);
    });
    it('finds what the client did say', () => {
      expect(named('confirmed')).toEqual(expect.arrayContaining(confirmed));
      expect(named('unclear')).toEqual(expect.arrayContaining(unclear));
    });
    it('gives the expected decision statuses', () => {
      expect(Object.fromEntries(Object.keys(slots).map((id) => [id, r.slots.find((s) => s.id === id)!.status]))).toEqual(slots);
    });
    it('quotes exactly, and copies without gaps', () => {
      for (const f of r.findings) if (f.status !== 'missing') expect(text.slice(f.start, f.end)).toBe(f.quote);
      expect(`${briefToText(r.brief)}${checklistToText(r.checklist)}`).not.toMatch(/undefined|null|NaN/);
    });
  });
});
