import type { SlotId, Status } from '../engine/types';

/**
 * SYNTHETIC test requests, written for this project to exercise the rules.
 * They are not real client messages and not user research.
 *
 * `confirmed` and `unclear` list finding names that must appear with exactly
 * that status. `slots` lists expected decision statuses.
 */
export interface Sample {
  id: string;
  text: string;
  confirmed: string[];
  unclear: string[];
  slots: Partial<Record<SlotId, Status>>;
}

export const SAMPLES: Sample[] = [
  {
    id: 'bakery (from the specification)',
    text: 'We run a bakery in Pune and need a modern website. Keep it simple and clean. It should show our menu and have a contact form. Online ordering if possible. Need it ASAP, definitely before 15 January. I will send photos later. Budget around 30k.',
    confirmed: ['Business', 'Website', 'Menu display', 'Contact form', 'Deadline'],
    unclear: ['Online ordering', 'Style: modern', 'Style: simple and clean', 'Urgency or timing', 'Content: photos', 'Budget'],
    slots: { deadline: 'confirmed', deliverables: 'unclear', features: 'confirmed', design: 'unclear', content: 'unclear', budget: 'unclear', hosting: 'missing', revisions: 'missing', acceptance: 'missing', platform: 'missing', responsibilities: 'missing', maintenance: 'missing' },
  },
  {
    id: 'one vague line',
    text: 'Build a modern website quickly',
    confirmed: ['Website'],
    unclear: ['Style: modern', 'Urgency or timing'],
    slots: { deadline: 'unclear', features: 'missing', design: 'unclear', budget: 'missing', content: 'missing' },
  },
  {
    id: 'fully specified clinic site',
    text: 'We need a 6-page website for our dental clinic. Pages: Home, About, Services, Gallery, Blog and Contact.\nPatients must be able to book appointments online. Use WordPress. Our budget is fixed at ₹60,000. The deadline is 28 February 2027.\nWe will provide all text and photos by 20 January 2027. We already have a domain and hosting. Two rounds of revisions are included. My partner Asha will approve the final design. The work is accepted when all six pages load without errors on Chrome and Safari. You will handle the deployment. We will maintain the site ourselves after launch. Use navy and white colours.',
    confirmed: ['Website', 'Number of pages', 'Named pages', 'Booking', 'WordPress', 'Budget', 'Deadline', 'Content: text, photos', 'Domain', 'Hosting', 'Revision rounds', 'Acceptance criteria', 'After-launch maintenance', 'Colours', 'Responsibility'],
    unclear: [],
    slots: { deadline: 'confirmed', deliverables: 'confirmed', features: 'confirmed', acceptance: 'confirmed', design: 'confirmed', content: 'confirmed', budget: 'confirmed', platform: 'confirmed', hosting: 'confirmed', revisions: 'confirmed', responsibilities: 'confirmed', maintenance: 'confirmed' },
  },
  {
    id: 'chat style with hedges',
    text: 'hey! need a site for my gym, maybe 5 pages? also a blog would be nice\nlogin for members is a must\nbudget tbd',
    confirmed: ['Website', 'User accounts and login'],
    unclear: ['Number of pages', 'Blog', 'Budget'],
    slots: { deadline: 'missing', budget: 'unclear' },
  },
  {
    id: 'mobile app with lists',
    text: 'We want a mobile app for Android and iOS.\n\nMust have:\n- user registration\n- push notifications\n- order tracking\n\nNice to have:\n- dark mode\n- live chat\n\nLaunch by 1 March 2027.',
    confirmed: ['Mobile app', 'User accounts and login', 'Notifications and reminders', 'Order tracking', 'Android', 'iOS', 'Deadline'],
    unclear: ['Dark mode', 'Live chat'],
    slots: { deadline: 'confirmed', platform: 'confirmed', features: 'confirmed', deliverables: 'unclear' },
  },
  {
    id: 'logo only',
    text: 'I need a logo for my cafe. Something elegant, in green and gold. $150 max. Please send 3 options by Friday.',
    confirmed: ['Logo', 'Colours', 'Budget'],
    unclear: ['Deadline', 'Style: elegant'],
    slots: { deadline: 'unclear', budget: 'confirmed', deliverables: 'confirmed' },
  },
  {
    id: 'background facts are not requirements',
    text: 'We already have a website with a booking system and our competitor has a mobile app. What we need is a brochure. Our professional photographers took lots of pictures last year.',
    confirmed: ['Brochure'],
    unclear: [],
    slots: { features: 'missing', design: 'missing', deadline: 'missing' },
  },
  {
    id: 'exclusions',
    text: "Please create an online store. We don't need a blog or live chat. Customers should pay online. No mobile app.",
    confirmed: ['E-commerce website', 'Online payments', 'Not wanted: Blog', 'Not wanted: Live chat', 'Not wanted: Mobile app'],
    unclear: [],
    slots: { features: 'confirmed' },
  },
  {
    id: 'alternatives',
    text: 'We are looking for a website or an app for our school, built on WordPress or Webflow. Budget is Rs. 40,000 to 50,000.',
    confirmed: [],
    unclear: ['Website', 'App', 'WordPress', 'Webflow', 'Budget'],
    slots: { deliverables: 'unclear', platform: 'unclear', budget: 'unclear' },
  },
  {
    id: 'conflicting dates',
    text: 'The website must be ready by 10 April 2027. Please deliver everything before 2 April 2027. It needs a search bar.',
    confirmed: ['Website', 'Search'],
    unclear: ['Deadline (by 10 April 2027)', 'Deadline (before 2 April 2027)'],
    slots: { deadline: 'unclear' },
  },
  {
    id: 'milestone and final date',
    text: 'First draft by 5 January 2027 and final launch on 20 January 2027. It is a landing page with a newsletter sign-up.',
    confirmed: ['Milestone date', 'Deadline', 'Landing page', 'Newsletter sign-up'],
    unclear: [],
    slots: { deadline: 'confirmed', deliverables: 'confirmed' },
  },
  {
    id: 'ambiguous numeric date',
    text: 'Create a portfolio website with an image gallery. Deadline: 03/04/2027. Budget: 500 dollars.',
    confirmed: ['Portfolio website', 'Photo gallery', 'Budget'],
    unclear: ['Deadline'],
    slots: { deadline: 'unclear', budget: 'confirmed' },
  },
  {
    id: 'custom capabilities',
    text: 'I need a web app. Farmers should be able to upload soil reports and compare crop prices. The system must calculate irrigation costs for each field.',
    confirmed: ['Web app', 'Calculate irrigation costs for each field'],
    unclear: [],
    slots: { features: 'confirmed', deliverables: 'unclear' },
  },
  {
    id: 'questions are not requirements',
    text: 'Can you build a website for our NGO? It should accept donations. Do we need a blog? How much would it cost?',
    confirmed: ['Website', 'Donations'],
    unclear: ['Blog', 'Budget'],
    slots: { budget: 'unclear' },
  },
  {
    id: 'false-positive words',
    text: 'We are a cleaning company. Build a website with an About page and a Contact page. The site should load quickly. Our clean energy partners are around the world. 24/7 support is part of our business.',
    confirmed: ['Website', 'Named pages'],
    unclear: [],
    slots: { deadline: 'missing', design: 'missing', budget: 'missing', maintenance: 'missing' },
  },
  {
    id: 'deferred content and split ownership',
    text: 'We need a website with a photo gallery. You will write the content. We will share the logo and pictures next week. We have a domain but need hosting.',
    confirmed: ['Website', 'Photo gallery', 'Content: content', 'Domain'],
    unclear: ['Content: logo, pictures', 'Hosting'],
    slots: { content: 'unclear', hosting: 'unclear', deadline: 'missing' },
  },
  {
    id: 'mixed clauses in one sentence',
    text: 'The website needs a contact form, a photo gallery and maybe a blog, but online payments are a must.',
    confirmed: ['Website', 'Contact form', 'Photo gallery', 'Online payments'],
    unclear: ['Blog'],
    slots: { features: 'confirmed' },
  },
  {
    id: 'design reference and curly quotes',
    text: 'Redesign our existing website. It should look like stripe.com: “modern” and clean. We’d like an FAQ. Support after launch for 3 months. Unlimited revisions.',
    confirmed: ['Website', 'Design reference', 'FAQ', 'After-launch maintenance', 'Revision rounds'],
    unclear: [],
    slots: { design: 'confirmed', maintenance: 'confirmed', revisions: 'confirmed' },
  },
  {
    id: 'emoji, bullets and non-English names',
    text: '🎉 Namaste! I run a café in Bengaluru ☕\n• website in English and Kannada\n• show our menu\n• WhatsApp button\n• budget ₹25,000 max\n• launch before 26 January 2027 🙏',
    confirmed: ['Business', 'Website', 'Multiple languages', 'Menu display', 'WhatsApp contact', 'Budget', 'Deadline'],
    unclear: [],
    slots: { deadline: 'confirmed', budget: 'confirmed', platform: 'missing' },
  },
  {
    id: 'nothing usable',
    text: 'Hi, hope you are well. Lovely to meet you at the conference on 3 March!',
    confirmed: [],
    unclear: [],
    slots: { deadline: 'missing', deliverables: 'missing', features: 'missing', budget: 'missing' },
  },
];
