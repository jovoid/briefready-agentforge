import type { SlotId, VagueGroupId } from '../engine/types';

/**
 * Configurable word lists. Entries are regular-expression sources, matched
 * case-insensitively on word boundaries. Add a phrase here to teach the engine.
 */
export const VAGUE_TERMS: Record<Exclude<VagueGroupId, 'question'>, string[]> = {
  time: ['asap', 'a\\.s\\.a\\.p\\.?', 'as soon as possible', 'soon', 'quickly', 'quick', 'immediately', 'urgent(?:ly)?', 'flexible', 'fast', 'no rush', 'no hurry'],
  relativeDate: [
    '(?:by |before )?(?:the )?end of (?:the |this |next )?(?:day|week|month|quarter|year)',
    '(?:early |late |sometime )?(?:next|this|coming) (?:week|weekend|month|quarter|year|spring|summer|autumn|winter)',
    'in (?:a|an?other) (?:few|couple of) (?:days|weeks|months)',
    '(?:in|within) (?:a|one|two|three|four|five|six|\\d+)(?:(?: or |-| to )(?:two|three|four|five|six|\\d+))? (?:days?|weeks?|months?)',
    '(?:by |before )?tomorrow',
    '(?:next|nxt|this) wk',
  ],
  style: ['modern', 'clean', 'simple', 'nice', 'nice[- ]looking', 'professional', 'attractive', 'elegant', 'beautiful', 'sleek', 'trendy', 'minimal(?:ist)?', 'premium', 'eye[- ]catching', 'cool', 'fresh', 'stylish', 'fancy', 'user[- ]friendly', 'good[- ]looking', 'classy', 'futuristic', 'co[sz]y'],
  quantity: ['a few', 'some', 'several', 'around', 'about', 'lots(?: of)?', 'a lot of', 'approx(?:\\.|imately)?', 'roughly', 'many', 'a couple of', 'or so', '~'],
  hedge: [
    'maybe', 'may be', 'if possible', 'if (?:the )?budget (?:allows|permits)', "if there(?:'s| is) (?:time|budget)", 'if time (?:allows|permits)', 'if (?:it is |its |it\'s )?feasible', 'if you can', 'if we can', 'if needed', 'if required', 'perhaps', 'probably', 'possibly', 'potentially',
    '(?:it )?would be (?:nice|great|good|cool|lovely)(?: to have)?', 'nice[- ]to[- ]have', 'good to have', 'ideally', 'hopefully', 'preferably', 'might(?: want| need| like)?', 'optional(?:ly)?', "(?:we(?:'re| are)|i(?:'m| am)) not sure(?: if| about| whether| what| when| who| how)?", 'not sure(?: if| about| whether| what| when| who| how)?', "(?:don't|do not) know", 'thinking (?:of|about)', 'considering', 'could also', 'or something', 'something like', 'kind of', 'sort of', 'eventually', 'in (?:the )?future', 'phase (?:2|two)', 'at some point', 'open to', 'we\'ll see',
  ],
  deferred: [
    "(?:will|'ll) (?:send|share|provide|give|confirm|decide|tell|let you know)[^.,;!?\\n]{0,40}?\\b(?:later|soon)",
    'to be (?:decided|confirmed|discussed|finali[sz]ed|determined|announced)', 'tbd', 'tbc', 'tba', "(?:not|haven't|hasn't|have not) (?:yet )?(?:been )?(?:decided|finali[sz]ed|confirmed)(?: yet)?", 'undecided', '(?<!no )(?<!sooner or )later(?! than)', "(?:we|i)(?:'ll| will) (?:decide|discuss|figure (?:it|this|that) out)",
    '(?:still )?(?:figuring|working)(?: (?:it|this|that))? out', 'still deciding', 'yet to (?:decide|confirm|finali[sz]e)',
  ],
};

export const VAGUE_REASONS: Record<VagueGroupId, string> = {
  time: 'gives no date or duration',
  relativeDate: 'is relative, so there is no exact date',
  style: 'has no measurable meaning without a reference',
  quantity: 'gives no exact number',
  hedge: 'makes this tentative, not a firm requirement',
  deferred: 'postpones the detail, with no date given',
  question: 'is asked as a question, not stated as a requirement',
};

