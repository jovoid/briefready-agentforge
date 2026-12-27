# Feature completion checklist

Checked on 27 December 2026 against the production build, served locally, and the live website.
"Test" means the Vitest suite. "Browser" means `npm run e2e`.

## Round 3 improvements

| Improvement | State | Verified by |
|---|---|---|
| 1. Click-to-trace evidence | Complete | Test, browser |
| 2. Impact-based question ranking, copied as one message | Complete | Test, browser |
| 3. Autosave | Complete | Test, browser |
| 3. Reliability testing on 15 to 20 varied requests | Complete with 20 made-up requests, and 20 more stress requests written by a team member. No real client requests were collected | Test |

## All features

| Feature | Verified by |
|---|---|
| Paste, edit and replace a request; wording never changed | Test, browser |
| One-click example | Browser |
| Messages for empty, too long, unrecognised and non-Latin text, and Hindi typed with English letters | Test, browser |
| Confirmed, Unclear and Missing classification of twelve decisions | Test, browser |
| Exact quotation and positions on every Confirmed and Unclear finding | Test, browser |
| Filter findings by status | Browser |
| Highlight a finding in the request; switched off when the text has changed | Test, browser |
| Questions ranked by impact, with a reason | Test, browser |
| Count of how the questions cover every Unclear and Missing point | Test |
| Preview of the message, identical to the copied text | Browser |
| Edit, include or leave out questions; copy as one message | Test, browser |
| Brief from Confirmed findings only; every section editable; copy | Test, browser |
| Checklist: tick, edit, add, remove, undo, copy | Test, browser |
| Pending checklist items listed apart until marked agreed | Test, browser |
| Double-clicks remove one item and never confirm Clear All | Browser |
| Every date and budget amount kept; a missing year is asked | Test |
| Work kept after a refresh, including the open tab | Test, browser |
| Clear All removes the work and the saved copy | Test, browser |
| Damaged, full or blocked storage handled | Test, browser |
| Asks before replacing or clearing edits | Browser |
| Copy failure reported | Test, browser |
| No network connection after the page loads | Browser |
| Markup in a request shown as text | Test, browser |
| Keyboard tabs; every control has an accessible name | Browser |
| Layouts at 1360, 1024, 768, 375 and 320 pixels wide | Browser |
| Recovery screen after an unexpected error | Built; not covered by an automated check |
| Notice when a second tab is open | Built; not covered by an automated check |

## Not done

| Item | State |
|---|---|
| Real client requests | Not collected, because clients' messages were private; first item on the roadmap |
| User feedback and prototype testing | Not done |
| Screen-reader testing with a person | Not done |
| Firefox and Safari | Not tested |
