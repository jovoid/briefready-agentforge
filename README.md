# BriefReady

Turn a vague client request into a clear, editable project brief, without guessing.

BriefReady reads one pasted client message and sorts it into what is **Confirmed**, what is **Unclear** and what is **Missing**. Its rule is **no quote, no fact**: every Confirmed or Unclear point shows the client's exact words and their position in the text.

**Live website:** https://briefready-agentforge.vercel.app

Built by Team AgentForge for CodeWarriors India 2026, Round 2.


## What it does

- **Review:** a status for each of twelve project decisions, and every finding with its quotation and character positions. Filter by status.
- **Brief:** an editable brief written from Confirmed findings only. Everything else reads "To be confirmed".
- **Checklist:** confirmed deliverables and features. Tick, edit, add and remove items.
- **Questions:** one editable question for each Unclear or Missing point.
- Copy the brief, checklist or questions, with a clear success or failure message.
- Clear All resets everything. Analysing again asks first if it would replace your edits.

**How to Use BriefReady**

1. Paste a Client Request: Copy and paste the client's project requirements into the input area.
2. Analyse the Request: Let BriefReady examine the message and identify project decisions.
3. Review Findings: Examine Confirmed, Unclear and Missing information, including supporting quotations.
4. Generate Your Brief: Review and edit the project brief based only on confirmed information.
5. Manage Your Checklist: Edit, add, remove and tick deliverables and features.
6. Prepare Client Questions: Review questions that need clarification from the client.
7. Copy Your Results: Copy the brief, checklist or questions for further use.

Important: Always verify the findings before sharing the generated project brief with a client.

## Technology

React (JSX), Vite, TypeScript (analysis engine), Tailwind CSS, Lucide React and Vitest. The site is static: no backend, database, login, tracking or AI service.

## Run it locally

You need Node.js 22.12 or later.

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Runs the Vitest suite |
| `npm run typecheck` | Checks the TypeScript engine with `tsc` |
| `npm run build` | Writes the static site to `dist/` |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npm run check` | Typecheck, tests and build in one go |
| `npm run e2e` | Checks the whole workflow in headless Chrome or Edge. Start `npm run preview` first, or pass a URL: `npm run e2e -- https://your-site` |

## Deploy it

Any static host works. No environment variables or server functions are needed.

- **Vercel:** import the repository. `vercel.json` sets the build command and the `dist` folder.
- **Netlify:** import the repository. `netlify.toml` sets the same. You can also drag the `dist` folder onto Netlify.

## Project structure

```
src/
  engine/              TypeScript analysis engine, with no React code
    segment.ts         sentences and clauses with exact positions
    vagueTerms.ts      vague words, and the uses of them that are not vague
    extractors/        deadlines, scope, budget, design, people and ownership
    extract.ts         runs the extractors; collects unrecognised requests
    classify.ts        hedge scope, refusals, requests and background facts
    decisionSlots.ts   the twelve decisions and their Missing findings
    generateBrief.ts, generateChecklist.ts, generateQuestions.ts
    index.ts           analyse(text), the only entry point
  data/                word lists, decision slots and question wording
  components/          React interface
  state/               reducer and clipboard
  tests/               Vitest suite and 20 synthetic sample requests
scripts/               end-to-end check and report builder
docs/                  Round 2 report, feature checklist, screenshots
```

To teach the engine a new phrase, add it to `src/data/dictionaries.ts`.

## Privacy

All analysis runs in the browser. The production page carries a content security policy (`connect-src 'none'`) that stops it from opening any network connection, so pasted text cannot be sent anywhere. Nothing is stored: a refresh clears the page. User text is only ever shown as plain text.

## Limitations

- It follows fixed rules, so it can misread or miss unusual wording. Check the results before you use them.
- English only.
- Requests it cannot place are shown as Unclear ("Other request"). Sentences that do not look like requests are not listed.
- It does not know today's date, so it cannot tell that a deadline has passed.
- Edits are lost on refresh.

## Planned for Round 3

1. Click a finding to highlight its phrase in the request.
2. Rank questions by impact on scope, deadline and cost.
3. Test on varied real requests, and autosave edits.

**Team AgentForge**

1. **Mohammed Ali Farooq (Team Leader)** 
@MD-ALI2006
Project Lead & Frontend Development – Overall project coordination, frontend development, UI layout, request review interface, editing and copy features.

2. **Mohamed Zahidulla**
@ZAHID14-create
Analysis Engine Development – TypeScript rule-based analysis engine, phrase extraction, requirement classification (Confirmed, Unclear, Missing) and vague-term detection.

3. **Kannappan Subramanian**
@kannappan456
Brief & Question Generation – Project decision slots, editable brief generation, checklist generation, clarification questions and impact-based question ranking.

4. **Joshua Jebaasir A**
@jovoid
Research, Testing & Documentation – User research, testing, sample-request validation, reliability checks, accessibility checks, documentation and presentation.
