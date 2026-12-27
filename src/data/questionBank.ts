import type { FindingSlot } from '../engine/types';

/** Asked when a decision, or one part of it, was never mentioned. */
export const MISSING_QUESTIONS: Record<string, string> = {
  'deadline.slot': 'What is the final project deadline?',
  'deliverables.slot': 'What exactly should be delivered, for example a website, an app or a design?',
  'deliverables.type': 'What are these pages for: a website, an app or something else?',
  'deliverables.pages': 'Which pages or screens are required?',
  'features.slot': 'What should users be able to do? Please list the must-have features.',
  'acceptance.slot': 'What are the acceptance criteria, and who gives the final approval?',
  'acceptance.criteria': 'What must be true for the work to be approved?',
  'design.slot': 'Do you have a design direction in mind, such as brand colours or two or three websites you like?',
  'content.slot': 'Who will provide the content and images, and by what date?',
  'content.text': 'Who will write the text?',
  'content.images': 'Who will supply the images?',
  'budget.slot': 'What is your budget, and is it fixed or a maximum?',
  'platform.slot': 'Is any particular platform or technology required?',
  'hosting.slot': 'Who will provide hosting and the domain?',
  'hosting.hosting': 'Who will arrange and pay for hosting?',
  'hosting.domain': 'Who will arrange and pay for the domain?',
  'revisions.slot': 'How many revision rounds are included?',
  'responsibilities.slot': 'Who is responsible for each part of the project, and who is our main contact?',
  'maintenance.slot': 'Who will maintain the project after launch?',
};

/** Asked about something the client did say. `{quotes}` is their own wording. */
export const UNCLEAR_QUESTIONS: Record<Exclude<FindingSlot, 'features'>, string> = {
  deadline: 'You mentioned {quotes}. What is the exact deadline, including day, month and year?',
  deliverables: 'You mentioned {quotes}. What exactly should be delivered?',
  acceptance: 'You mentioned {quotes}. What exactly must be true for the work to be approved, and who approves it?',
  design: 'You mentioned {quotes}. Could you share two or three examples that show what you mean?',
  content: 'You mentioned {quotes}. Who will provide the text and images, and by what date?',
  budget: 'You mentioned {quotes}. What is the exact amount and currency, and is it fixed or a maximum?',
  platform: 'You mentioned {quotes}. Which platform or technology should we use?',
  hosting: 'You mentioned {quotes}. Who will arrange and pay for hosting and the domain?',
  revisions: 'You mentioned {quotes}. How many revision rounds should be included?',
  responsibilities: 'You mentioned {quotes}. Who is responsible for this, and what does it cover?',
  maintenance: 'You mentioned {quotes}. Who will maintain the project after launch, and for how long?',
  context: 'You mentioned {quotes}. Could you explain what you need here?',
};

export const PAGES_UNCLEAR = 'You mentioned {quotes}. How many pages or screens are needed, and which ones?';
export const DEADLINE_YEAR = 'You mentioned {quotes}. Which year do you mean?';
export const FLEXIBLE_DATE = 'You mentioned {quotes}. Is this date fixed, or can it move?';
export const OTHER_DATE = 'You mentioned {quotes}. What is due on that date?';
/** Event dates beside a deadline: only the client can say which one counts. */
export const EVENT_DATE = 'You mentioned {quotes}. Is {deadline} the final delivery deadline, with the other date only for reference?';
export const EVENT_DATES = 'You mentioned {quotes}. Is {deadline} the final delivery deadline, with the other dates only for reference?';
export const FEATURE_UNCLEAR = 'You mentioned {quotes}. Is this required for the first version, and what should it do?';
