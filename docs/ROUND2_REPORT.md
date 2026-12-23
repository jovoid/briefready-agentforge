# BriefReady

Round 2 report: The Build. CodeWarriors India 2026, Team AgentForge, 22 December 2026.

| | |
|---|---|
| Website | {{website}} |
| Source code | {{repository}} |

## 1. Project overview

BriefReady is a browser tool for freelancers and small teams. The user pastes one client message. BriefReady shows what the client confirmed, what is unclear and what is missing. It then drafts an editable brief, a deliverables checklist and a list of questions to send back.

Its rule is **no quote, no fact**. A point can be Confirmed only if the tool can show the exact words that support it.

The full workflow in this report is built and works. It runs entirely in the browser, with no login, server or AI service.

## 2. Problem statement

Clients often describe work in a short chat message or email. Such messages tend to leave out the page count, the features, who supplies the content, the deadline and what "done" means. Builders fill those gaps with their own assumptions, and the differences come out only after work has started.

In our Round 1 survey, 18 of 23 respondents (78.3%) said they receive instructions needing further explanation at least sometimes. Section 13 gives the results and their limits.

## 3. Proposed solution

BriefReady makes the gaps visible before work begins:

1. The user pastes the request. Its wording is never changed.
2. The engine splits the text into sentences and clauses and looks for project information.
3. Each point is labelled Confirmed, Unclear or Missing.
4. The brief and checklist are written from Confirmed points only. Gaps read "To be confirmed".
5. Each Unclear or Missing point becomes a question for the client.
6. The user edits and copies the results.

## 4. Implemented features

| Feature | What it does |
|---|---|
| Request input | Accepts multiline text, rejects empty input, and says when the results describe an earlier version of the text |
| Review tab | Shows a status for all twelve decisions, then each finding with its quotation, character positions and explanation. Findings can be filtered by status |
| Brief tab | Shows 14 standard sections, all editable. Milestones and items the client ruled out are added when present |
| Checklist tab | Items can be ticked, edited, added and removed |
| Questions tab | One editable question per gap, each marked Unclear or Missing |
| Copy | Copies the brief, checklist or questions and reports success or failure |
| Clear All and re-analysis | Clear All resets everything. Both ask first if edits would be lost |

## 5. Application screenshots

These were captured from the production build on 22 December 2026, using the example request from the project specification.

![Review tab: twelve decisions and the first findings with their evidence](screenshots/review.png)

![Brief tab: confirmed facts filled in, everything else To be confirmed](screenshots/brief.png)

![Checklist tab: one item ticked, one edited and one added](screenshots/checklist.png)

![Questions tab: one question for each gap](screenshots/questions.png)

## 6. Technology stack

| Layer | Technology |
|---|---|
| Interface | React 19 with JavaScript (JSX) |
| Analysis engine | TypeScript 7, strict mode |
| Build tool | Vite 8 |
| Styling and icons | Tailwind CSS 4, Lucide React |
| Tests | Vitest 5, and a browser script that drives installed Chrome or Edge |
| Hosting | Static files, configured for Vercel or Netlify |

## 7. Architecture

BriefReady is a single static page. The engine has one entry point, `analyse(text)`, which returns the findings, decision statuses, brief, checklist and questions. It contains no React code, and the interface contains no analysis rules.

| Part | Responsibility |
|---|---|
| `src/engine` | Segmentation, detection, classification and output generation |
| `src/data` | Word lists, decision slots and question wording, kept apart so they are easy to change |
| `src/state` | One reducer holding all application state, and the clipboard |
| `src/components` | The interface |

**Privacy.** The production page carries a content security policy that blocks every network connection. The browser itself therefore stops pasted text from being sent anywhere. User text is only displayed as plain text.

## 8. Analysis engine

**Positions.** Matching runs on a same-length copy of the text in which curly quotes and unusual spaces are made plain. Quotations are always cut from the original. Before results are returned, the engine checks that `text.slice(start, end) === quote` for every finding and stops if any check fails.

**Missing has no evidence.** In the TypeScript types, a Missing finding has no quotation or position fields, so none can be filled in by mistake.

**Hedges have a local reach.** "Maybe" or "if possible" affects its own clause, a neighbour it clearly attaches to, and bare list items joined to it. In "a contact form, a photo gallery and maybe a blog", only the blog is Unclear.

**Mentions are not requests.** The engine separates requests from background facts, refusals and questions. "We already have a booking system" and "Do we need a blog?" do not become confirmed features.

**Context decides vagueness.** The six groups of vague terms ignore other uses of the same words. "About page", "cleaning company" and "pages load quickly" are not flagged.

