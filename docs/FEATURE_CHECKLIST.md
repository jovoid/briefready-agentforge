# Feature completion checklist

Checked on 22 December 2026 against the production build, served locally.
"Test" means the Vitest suite. "Browser" means `npm run e2e`.

## Completed and verified

| Feature | Verified by |
|---|---|
| Paste, edit and replace a request; wording never changed | Test, browser |
| Empty input is rejected with a message | Test, browser |
| Sentences and clauses keep exact character positions | Test |
| Confirmed, Unclear and Missing classification | Test, browser |
| Exact quotation and positions on every Confirmed and Unclear finding | Test, browser |
| Missing findings carry no quotation or position | Test, browser |
| Vague terms: time, relative dates, style, quantity, hedges, deferred | Test |
| Twelve project decisions evaluated on every request | Test |
| Review tab with filter by status | Browser |
| Brief from Confirmed findings only; gaps read "To be confirmed" | Test, browser |
| Every brief section can be edited | Browser |
| Checklist: tick, edit, add, remove | Test, browser |
| Questions from Unclear and Missing findings; editable | Test, browser |
| Copy brief, checklist and questions, with success and failure messages | Test, browser |
| Clear All, and analysing a different request | Test, browser |
| Edits survive tab changes; re-analysis asks before replacing them | Test, browser |
| No network connection after the page loads | Browser |
| Markup in a request is shown as text | Test, browser |
| Keyboard tabs; every control has an accessible name | Browser |
| Layouts at 1360, 1024, 768, 375 and 320 pixels wide | Browser |

## Partially completed

| Item | State |
|---|---|
| Reliability test set | 20 synthetic requests pass. No real client requests have been collected. |

## Incomplete

| Item | State |
|---|---|
| Public website | See PROJECT_STATUS.md |
| Public GitHub repository | See PROJECT_STATUS.md |
| User feedback, interviews and prototype testing | Not done |
| Screen-reader testing with a person | Not done |

## Planned Round 3 improvements

| Improvement | State |
|---|---|
| 1. Click-to-trace evidence | Planned. Positions are stored and shown; highlighting is not built. |
| 2. Impact-based question ranking | Planned. Questions follow decision order today. |
| 3. Reliability testing and autosave | Planned. Autosave is not built. |

## Documentation and Verification Notes

- Feature completion statuses reflect the verification results recorded on 22 December 2026.
- Automated tests and browser-based E2E tests are distinguished to make verification coverage clear.
- Planned improvements are kept separate from completed features to avoid implying that unfinished functionality is available.
- Items requiring real-world user feedback or accessibility validation remain explicitly marked as incomplete.
- Future checklist updates should include the verification method and date whenever a feature's completion status changes.
