import type { SlotId, Status } from '../engine/types';

/**
 * Round 3 reliability set: 20 SYNTHETIC requests, made up for testing. They are
 * not real client messages. The labels were written from reading each request,
 * before the engine was changed to handle it.
 *
 * `never` lists names that must not be Confirmed: a false fact is the worst
 * mistake this tool can make.
 */
export interface Round3Sample {
  id: string;
  text: string;
  confirmed: string[];
  unclear: string[];
  never: string[];
  slots: Partial<Record<SlotId, Status>>;
}

export const ROUND3_SAMPLES: Round3Sample[] = [
  { id: 'gym app', text: 'Hey! I own a small gym in Kochi. Looking for a mobile app where members can book classes and pay their monthly fee. Android first, iOS later maybe. Launch by 1 March 2027. Budget is Rs 1,50,000 max. My brother will handle the app store account.',
    confirmed: ['Mobile app', 'Booking', 'Deadline', 'Budget', 'Android', 'Responsibility', 'Business'], unclear: ['iOS'], never: ['iOS', 'Website'], slots: { deadline: 'confirmed', budget: 'confirmed', hosting: 'missing' } },
  { id: 'NGO donation page', text: 'Dear team, our NGO needs a donation page added to our existing WordPress site. Donors must receive a receipt by email. We already have hosting with Bluehost. The director, Meera, will approve the final version. No deadline as such but sooner is better.',
    confirmed: ['Change to the existing website', 'Donations', 'Receive a receipt by email', 'Hosting', 'Who approves the work'], unclear: [], never: ['Website', 'Deadline'], slots: { acceptance: 'unclear', features: 'confirmed', budget: 'missing' } },
  { id: 'logo and cards in chat style', text: 'need logo + visiting card for my new cafe. colours green n gold. 2 options pls. 3 rounds of changes. can pay 5k. need by next friday',
    confirmed: ['Logo', 'Business cards', 'Colours', 'Revision rounds'], unclear: ['Deadline', 'Budget'], never: ['Deadline', 'Budget'], slots: { revisions: 'confirmed', design: 'confirmed' } },
  { id: 'sales dashboard', text: 'We want a sales dashboard that pulls data from our Excel sheets every night. It has to work on mobile. Only managers should be able to log in. Budget: $2,000 - $3,000. Deadline: 12/02/2027.',
    confirmed: ['Dashboard', 'Pulls data from our Excel sheets every night', 'Mobile-friendly layout', 'User accounts and login'], unclear: ['Budget', 'Deadline'], never: ['Budget', 'Deadline'], slots: { deadline: 'unclear', budget: 'unclear' } },
  { id: 'photographer portfolio with exclusions', text: "Portfolio site for a photographer. I don't want a blog or a shop. Just 4 pages: home, gallery, about, contact. I'll write the text myself and send images by 5 January 2027. Must look like apple.com.",
    confirmed: ['Portfolio website', 'Number of pages', 'Named pages', 'Design reference', 'Not wanted: Blog', 'Not wanted: Shop', 'Content: text', 'Content: images'], unclear: [], never: ['Blog', 'E-commerce website'], slots: { content: 'confirmed', deliverables: 'confirmed', deadline: 'missing' } },
  { id: 'soap shop with a domain but no hosting', text: 'Hi, can you make an online store like Amazon but for handmade soaps? Around 40 products. UPI and card payments. Customers should track orders. I have a domain but no hosting. Want to go live before Diwali.',
    confirmed: ['E-commerce website', 'Online payments', 'Order tracking', 'Domain'], unclear: ['Hosting', 'Deadline'], never: ['No hosting needed', 'Hosting', 'Deadline'], slots: { hosting: 'unclear', deadline: 'unclear' } },
  { id: 'school website', text: 'Our school wants a website with admissions form, fee payment, notice board, and photo gallery. Teachers should be able to upload notices themselves. Principal gives the approval. Should be ready in 6 weeks. After launch you maintain it for one year.',
    confirmed: ['Website', 'Admissions form', 'Online payments', 'Notice board', 'Photo gallery', 'Upload notices themselves', 'Who approves the work', 'After-launch maintenance'], unclear: ['Deadline'], never: ['Deadline'], slots: { acceptance: 'unclear', maintenance: 'confirmed' } },
  { id: 'explainer video', text: 'I need a 2 minute explainer video for our fintech product. Script is ready. Voice over in Hindi and English. Please deliver in MP4. Total budget 25000 rupees. Two revisions.',
    confirmed: ['Video', 'Budget', 'Revision rounds'], unclear: ['Other request'], never: ['Website'], slots: { budget: 'confirmed', revisions: 'confirmed', deadline: 'missing' } },
  { id: 'WhatsApp bot', text: 'Can u build a whatsapp bot for my restaurant? It should take orders and answer FAQs. cost? how long will it take?',
    confirmed: ['Chatbot', 'Online ordering', 'Business'], unclear: [], never: ['Deadline', 'Budget'], slots: { deliverables: 'confirmed', deadline: 'missing' } },
  { id: 'broken site', text: 'Our website is slow and broken on phones. Please fix it. Also change the logo. Asap.',
    confirmed: [], unclear: ['Reported problem', 'Urgency or timing', 'Other request', 'Other request 2'], never: ['Website', 'Logo', 'Mobile-friendly layout'], slots: { deadline: 'unclear', budget: 'missing' } },
  { id: 'webinar landing page', text: 'Landing page for a webinar on 20 January 2027. Registration form with name, email, phone. Send confirmation email. Use our brand colours (navy and orange). Copy is in the attached doc. Hosting on our own server. It is approved when the form saves to Google Sheets and Priya signs off.',
    confirmed: ['Landing page', 'Registration form', 'Email confirmations', 'Acceptance criteria', 'Brand guidelines'], unclear: [], never: ['User accounts and login', 'Deadline'], slots: { acceptance: 'confirmed', design: 'confirmed' } },
  { id: 'clinic with nothing set up', text: "We don't have hosting or a domain yet. We need a website for our clinic where patients can book appointments. The practice manager will sign off the final site.",
    confirmed: ['Website', 'Booking', 'Who approves the work'], unclear: ['Hosting', 'Domain'], never: ['No hosting needed', 'No domain needed', 'Hosting', 'Domain'], slots: { hosting: 'unclear' } },
  { id: 'explicit refusals', text: "Need a one-page website for a wedding on 14 February 2027. No hosting needed, we have our own. We don't need payments. Guests should be able to RSVP and see the map.",
    confirmed: ['Landing page', 'Map or location'], unclear: [], never: ['Online payments', 'User accounts and login'], slots: { features: 'confirmed', budget: 'missing' } },
  { id: 'event sign-up', text: 'We are organising a marathon and need a website with event registration, a countdown timer and sponsor logos. Runners must receive a QR code. Finish by 10 February 2027.',
    confirmed: ['Website', 'Event registration', 'Countdown timer', 'QR code', 'Deadline'], unclear: [], never: ['User accounts and login', 'Logo'], slots: { deadline: 'confirmed' } },
  { id: 'formal tender', text: 'Scope: design and development of a web portal for vendor management.\nRequirements:\n- vendor registration\n- document upload\n- monthly reports\nThe portal must be built with Django. Total cost must not exceed INR 4,00,000. Final delivery on 31 March 2027. The IT head has to approve the work.',
    confirmed: ['Web app', 'File upload', 'Reports', 'Django', 'Deadline', 'Budget', 'Who approves the work'], unclear: [], never: ['Website'], slots: { deadline: 'confirmed', platform: 'confirmed', budget: 'confirmed' } },
  { id: 'rambling email', text: 'Hello, hope you had a good weekend. My sister told me about you. She runs a yoga studio and last year someone made her a site but it was awful. Anyway, I would like a website for my tuition classes. Parents should see the timetable. I might add online tests later. Thanks!',
    confirmed: ['Website', 'See the timetable'], unclear: [], never: ['Booking', 'Deadline'], slots: { features: 'confirmed', deadline: 'missing', budget: 'missing' } },
  { id: 'changed mind', text: 'I need a website with a blog. Actually, no blog. A gallery instead. It should be ready by 5 March 2027, sorry I mean 15 March 2027.',
    confirmed: ['Website'], unclear: ['Blog'], never: ['Blog', 'Deadline'], slots: { deadline: 'unclear' } },
  { id: 'all lower case, no punctuation', text: 'hi i want an app for my tiffin business customers can order online and pay with upi delivery boys need live tracking budget 80000 rupees',
    confirmed: ['App', 'Online ordering', 'Budget'], unclear: [], never: ['Deadline', 'Website'], slots: { deliverables: 'unclear', budget: 'confirmed', deadline: 'missing' } },
  { id: 'internal tool', text: 'We need an internal tool to track leave requests. Employees can apply for leave and managers can approve requests. Export to Excel. No mobile app. We will host it ourselves. Not sure about the budget.',
    confirmed: ['Software system', 'Export', 'Not wanted: Mobile app'], unclear: ['Budget'], never: ['Mobile app', 'Who approves the work', 'Budget'], slots: { acceptance: 'missing', budget: 'unclear' } },
  { id: 'website rebuild', text: 'Please redesign our restaurant website. Keep the same logo. Remove the old booking page and replace the menu PDF with a proper menu. Go live on 1 February 2027. Budget is fixed at £1,200.',
    confirmed: ['Website', 'Existing look kept', 'Deadline', 'Budget'], unclear: [], never: ['Booking', 'Logo'], slots: { deadline: 'confirmed', budget: 'confirmed', design: 'confirmed' } },
];
