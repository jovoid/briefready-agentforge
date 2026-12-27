# BriefReady

Turn a vague client request into a clear, editable project brief, without guessing.

BriefReady reads one pasted client message and sorts it into what is **Confirmed**, what is **Unclear** and what is **Missing**. Its rule is **no quote, no fact**: every Confirmed or Unclear point shows the client's exact words and their position in the text.

**Live website:** https://briefready-agentforge.vercel.app

Built by Team AgentForge for CodeWarriors India 2026. The [Round 3 report](docs/BriefReady_Round3_Report.pdf) covers the features, architecture, testing and roadmap.

![A selected finding highlighted in the client's own words](docs/screenshots/round3/trace.png)

## How to use it

1. **Paste** the client's message and choose **Analyse**, or choose **Try an example**.
2. **Review** the twelve project decisions. Select any finding to highlight its exact words in the request.
3. **Ask:** the Questions tab covers every Unclear and Missing point, most important first. Related points share a question. Edit them, untick any you do not need, and choose **Copy as one message**.
4. **Brief:** edit the draft. It is written from Confirmed findings only, and everything else reads "To be confirmed".
5. **Checklist:** tick, edit, add and remove items. Points the client has not settled are listed apart as pending.

Your work is saved in your browser and is still there after a refresh. **Clear All** deletes it.

## Technology

React (JSX), Vite, TypeScript (analysis engine), Tailwind CSS, Lucide React and Vitest. The site is static: no backend, database, login, tracking or AI service.

## Run it locally

You need Node.js 22.12 or later.

```bash
git clone https://github.com/jovoid/briefready-agentforge.git
cd briefready-agentforge
npm install
npm run dev
```

Then open the address it prints, normally http://localhost:5173. There is nothing to configure: no keys, database or environment file.

| Command | What it does |
|---|---|
| `npm test` | Runs the Vitest suite |
| `npm run typecheck` | Checks the TypeScript engine with `tsc` |
| `npm run build` | Writes the static site to `dist/` |
| `npm run preview` | Serves `dist/` at http://localhost:4173 |
| `npm run check` | Typecheck, tests and build in one go |
| `npm run e2e` | Checks the whole journey in headless Chrome or Edge, which must be installed. Run `npm run build`, then `npm run preview` in another terminal, or pass a URL: `npm run e2e -- https://your-site` |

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
    checkInput.ts      warns about text that cannot be read
    index.ts           analyse(text), the only entry point
  data/                word lists, decision slots, question wording and impact scores
  components/          React interface
  state/               reducer, autosave and clipboard
  tests/               Vitest suite and 60 made-up sample requests
scripts/               end-to-end check and report builder
docs/                  reports, feature checklist, screenshots
```

To teach the engine a new phrase, add it to `src/data/dictionaries.ts`. To change how questions are ranked, edit `src/data/impact.ts`.

## Privacy

All analysis runs in the browser. The production page carries a content security policy (`connect-src 'none'`) that stops it from opening any network connection, so pasted text cannot be sent anywhere. Your work is saved only in your own browser's local storage, and Clear All deletes it. On a shared computer, use Clear All when you finish. User text is only ever shown as plain text.

## Limitations

- It follows fixed rules, so it can misread or miss unusual wording. Check the results before you use them.
- English only. Other scripts and Hindi typed with English letters show a warning. Languages such as French or German do not, and their results can be wrong.
- Requests it cannot place are shown as Unclear ("Other request"). Sentences that do not look like requests are not listed.
- It does not know today's date, so it cannot tell that a deadline has passed.
- It holds one request at a time, in one browser. With two tabs open, only the latest change is kept, and the tab that saves last may not show the warning.
- It has been tested on made-up requests only, not on real client messages.

## Roadmap

In order of priority:

1. Test on real client requests, collected with permission, and with freelancers.
2. Export the brief to PDF and Word.
3. Keep several projects.
4. Compare a client's reply with the open questions.
5. Templates for common kinds of work.
6. Support Hindi and other Indian languages.

Section 8 of the [Round 3 report](docs/BriefReady_Round3_Report.pdf) says who each item is for and what it takes to build.

## Team AgentForge

| Name | GitHub | Role |
|---|---|---|
| Mohammed Ali Farooq (Team Leader) | [@MD-ALI2006](https://github.com/MD-ALI2006) | Project coordination and deployment |
| Mohamed Zahidulla | [@ZAHID14-create](https://github.com/ZAHID14-create) | Research and testing |
| Kannappan Subramanian | [@kannappan456](https://github.com/kannappan456) | Research and documentation |
| Joshua Jebaasir A | [@jovoid](https://github.com/jovoid) | Building the website |

AI tools were used extensively to write the code, tests and documentation. See Section 9 of the [Round 3 report](docs/BriefReady_Round3_Report.pdf).
