import type { Impact } from '../engine/types';

/**
 * How much an unanswered question can move each part of a project, from 0 (no
 * effect) to 3 (large effect). These are the team's own judgement, written down
 * so that they can be read, challenged and changed. They are not measured data.
 *
 * Keys are `slot.kind`, then `slot`. The more specific key wins.
 */
export const IMPACT: Record<string, Impact> = {
  deliverables: { scope: 3, deadline: 3, cost: 3 },
  'deliverables.pages': { scope: 3, deadline: 2, cost: 3 },
  features: { scope: 3, deadline: 2, cost: 3 },
  // One tentative extra moves less than not knowing any feature at all.
  'features.feature': { scope: 2, deadline: 1, cost: 2 },
  'features.mention': { scope: 2, deadline: 1, cost: 2 },
  deadline: { scope: 2, deadline: 3, cost: 2 },
  budget: { scope: 2, deadline: 1, cost: 3 },
  content: { scope: 1, deadline: 3, cost: 2 },
  platform: { scope: 1, deadline: 2, cost: 2 },
  acceptance: { scope: 2, deadline: 2, cost: 1 },
  revisions: { scope: 0, deadline: 2, cost: 2 },
  design: { scope: 1, deadline: 1, cost: 1 },
  hosting: { scope: 0, deadline: 1, cost: 2 },
  responsibilities: { scope: 1, deadline: 1, cost: 0 },
  maintenance: { scope: 0, deadline: 0, cost: 2 },
  context: { scope: 2, deadline: 1, cost: 1 },
};

/** Work with nothing to host: these questions rarely matter for it. */
export const NOT_HOSTED = ['Logo', 'Business cards', 'Brochure', 'Flyer', 'Poster', 'Presentation', 'Video', 'Brand identity', 'Social media posts'];
export const HOSTED_ONLY = ['platform', 'hosting', 'maintenance'];