export interface SlotDefinition {
  id: SlotId;
  label: string;
  tier: 1 | 2;
  missing: string;
}

export const DECISION_SLOTS: SlotDefinition[] = [
  { id: 'deadline', label: 'Deadline', tier: 1, missing: 'No final date is mentioned.' },
  { id: 'deliverables', label: 'Deliverables, pages and screens', tier: 1, missing: 'The request does not say what has to be delivered.' },
  { id: 'features', label: 'Core features', tier: 1, missing: 'No feature is mentioned.' },
  { id: 'acceptance', label: 'Acceptance and approval', tier: 2, missing: 'Nothing says when the work counts as finished, or who approves it.' },
  { id: 'design', label: 'Design direction', tier: 2, missing: 'No design preference or reference is mentioned.' },
  { id: 'content', label: 'Content provider', tier: 2, missing: 'Nothing says who supplies the text and images.' },
  { id: 'budget', label: 'Budget', tier: 2, missing: 'No budget is mentioned.' },
  { id: 'platform', label: 'Platform and technology', tier: 2, missing: 'No platform or technology is mentioned.' },
  { id: 'hosting', label: 'Hosting and domain', tier: 2, missing: 'Hosting and domain are not mentioned.' },
  { id: 'revisions', label: 'Revisions', tier: 2, missing: 'No number of revision rounds is mentioned.' },
  { id: 'responsibilities', label: 'Responsibilities', tier: 2, missing: 'Nothing says who is responsible for each part.' },
  { id: 'maintenance', label: 'After-launch maintenance', tier: 2, missing: 'Support after launch is not mentioned.' },
];

export interface TermDefinition {
  name: string;
  pattern: string;
  /** Deliverables only: has pages or screens that need counting. */
  paged?: boolean;
  /** Skip when the client calls it "our/the ...": they own one already. */
  skipIfOwned?: boolean;
}

/** Order matters: more specific entries come first and win overlaps. */
export const DELIVERABLES: TermDefinition[] = [
  { name: 'Landing page', pattern: '(?:landing page|one[- ]page(?:r)?(?: web ?site)?|single[- ]page(?: web ?site)?|(?:fundrais(?:er|ing)|campaign|coming[- ]soon|sales) page)s?' },
  { name: 'E-commerce website', pattern: "(?:e-?commerce|online shopping) (?:web ?site|site|store|platform|portal)|(?:online|web|shopify|woocommerce) (?:store|shop|site)|shopping (?:web ?site|site)", paged: true },
  { name: 'Portfolio website', pattern: 'portfolio (?:web ?)?site', paged: true },
  { name: 'Web app', pattern: 'web(?:[- ]based)? ?app(?:lication)?s?|web portal|(?:customer|client|student|employee) portal', paged: true },
  { name: 'Mobile app', pattern: '(?:mobile|android|ios|iphone|phone)(?:(?: and |/| & )(?:android|ios|iphone))? app(?:lication)?s?|(?:android|ios)(?:(?: and |/| & )(?:android|ios))?(?: [\\w-]+){1,2} apps?', paged: true },
  { name: 'Website', pattern: "web ?sites?(?! (?:hosting|traffic|maintenance|content|visitors|budget|costs?))|web ?pages?|micro-?sites?|(?<!on[- ])(?<!construction )(?<!job )(?<!these )(?<!those )(?<!other )sites?(?! (?:visit|map|engineer|plan|manager))", paged: true },
  { name: 'App', pattern: '(?<!whats)app(?! (?:store|notification))s?', paged: true },
  { name: 'Web portal', pattern: 'portal', paged: true },
  { name: 'Online platform', pattern: '(?:e-?learning|online|learning|web|digital|trading) platform|marketplace', paged: true },
  { name: 'Software system', pattern: '(?:crm|erp|pos|software)(?: (?:system|tool|application))?|(?:management|billing|ticketing|invoic(?:es?|ing)) system|internal tool', paged: true },
  { name: 'Social media posts', pattern: '(?:social media|instagram|facebook) (?:posts?|creatives?|graphics|banners?|(?:highlight )?covers?)' },
  { name: 'Brand identity', pattern: '(?:brand(?:ing)? identity|branding(?! guidelines)|(?<!our )(?<!the )(?<!existing )brand kit)' },
  { name: 'Logo', pattern: '(?<!sponsor )(?<!sponsors )(?<!partner )(?<!client )(?<!customer )(?<!clients )logo(?:s| design)?(?! (?:section|wall|strip))', skipIfOwned: true },
  { name: 'Business cards', pattern: '(?:business|visiting) cards?', skipIfOwned: true },
  { name: 'Packaging or labels', pattern: '(?:packaging|label) designs?|(?:packaging|product) labels?', skipIfOwned: true },
  { name: 'Letterhead', pattern: 'letter ?heads?', skipIfOwned: true },
  { name: 'Brochure', pattern: 'brochures?', skipIfOwned: true },
  { name: 'Flyer', pattern: 'fl[iy]ers?|leaflets?|pamphlets?', skipIfOwned: true },
  { name: 'Poster', pattern: 'posters?', skipIfOwned: true },
  { name: 'Presentation', pattern: '(?:powerpoint |ppt )?presentation|pitch deck|slide deck', skipIfOwned: true },
  { name: 'Video', pattern: '(?:teaser|promo(?:tional)?|explainer|marketing|product|short|animated|corporate) videos?|(?:short |insta(?:gram)? )?reels', skipIfOwned: true },
  { name: 'UI/UX design', pattern: '(?:ui ?/ ?ux|ui|ux|figma) designs?|wireframes?' },
  { name: 'Browser extension', pattern: '(?:browser|chrome) extension' },
  { name: 'API', pattern: '(?:rest )?api(?! key)' },
];

