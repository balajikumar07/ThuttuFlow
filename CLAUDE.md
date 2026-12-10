# Thuttu Flow — working rules for Claude

Thuttu Flow is a privacy-first personal finance app for India, built in React Native.
Everything stays on the phone: there is no server, no account, no cloud and no analytics.

## Read these first
- `docs/BUILD_BRIEF.md`: the full product, technical and business spec. It is the source of truth.
- `design/thuttuflow-screens.html`: the approved visual design for every screen and state, with a live Ocean/Heritage and Day/Dark switch. Open it in a browser to look at it. Read the `<script>` to get exact tokens (`TK`, `CH`, `CHD`), icons (`IP`), patterns (`oceanPat`, `heritagePat`), copy and spacing.
  - Open a specific look with `thuttuflow-screens.html?theme=heritage&mode=dark` (themes: ocean, heritage; modes: day, dark).
  - The file is about 420 KB because of one embedded image.
  - Read it in parts with offset/limit.
  - Search for `SCREEN 3`, `function ledger(` and so on to jump to a screen.
- `docs/PROGRESS.md`: what is done and what is next. Keep it updated.

## Development workflow: Expo Go first
- The app runs in **Expo Go** on the owner's phone (`npm start`, or `npm run start:tunnel`).
  - No Android Studio, no local native builds, no Windows admin settings.
- Don't add native-only packages (SQLCipher builds, SMS reader modules) before Phase 9b/10.
  - Every package must work in Expo Go until then.
- In Expo Go the database is a plain dev file (`src/db/dbMode.ts`) for fake data only. The APK always opens the encrypted database.
- The release APK is built at Phase 10 on Linux (GitHub Actions or EAS). See the hardening checklist in `docs/PROGRESS.md`.
- Source lives in a private GitHub repo. Never commit keystores, passwords or `.env` files; scan for secrets before every push.

## Approval gate (most important rule)
- Build **exactly one step at a time**: one screen, or one phase from `docs/PROGRESS.md`. Follow the order in that file.
- When a step is finished, **stop and ask**: "Screen X is done. May I start Screen Y?"
- Do **not** create, edit or scaffold any file for the next step until the user replies with an approval such as "approved", "yes, go" or "next".
- An approval covers only the one step it names. A new session does not reset this rule: read `docs/PROGRESS.md` to see what is approved and what is waiting.
- If the user asks for changes, fix them on the current step and ask again.

## Read `docs/DECISIONS.md`
It holds the owner's business decisions: app id, Android version, banks, categories and so on. If something you need is marked `TBD`, ask; don't guess.

## How we work: one screen at a time
1. Work only on the screen or phase named in the user's message. Do not start the next one.
2. Before you write code, post a short plan for that screen:
   - files to create
   - components
   - DB tables and queries
   - business rules you will apply
   - questions where the brief or design is unclear

   Wait for the user's OK.
3. Build it. Match the HTML design closely: layout, copy, spacing, radius, colours (from tokens only, never hard-coded hex in components), empty, masked and error states, and both themes in both modes.
4. Finish every screen with:
   - `npm run typecheck`
   - `npm run lint`
   - `npm test`

   All three must pass. Add unit tests for every business rule you touched.
5. Update `docs/PROGRESS.md`:
   - done
   - not done
   - known gaps
   - how to see it on the device
6. Stop and post a short report:
   - what was built
   - the frames it matches
   - test results
   - how to see it on the phone
   - anything that differs from the design
   - **the permission question for the next step**

   Don't commit unless asked.

## Hard rules (never break)
- **No network.**
  - No fetch or axios to any host, no analytics, crash reporting, ads or remote config.
  - Don't add the INTERNET permission unless the user approves it.
- **Money is integer paise** (`number` of paise, never float rupees). Format only at the UI edge with `formatINR()` (Indian grouping: ₹1,24,500.50).
- **Never store raw SMS text, OTPs, or full account or card numbers.** Keep only the last 4 digits.
- **Card bill payments and self-transfers are transfers.** Never count them as spending or income.
- **Borrowed money is never income or spending.**
- **The career timeline is append-only.** Archived roles are read-only.
- **Ignore SMS older than the activation timestamp.**
- **The privacy mask (eye) hides every amount on every screen.** Use the shared `<Money>` component so that's automatic.
- **Ask before adding a dependency.** Check its latest version and that it supports the New Architecture.
- If a design detail is missing for a new state (e.g. a Forgot PIN screen), design it in the same style, say so, and list it in PROGRESS.md as "new UI, needs review".