**Partly answered is Unclear.** If the client has a domain but does not mention hosting, the domain is Confirmed, hosting is Missing and the decision as a whole is Unclear.

**Doubt wins.** Two different deadlines, or an item both requested and ruled out, become Unclear.

## 9. Testing and results

All results are from 22 December 2026 on the production code.

| Check | Result |
|---|---|
| Vitest | {{tests}} tests passed, 0 failed |
| TypeScript check (`tsc --noEmit`) | No errors |
| Production build | Succeeded |
| End-to-end browser check | {{e2e}} checks passed |

**What the tests cover.** All 14 cases named in the specification, plus multiple dates, ambiguous dates and currencies, repeated phrases, promised content and false positives. One test builds 1,500 random mixtures of phrases and confirms that every quotation still matches.

**Sample set.** There are 20 sample requests with expected labels. They are synthetic: the bakery example comes from our specification and the rest were written for testing. None is a real client message.

**Browser check.** A script completes the judge's workflow with real mouse, keyboard and clipboard events: paste, analyse, check each quotation, edit all three outputs, copy them, clear and analyse again. It also checks five screen widths, keyboard tabs, control names and network activity.

**Bugs found by testing.** Trying new wording exposed errors that we fixed and now test for. For example, "Payment gateway is not needed" was first read as a confirmed feature.

**Not done.** No user has tested the prototype yet. We have not measured the Round 1 targets for time saved or gaps found.

## 10. Changes from the Round 1 proposal

| Round 1 | Round 2 |
|---|---|
| Example brief showed "Before 15 January 2027" | The year was not in the request, so the brief now says that it is not stated |
| Anything the engine cannot classify is shown as Unclear | This applies to text that looks like a request. Greetings and background sentences are left out |
| Sample set built from real or anonymised requests, starting in Round 2 | The current set is synthetic. Collecting real requests has not started |
| First user feedback in Round 2 | Not done yet |
| Not specified | Partly answered decisions count as Unclear, and refusals are recorded as "Not wanted" |

## 11. Known limitations

- The engine follows fixed rules. It can miss or misread unusual wording, so results need a human check.
- It supports English only.
- It does not know today's date, so it cannot say that a deadline has passed.
- Requirements outside its word lists may appear as "Other request" or be missed.
- Edits are lost when the page is refreshed.
- Accessibility was checked with automated tests only, not with screen-reader users.

## 12. Round 3 improvements

All three commitments are planned and not yet built.

| Improvement | Starting point |
|---|---|
| 1. Click-to-trace evidence: select a finding to highlight its phrase in the request | Positions are already stored and shown |
| 2. Impact-based question ranking: order questions by effect on scope, deadline and cost, and copy them as one message | Questions exist, in decision order |
| 3. Reliability testing and autosave: test 15 to 20 varied requests, fix failures, and keep edits after a refresh | 20 synthetic requests are in place. Real requests and autosave remain |

## 13. Research results and limitations

We ran a voluntary survey on 18 December 2026 and received 23 responses.

| Finding | Share |
|---|---|
| Receive instructions needing further explanation at least sometimes | 78.3% |
| Spend more than one hour resolving unclear requirements | 56.5% |
| Find deliverables difficult to understand | 73.9% |
| Find required features difficult to understand | 69.6% |
| Named uncertain deadlines as their biggest starting problem | 34.8% |
| Reported extra work and repeated revisions | 82.6% |
| Reported incorrect implementation | 65.2% |
| Had built something the client did not expect | 43.5% |

Average interest in the idea was 3.3 out of 5.

These results shaped the product: deadline, deliverables and core features are the three priority decisions.

**Limits.** The sample is small, voluntary and was collected in about two hours. It describes these respondents only and does not represent all freelancers or teams. Interest was measured before anyone could try the tool. Interviews, sample-request collection and prototype testing are planned and have not been done.

## 14. AI assistance disclosure

AI tools were used extensively in Round 2. Working from the team's Round 1 plan and Round 2 specification, they wrote the application code, tests and documentation, including this report, and ran the checks reported here. AI tools also helped with the survey analysis and the Round 1 proposal.

| Team member | Role |
|---|---|
| Mohammed Ali Farooq (Team Leader) | Project coordination and deployment |
| Mohamed Zahidulla | Research and testing |
| Kannappan Subramanian | Research and documentation |
| Joshua Jebaasir A | Building the website |

The finished product contains no AI. BriefReady makes no calls to any AI service. Its results come from the fixed rules described in Section 8.
