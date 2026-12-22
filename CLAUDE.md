# BriefReady: project rules

Team AgentForge, CodeWarriors India 2026, Round 2. Deadline: 23 December 2026, 10:00 IST.
Sources of truth (local only, never modify, never commit): `reference/` Round 1 plan (PDF) and Round 2 spec (DOCX).

## Principle
**No quote, no fact.** Every Confirmed/Unclear finding must satisfy `originalText.slice(start, end) === quote`.
Missing findings carry no quote and no position. Anything unclassifiable is Unclear or ignored, never Confirmed.

## Hard constraints
- Frontend only: no backend, API routes, serverless functions, database, login, tracking, or LLM/AI API.
- Client text never leaves the browser. Render it as plain text; never use `dangerouslySetInnerHTML`.
- React in `.jsx`; the engine in `src/engine` is `.ts` and must not import React.
- Stack: Vite, Tailwind, Lucide, Vitest. Avoid new dependencies.
- The brief uses Confirmed findings only. Unresolved fields read "To be confirmed".
- Never invent a year, currency, amount, deadline or owner.
- The engine never reads the current date: same input, same output.

## Engine map
`segment.ts` (sentences, clauses) -> `vagueTerms.ts` (dictionary hits) -> `extract.ts` + `extractors/*` (candidates)
-> `classify.ts` (hedge scope, negation, request vs context, merging) -> `decisionSlots.ts` (12 slots, Missing)
-> `generateBrief.ts`, `generateChecklist.ts`, `generateQuestions.ts`. Word lists live in `src/data`.

## Round 3 commitments (keep as Planned unless really built and tested)
1. Click-to-trace highlighting. 2. Impact-based question ranking. 3. Reliability testing on real requests + autosave.

## Honesty
- `src/tests/samples.ts` is synthetic. Never call it real client data or user research.
- Survey (23 voluntary responses, 18 Dec 2026) is complete; interviews and prototype testing are not.

## Commands
`npm run dev`, `npm test`, `npm run typecheck`, `npm run build`, `npm run check` (all three).
