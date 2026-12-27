# BriefReady

Round 3 final product report. CodeWarriors India 2026, Team AgentForge, 27 December 2026.

| | |
|---|---|
| Website | {{website}} |
| Source code | {{repository}} |

## 1. The product

BriefReady helps freelancers and small teams who receive vague client messages. Paste one message and it shows what the client confirmed, what is unclear and what is missing. It then gives you ranked questions to send back, an editable brief and a checklist.

Its rule is **no quote, no fact**. A point can be Confirmed only if the tool can show the client's exact words.

It runs entirely in the browser, with no login, server or AI service.

**Try it in one minute**

1. Open the website and choose **Try an example**, or paste a message and choose **Analyse**.
2. Select any finding to see its exact words highlighted in the request.
3. Open **Questions**, untick any you do not need, and choose **Copy as one message**.
4. Refresh the page. Your work is still there.

## 2. The three improvements we named at Round 2

| Improvement promised | Result |
|---|---|
| 1. Click-to-trace evidence | Delivered |
| 2. Impact-based question ranking, copied as one message | Delivered |
| 3. Reliability testing and autosave | Delivered, except that the test requests are made up, not real |

**1. Click-to-trace evidence.** Selecting a finding highlights its exact phrase inside the request and scrolls to it. Green marks Confirmed and amber marks Unclear. On a phone, a button returns to the finding. If the request has been edited since the analysis, tracing is switched off until it is analysed again, so a highlight can never point at the wrong words. Escape or the close button removes it.

