# Project status

Updated 27 December 2026. Round 3 closes 29 December 2026, 11:59 PM IST.

## State

The Round 3 product is complete. See the [final report](docs/BriefReady_Round3_Report.pdf) and the [feature checklist](docs/FEATURE_CHECKLIST.md).

## Checks run (27 December 2026, Windows 11, Node 22)

| Check | Command | Result |
|---|---|---|
| Unit, engine and state tests | `npm test` | 525 passed, 0 failed |
| TypeScript | `npm run typecheck` | No errors |
| Production build | `npm run build` | Succeeded |
| Whole journey in a headless browser | `npm run e2e` | 27 of 27 passed on the local production build. To be repeated on the live website after deployment |

## Deployment

| Item | State |
|---|---|
| Repository | https://github.com/jovoid/briefready-agentforge |
| Website | https://briefready-agentforge.vercel.app (Vercel) |

The site is deployed with the Vercel CLI and is not connected to GitHub, so a push does not update it. To redeploy, run `npx vercel deploy --prod` from a computer signed in to the Vercel account that owns the project.
