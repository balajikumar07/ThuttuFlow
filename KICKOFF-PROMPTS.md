# How to start Thuttu Flow with Claude in VS Code

## Before the first session (one time)
1. Install **Node.js LTS**, **Git** and **Android Studio**. In Android Studio, create one emulator, or turn on USB debugging on your phone.
2. Open `docs/DECISIONS.md` and fill in the **Test device** `TBD`. The package id (`com.balajikumar07.thuttuflow`) is already set, and the SMS lines can wait until Phase 9.
3. In VS Code: **File → Open Folder → `thuttuflow-dev-kit`**, then start Claude in that folder.
   - Claude reads `CLAUDE.md` automatically every session.
   - The rules there make it build one step, then stop and ask your permission.

The folder already contains everything Claude needs:

| File | What it is |
|---|---|
| `design/thuttuflow-screens.html` | The full design: 61 phone frames, both themes, Day/Dark |
| `docs/BUILD_BRIEF.md` | Tech stack, database, security, SMS engine, money rules, every screen's behaviour |
| `docs/DECISIONS.md` | Your business decisions |
| `docs/PROGRESS.md` | The step list and status: Claude keeps it updated |
| `CLAUDE.md` | The working rules, including the approval gate |

---

## Prompt 1 — paste this in the first session

```
You are building Thuttu Flow, a privacy-first personal finance app for India, in React Native.

Read these files fully before anything else:
1. CLAUDE.md (working rules, especially the approval gate)
2. docs/BUILD_BRIEF.md (product, tech, data, security, money rules, every screen)
3. docs/DECISIONS.md (my business decisions)
4. docs/PROGRESS.md (the step order)
Then skim design/thuttuflow-screens.html. It is the approved design. Read its <style> block and
the TK, CH, CHD, IP, oceanPat and heritagePat code for the exact tokens, icons and patterns.
It opens in a browser, and ?theme=heritage&mode=dark shows other looks.

How we will work:
- One step at a time, in the order of docs/PROGRESS.md. Today is only Phase 0 — Foundation.
- Before coding: give me your plan (files, packages with versions, DB tables, rules you'll
  apply, questions). Wait for my OK.
- After coding: run typecheck, lint and tests, update docs/PROGRESS.md, tell me how to run it
  on my phone or emulator, list anything that differs from the design, then ask:
  "Phase 0 is done. May I start Screen W?"
- Never start the next step until I answer "approved" or "next".

Start by summarising, in 10 lines, what you understood about the app and the rules, then
give me the Phase 0 plan.
```

## Prompt 2 — for each later session (fill in the step)

```
Continue Thuttu Flow. Read CLAUDE.md and docs/PROGRESS.md first.
The next step is <Screen N — name>. Its frames in design/thuttuflow-screens.html are <e.g. 3A–3E>.
Give me the plan first and wait for my OK. When done: tests green, PROGRESS.md updated, then
ask my permission for the following step.
```

## Your replies during the work
| You want… | Type |
|---|---|
| Accept the plan | `OK, go ahead` |
| Accept the finished step, move on | `approved, next` |
| Ask for fixes first | `Not yet. Fix: <what's wrong>. Compare with frame <2A> in the HTML.` |
| Pause | `Stop here for today. Update PROGRESS.md.` |
| Change a business rule | `Change of rule: <rule>. Update docs/DECISIONS.md and the brief first, tell me what it affects, then wait.` |

## How to review each step (5 minutes)
1. Run it on your phone or emulator using the command Claude gives you.
2. Open the same frames in `design/thuttuflow-screens.html` next to it.
3. Switch to Heritage and to Dark, in the app and in the HTML, and compare again.
4. Turn on the eye (privacy mask): every amount must hide.
5. Try the empty state and one error. If all good: `approved, next`.

## Order of steps
1. Phase 0 Foundation
2. W Welcome
3. 1 Onboarding
4. 0 App lock and Forgot PIN
5. 2 Home (sample data)
6. 4 Add entry
7. 3 Ledger
8. 2 Home (real data)
9. 6 Accounts
10. 5 Borrowed
11. 7 Profile and settings
12. 8 Reports and backup
13. Phase 9 SMS reading
14. Phase 10 Polish and release