![Click-to-trace: the selected finding is highlighted in the client's own words](screenshots/round3/trace.png)

**2. Impact-based question ranking.** Every question has a score from 0 to 3 for its effect on scope, deadline and cost. Questions are ordered by the total and show High, Medium or Low impact with the reason. One button copies the chosen questions as a single, polite message, which can be previewed first. The tab also states how the questions account for every Unclear and Missing point. The scores are our own judgement, kept in one readable file. They are not measured data.

![Ranked questions, each with its impact and the reason](screenshots/round3/questions.png)

**3. Reliability testing and autosave.** We wrote 20 new, varied requests and labelled the correct answers before changing the engine. Section 6 gives the results. The request, results, edits, ticks and open tab now survive a refresh. Clear All deletes the saved copy.

**What we did not do.** Our Round 2 report said that collecting real client requests remained. We did not collect any, because clients' messages were private. All test requests are made up, so our results do not show how the tool performs on real client messages. This is the first item on our roadmap.

## 3. Other work completed after Round 2

| Change | Why |
|---|---|
| False "Confirmed" facts corrected | "I have a domain but no hosting" was read as "No hosting needed" |
| Approvals, refusals and more features recognised | For example "Principal gives the approval" and "I don't want a blog or a shop" |
| Changes to an existing site recognised | They were listed as a whole new website |
| Warning for text in another script, Hindi typed with English letters, or text that is not a request | Before, it showed twelve Missing results with no explanation |
| Deadlines without a year are Unclear, and the year is asked | "Before 15 January" was Confirmed although the year was never stated |
| Most dates the client takes back are no longer Confirmed | "Live by 10 March. Actually make that 2 March" kept the first date |
| Every date and amount is kept, and conflicts are shown | With two dates or two budgets, only one was listed |
| A decision with any open point is Unclear | Features showed Confirmed beside "maybe a blog" |
| The three priority decisions stand apart, and so do pending checklist items | Shows what to settle first, and what is not agreed yet |
| Protection against double-clicks | A double-click on Remove deleted two items |
| Limit of 50,000 characters, with a clear message | In our test, 50,000 characters took less than one second to analyse on a laptop |
| Undo for a removed checklist item | Prevents accidental loss |
| Next-step buttons, and an example that runs in one click | The main journey needs no explanation |
| Recovery screen for unexpected errors | Replaces a blank page |
| Warnings when the browser blocks saving, or another tab is open | The user is told about most risks to their work. With two tabs open, the tab that saves last may not show the warning |

## 4. Complete feature list

| Area | Features |
|---|---|
| Request | Paste or type; one-click example; character count; messages for empty, too long, unreadable and changed text |
| Review | Status for twelve project decisions; findings with quotation, position and explanation; filter by status; click-to-trace |
| Questions | Cover every Unclear and Missing point, with the count shown; ranked by impact with a reason; edit; include or leave out; preview; copy as one message |
| Brief | 14 standard sections written from Confirmed findings only; milestones and refusals when present; edit; copy |
| Checklist | Tick, edit, add, remove, undo; pending items listed apart until marked agreed; copy |
| Saving | Automatic in this browser; restored after a refresh; removed by Clear All |
| Safety | Asks before replacing or clearing edits; reports failed copies and failed saving |
| Privacy | The browser blocks every network connection after the page loads |
| Access | Keyboard use; labelled controls; layouts from 320 to 1360 pixels wide |

![Review: twelve decisions and the findings with their evidence](screenshots/round3/review.png)

## 5. Technical architecture and implementation

BriefReady is a single static page. The analysis engine contains no interface code, and the interface contains no analysis rules.

| Part | Responsibility |
|---|---|
| `src/engine` | Splits text, detects points, classifies them and writes the outputs. One entry point: `analyse(text)` |
| `src/data` | Word lists, question wording and impact scores, kept apart so they are easy to change |
| `src/state` | One reducer for all application state, autosave and the clipboard |
| `src/components` | The React interface |

**How a request is analysed**

1. The text is split into sentences and clauses with exact character positions.
2. Extractors look for deadlines, scope, budget, design, content, hosting and other decisions.
3. Each match is read in context as a request, a doubt, a refusal, a question or background.
4. Every quotation is checked against the original text. If one does not match, the analysis stops.
5. The brief and checklist are written from Confirmed findings only. Questions cover every Unclear and Missing point: related points share one question, and a point already settled by a stated date needs none.

**Tracing.** An identical, invisible copy of the text sits behind the input box and carries the highlight. The text stays editable and is never changed.

**Autosave.** The request, the text that was analysed, the brief, checklist and questions, and the open tab are stored in the browser. Findings are not stored. They are worked out again on loading, so restored evidence passes the same check as new evidence. Damaged data gives a clean start.

**Hardest problem solved.** The same words can mean opposite things. "No hosting needed" is a refusal, but "we have no hosting yet" is a gap. "Live by 10 March, actually make that 2 March" takes back its own date. Searching for keywords gets these wrong, and a wrong fact in a brief is worse than a missing one. We solved it by keeping the exact position of every sentence and clause, and reading each match in its context before giving it a status. When the wording leaves doubt, the point is marked Unclear and becomes a question. The wrong results we fixed have tests, so they cannot return unnoticed.

**Technology.** React 19, TypeScript 7 for the engine, Vite 8, Tailwind CSS 4, Vitest 5. Hosted on Vercel.

## 6. Testing

| Check | Result on 27 December 2026 |
|---|---|
| Unit, engine and state tests | {{tests}} passed, 0 failed |
| TypeScript check | No errors |
| Production build | Succeeded |
| Browser check of the whole journey | {{e2e}} passed, on {{checkedOn}} |

**The 20 new requests.** They include an app, a tender, a video, chat messages without punctuation, refusals and changes of mind. The Round 2 engine gave at least one wrong answer for 12 of the 20. After the fixes, all 20 give the expected answers.

**A second batch.** To check that the fixes were not tuned only to those 20, we tried more made-up messages. Several still produced a false Confirmed fact. For example, "remove the blog" was read as a request for a blog. We fixed these, and 13 checks from this batch are now permanent tests. This shows that new wording can still cause mistakes.

**Testing by a second team member.** A team member tested the live website on desktop and mobile with new made-up messages, and wrote 20 stress requests without looking at the engine's word lists. This exposed lost budget amounts such as "₹1.2L", missing event dates, and "replace the green theme" being Confirmed as green. The errors we reproduced were fixed. The 20 stress requests and four of the new messages, including a repeated text that froze an earlier version, are now permanent tests. A second review found that a corrected date could stay Confirmed, and this was fixed too.

**What the browser check covers.** It uses real mouse, keyboard and clipboard events for the main journey, every highlight, refreshing, repeated clicks and double-clicks, damaged and blocked storage, unreadable and oversized text, five screen widths and network activity.

**Not tested.** No client or outside user has tested the product, and no screen-reader user has checked it. The browser check runs in Chrome or Edge only.

## 7. Known limitations

- It follows fixed rules and can misread unusual wording. Results need a human check.
- It reads English only. Text in other scripts, or in Hindi typed with English letters, shows a warning that the results are not reliable. Other languages that use the Latin alphabet, such as French or German, give no warning and can produce wrong findings.
- It does not know today's date, so it cannot say that a deadline has passed.
- Work is saved in one browser on one device, one request at a time.
- With two tabs open, only the latest change is kept. A tab shows a warning when another tab has saved, but the tab that saves last may not.

## 8. Product roadmap

Listed in order of priority.

| Plan | Who it is for | What it takes to build |
|---|---|---|
| **1. Test on real requests** (next month). Collect 20 to 30, with permission and names removed, and test with 5 freelancers | Freelancers and small teams, who need to trust the results | No new technology. Consent from clients, a labelled set of answers, and time to correct the rules it exposes |
| **2. Export the brief to PDF and Word** (1 to 3 months) | Freelancers who send the brief to a client for approval | A print layout and a document library that runs in the browser |
| **3. Keep several projects** (1 to 3 months) | Users with more than one client at a time | Browser database storage in place of the single saved session, a project list, and backup to a file |
| **4. Compare a client's reply with the open questions** (3 to 6 months) | Anyone waiting for answers before starting | Matching each answer to its question, keeping both messages as evidence, and new tests |
| **5. Templates for common kinds of work** (3 to 6 months) | Teams that repeat similar projects, such as shops or logos | Decision lists and questions for each kind of work, written with people who do it |
| **6. Hindi and other Indian languages** (later) | Users whose clients write in their own language | New word lists and sentence rules for each language, with fluent speakers to test them |

We will judge the first item by the share of findings a person agrees with, and by the time taken to reach a finished brief.

We will keep the rule of no quote, no fact, and keep the private, in-browser version free of accounts.

## 9. Team and AI assistance

| Team member | Role |
|---|---|
| Mohammed Ali Farooq (Team Leader) | Project coordination and deployment |
| Mohamed Zahidulla | Research and testing |
| Kannappan Subramanian | Research and documentation |
| Joshua Jebaasir A | Building the website |

AI tools were used extensively in Round 3, as in Round 2. They wrote the application code, test requests, tests and documentation, including this report, and ran the checks reported here.

The product itself contains no AI and makes no calls to any AI service.