const VIEW = '(?:show(?:ing|s)?|display(?:ing|s)?|see|view|browse|have|include|including|with|list(?:ing)?)';
const OBJ = '(?: (?:our|the|my|their|all|a|an|full|complete|digital|online|of|food|daily|latest|\\d[\\d,]*))*';

export const FEATURES: TermDefinition[] = [
  { name: 'Contact form', pattern: '(?:contact(?:[- ]us)?|enquiry|inquiry) form' },
  { name: 'Lead form', pattern: 'lead(?:[- ](?:capture|generation|gen))? form' },
  { name: 'Feedback form', pattern: 'feedback form' },
  { name: 'Application form', pattern: 'application form' },
  { name: 'Admissions form', pattern: '(?:online )?admissions? form' },
  { name: 'Event registration', pattern: '(?:event|webinar|workshop|tournament|conference|race|camp|volunteer|attendee|guest|course) (?:registration|sign[- ]?up)(?: form)?' },
  // A form that collects details is not a user account with a password.
  { name: 'Registration form', pattern: '(?:\\w+ )?(?:registration|sign[- ]?up) form' },
  { name: 'Quote request form', pattern: '(?:quote|quotation)(?: request)? form' },
  { name: 'Order tracking', pattern: '(?:order|delivery|shipment) tracking|track(?:ing)?(?: (?:their|an?|the))? (?:orders?|deliver(?:y|ies)|shipments?)' },
  { name: 'Online ordering', pattern: '(?:online|food|takeaway) order(?:s|ing)|order(?:ing)?(?: \\w+)? online|place(?: an?)? orders?|take orders' },
  { name: 'RSVP', pattern: 'rsvp(?: form)?' },
  { name: 'Online payments', pattern: '(?:online|card|upi|secure) payments?|payment (?:gateway|integration|option|system)s?|fees? payments?|pay online|accept payments?|razorpay|stripe|paypal' },
  { name: 'Booking', pattern: '(?:(?:online|table|appointment|room|class|ticket) )?(?:booking|reservation)s?(?: (?:system|form|page|calendar))?|(?:appointment|class) scheduling|(?:book|reserve|schedule)(?: \\w+)? (?:appointments?|tables?|rooms?|class(?:es)?|slots?|tickets?|sessions?|visits?|online)' },
  { name: 'User accounts and login', pattern: 'log[- ]?in|sign[- ]?in|sign[- ]?up|user accounts?|(?:user|member|customer|account) registration|user auth(?:entication)?' },
  { name: 'Registration', pattern: '(?:\\w+ )?registration(?! (?:micro-?site|site|website|fees?|number|certificate|desk))' },
  { name: 'User profiles', pattern: '(?:user|member|customer) profiles?' },
  { name: 'Abandoned cart emails', pattern: 'abandoned[- ]cart (?:emails?|reminders?|recovery)' },
  { name: 'Shopping cart', pattern: '(?:shopping )?(?:cart|basket)(?: page)?' },
  { name: 'Checkout', pattern: 'checkout' },
  { name: 'Wishlist', pattern: 'wish ?list' },
  { name: 'Product catalogue', pattern: 'product (?:catalogu?e?|listings?|list|display|gallery)|' + VIEW + OBJ + ' (?:products|catalogu?e)' },
  { name: 'Services display', pattern: VIEW + OBJ + ' services' },
  { name: 'Menu display', pattern: VIEW + OBJ + ' menu(?! (?:bar|button))|(?:food|digital|online) menu(?! (?:bar|button))' },
  { name: 'Price list', pattern: 'price list|pricing (?:table|section)|' + VIEW + OBJ + ' prices' },
  { name: 'Photo gallery', pattern: '(?:photo|image|picture|project|video)? ?gallery|' + VIEW + OBJ + ' (?:photos|pictures|portfolio|past work)' },
  { name: 'Reviews and testimonials', pattern: '(?:customer |client |product )?(?:testimonials|reviews|ratings)' },
  { name: 'Blog', pattern: 'blog(?: section)?' },
  { name: 'FAQ', pattern: "faqs?" },
  { name: 'Newsletter sign-up', pattern: 'newsletter(?: (?:sign[- ]?up|subscription))?' },
  { name: 'Live chat', pattern: '(?:live|in-app|real[- ]time|group) chat|chat (?:support|feature|box|widget|option|function)|(?<=\\ba )chat(?! with)' },
  { name: 'Chatbot', pattern: '(?:(?:whats ?app|telegram|messenger|discord|ai) )?chat ?bots?|(?:whats ?app|telegram|messenger|discord|ai) bots?' },
  { name: 'Notice board', pattern: 'notice ?boards?' },
  { name: 'Countdown timer', pattern: 'countdown(?: timer| clock)?' },
  { name: 'Call button', pattern: '(?:click|tap)[- ]to[- ]call(?: (?:button|link|icon))?|call(?: now| us)? button' },
  { name: 'WhatsApp contact', pattern: 'whats ?app (?:button|chat|integration|link|icon|ordering)' },
  { name: 'Social media links', pattern: 'social media (?:links?|icons?|integration|feeds?)|links? to(?: our)? (?:instagram|facebook|social)|instagram feed' },
  { name: 'Map or location', pattern: 'google maps?|(?:location |store )?map|store locator|(?:our )?location (?:page|section)' },
  { name: 'Opening hours', pattern: '(?:opening|business|working) (?:hours|times)' },
  { name: 'Search', pattern: '(?<!in )search(?! (?:engine|results))(?: (?:bar|function(?:ality)?|feature|box|option))?' },
  { name: 'Filters', pattern: '(?:\\w+ )?filters|filter(?:ing)? (?:by|option|products)' },
  { name: 'Admin panel', pattern: 'admin (?:panel|dashboard|area|section|login)|back ?office|content management(?: system)?|cms' },
  { name: 'Dashboard', pattern: '(?:\\w+ )?dashboard' },
  { name: 'Analytics', pattern: '(?:google )?analytics' },
  { name: 'Reports', pattern: '(?:generate |sales |monthly |weekly |daily )reports?' },
  { name: 'Email confirmations', pattern: '(?:email confirmations?|confirmation emails?)' },
  { name: 'Notifications and reminders', pattern: '(?:push |email |sms |app )?(?:notifications?|reminders?|alerts)' },
  { name: 'Multiple languages', pattern: 'multi-?lingual|bilingual|multi(?:ple)?[- ]languages?|(?:in )?(?:both )?(?:english|hindi|kannada|tamil|telugu|marathi|urdu|spanish|french|arabic)(?:,| and| &) (?:english|hindi|kannada|tamil|telugu|marathi|urdu|spanish|french|arabic)' },
  { name: 'Mobile-friendly layout', pattern: 'mobile[- ](?:friendly|responsive)|responsive(?: (?:design|layout))?|works?(?: well)? on (?:mobiles?|phones?)' },
  { name: 'Search engine optimisation', pattern: 'seo|search engine optimi[sz]ation' },
  { name: 'Inventory management', pattern: '(?:inventory|stock)(?: (?:management|tracking))?' },
  { name: 'Invoicing', pattern: 'invoic(?:es?|ing)' },
  { name: 'Discount codes', pattern: '(?:discount|coupon|promo) codes?|coupons' },
  { name: 'File upload', pattern: '(?:file|document|image|photo) uploads?|upload(?:ing)? (?:files?|documents?|photos?|images?|resumes?)' },
  { name: 'File download', pattern: 'downloadable (?:\\w+ )?(?:pdf|resume|cv|brochure|catalogu?e|menu|files?|forms?|guide)(?: (?:resume|cv|brochure|catalogu?e|menu|guide))?' },
  { name: 'Export', pattern: 'export(?:ed|ing)?(?: \\w+)? (?:to|as) (?:pdf|excel|csv)|(?:pdf|excel|csv) export' },
  { name: 'Donations', pattern: '(?:online )?donations?' },
  { name: 'Attendance', pattern: 'attendance(?: tracking)?' },
  { name: 'Event calendar', pattern: '(?:event )?calendar' },
  { name: 'QR code', pattern: 'qr codes?' },
  { name: 'Dark mode', pattern: 'dark mode' },
  { name: 'Offline use', pattern: '(?:offline (?:mode|use|access|support)|works? offline)' },
  { name: 'Animations', pattern: 'animations?' },
];

/** When nothing else is requested, these are the deliverable, not a feature. */
export const PROMOTABLE_FEATURES = ['Dashboard', 'Admin panel', 'Chatbot', 'Blog', 'Booking', 'Inventory management'];

export const PLATFORMS: TermDefinition[] = [
  ...['WordPress', 'Shopify', 'WooCommerce', 'Webflow', 'Wix', 'Squarespace', 'Magento', 'Framer', 'Drupal', 'Joomla', 'Flutter', 'React Native', 'Next\\.?js', 'Node(?:\\.?js)?', 'Angular', 'Vue(?:\\.?js)?', 'Laravel', 'PHP', 'Django', 'Python', 'Firebase', 'Bootstrap', 'Tailwind', 'Figma', 'Canva', 'Kotlin', 'Android', 'iOS', 'iPhone', 'Windows'].map(
    (pattern) => ({ name: pattern.replace(/\(\?:.*?\)\?|\\|\?/g, ''), pattern }),
  ),
  { name: 'HTML/CSS', pattern: 'html(?:5)?(?: ?(?:/|and|&|,) ?css(?:3)?)?' },
];

export const PAGE_NAMES = ['home', 'homepage', 'about(?: us)?', 'contact(?: us)?', 'services?', 'products?', 'menu', 'gallery', 'portfolio', 'projects', 'pricing', 'blog', 'news', 'events?', 'faqs?', 'team', 'careers', 'testimonials', 'shop', 'cart', 'checkout', 'login', 'profile', 'settings', 'courses', 'rooms', 'booking', 'privacy(?: policy)?', 'terms(?: and conditions)?'];

/** Verbs that make "users should be able to ..." a concrete capability. */
export const ACTION_VERBS = ['access', 'add', 'answer', 'approve', 'ask', 'change', 'choose', 'collect', 'comment', 'complete', 'connect', 'contact', 'earn', 'email', 'enter', 'get', 'listen', 'read', 'receive', 'reject', 'report', 'review', 'send', 'sign', 'take', 'write', 'apply', 'assign', 'book', 'browse', 'buy', 'calculate', 'cancel', 'chat', 'check', 'compare', 'convert', 'create', 'delete', 'display', 'donate', 'download', 'edit', 'enrol', 'enroll', 'export', 'filter', 'find', 'follow', 'generate', 'import', 'invite', 'join', 'leave', 'list', 'log', 'manage', 'mark', 'message', 'notify', 'order', 'pay', 'play', 'post', 'print', 'pull', 'fetch', 'rate', 'record', 'register', 'remind', 'rent', 'request', 'reschedule', 'reserve', 'save', 'scan', 'schedule', 'search', 'see', 'select', 'sell', 'share', 'show', 'sort', 'store', 'submit', 'subscribe', 'sync', 'track', 'update', 'upload', 'view', 'vote', 'watch'];
