# Thuttu Flow â€” progress

Status values:
- â¬œ not started
- ðŸ”¨ in progress
- ðŸ‘€ waiting for owner review
- âœ… approved

Only the next â¬œ step may start, and only after the step before it is âœ….

| Step | Status | Notes |
|---|---|---|
| Phase 0 â€” Foundation (project, tokens, components, DB) | âœ… Approved | Built 2026-12-09; switched to Expo Go and checked on the owner's S24 2026-12-10 |
| Screen W â€” Welcome | ðŸ‘€ Waiting for owner review | Built 2026-12-10 |
| Screen 1 â€” Onboarding 1Aâ€“1D | â¬œ | |
| Screen 0 â€” App lock + Forgot PIN | â¬œ | Frames 0Aâ€“0H |
| Screen 2 â€” Home | â¬œ | Frames 2Aâ€“2D, fixture data first |
| Screen 4 â€” Add entry sheet | â¬œ | |
| Screen 3 â€” Ledger + detail sheet | â¬œ | |
| Screen 2 â€” Home on real data | â¬œ | Replace fixtures with DB queries |
| Screen 6 â€” Accounts, cards, limits | â¬œ | Frames 6Aâ€“6E |
| Screen 5 â€” Borrowed | â¬œ | |
| Screen 7 â€” Profile, career, settings | â¬œ | |
| Screen 8 â€” Reports and backup | â¬œ | |
| Phase 9a â€” SMS parser + "Paste sample SMS" test box | â¬œ | Works in Expo Go; fake sample messages only |
| Phase 9b â€” Native SMS reader | â¬œ | APK only; can't run in Expo Go |
| Phase 10 â€” Polish, hardening and release APK | â¬œ | SQLCipher on, no INTERNET, hardening checklist below, APK built on Linux (GitHub Actions or EAS; decide then) |

---

## How we develop (since 2026-12-10)
- **Expo Go first.** The app runs in Expo Go on the Galaxy S24, loading code from this PC over Wi-Fi.
  - No Android Studio, no local native builds, no Windows admin settings.
- **Expo Go mode uses a plain test database** (`thuttuflow-dev.db`, not encrypted). Only fake test data goes in it.
  - The mode is chosen in `src/db/dbMode.ts`.
  - The real app (APK) always uses the encrypted `thuttuflow.db`. If SQLCipher is missing it stops with an error; it never falls back to plain.
- **SQLCipher is off in `app.json`** (`useSQLCipher: false`) until Phase 10. The encrypted-open code is kept and unit-tested.
- **No native-only packages until Phase 9b/10:** no SMS reader, no SQLCipher build.
- **The real APK is built at the end on Linux** (GitHub Actions or EAS), never on this PC.
- **Source code:** private GitHub repo `balajikumar07/thuttuflow`.

---

## Phase 0 â€” Foundation

### Done
- **Project:** Expo SDK 58 (React Native 0.88, New Architecture), development build, TypeScript `strict` + `noUncheckedIndexedAccess`, ESLint, Prettier, Jest.
  - Android id `com.balajikumar07.thuttuflow`, version 1.0.0, minimum Android 8.0 (API 26).
  - Android cloud auto-backup is off (`allowBackup=false`): nothing leaves the phone.
- **No network:**
  - `plugins/withReleaseNoInternet.js` removes the INTERNET permission from the release APK. Only debug builds keep it, to load code from the PC.
  - ESLint blocks `fetch`, `XMLHttpRequest`, `WebSocket` and `axios` in app code.
- **Theme:** the 4 token sets copied exactly from `TK`, plus the chart palettes (`CH`, `CHD`), `BRAND_LIGHT`, the type scale, spacing and radius.
  - `ThemeProvider` and `useTheme()`, with Day / Dark / System.
  - The theme and mode are saved in the database and restored at start.
  - The status bar, navigation bar and window colour follow the theme.
  - ESLint blocks hex or rgba colours in `app/` and `src/components/`. Fixed design art (patterns, toast, card art) lives in `src/theme/fixed.ts`.
- **Font:** Inter 400/500/600/700, bundled in the app, with tabular numbers for amounts.
- **Components (`src/components/`):**
  - Building blocks: Money, AppText, Icon (Lucide at 1.75 px stroke), Card, Button (primary / secondary / ghost / dashed), Chip, Segmented, Toggle, Tile, Badge, Input (label, icon, prefix, counter, help, error).
  - Keypads and overlays: Keypad (PIN) + PinDots (Â±8 px shake twice), AmountKeypad, Sheet (bottom sheet), Toast, TabBar with centre +, AppStatusBar.
  - Charts and patterns: ProgressBar, Donut, Pattern (Ocean / Heritage Ã— hero / card / lock).
- **Database:**
  - Drizzle schema for all 11 tables in brief Â§4. Migration `0000_init` has these checks:
    - `last4` is exactly 4 digits (null only for cash).
    - Amounts are > 0, and days are 1â€“31.
    - Kinds are limited to the allowed values.
    - `dedupe_key` is unique.
  - Migration `0001_roles_append_only` adds SQLite triggers:
    - Roles can never be deleted.
    - Archived roles can never change.
    - The current role can only be closed.
  - Encrypted open (`src/db/client.ts`):
    - SQLCipher is on, keyed with 32 random bytes stored in SecureStore (Android Keystore). The key is not linked to the PIN.
    - If the database file exists but the key is missing, the app stops with an error instead of creating a new database over the old one.
  - First-start seed (idempotent):
    - 11 expense categories, 6 extra-money sources, 5 system categories.
    - The "Cash in hand" account.
    - Owner default settings.
- **Domain helpers (unit-tested):**
  - `formatINR`, `parseAmountInput`, `applyAmountKey`, `formatAmountDraft`.
  - IST month ranges.
  - `cardCycle`: statement days 29â€“31 handled, due date in the month after the statement.
- **Screens and routes:**
  - Placeholder start screen (`app/index.tsx`).
  - Dev-only component gallery (`app/dev/gallery.tsx`) with:
    - theme / mode / mask switches
    - an "All four looks" grid
    - every component
    - a live "Database check" that reads the file header to prove it is encrypted
- **Checks run:**
  - `npm run typecheck` âœ…, `npm run lint` âœ….
  - `npm test` âœ…: 8 suites, 135 tests.
  - The full Android JS bundle exports offline.
  - `expo prebuild` output checked:
    - release manifest removes INTERNET
    - `expo.sqlite.useSQLCipher=true`
    - minSdk 26
    - `allowBackup=false`

### Switched to Expo Go (2026-12-10)
- Removed:
  - the `android/` folder
  - `.expo/`
  - the `C:\tf` copy
  - `expo-dev-client`
  - the `npm run android` script
- `npm start` now runs `expo start --go`. Use `npm run start:tunnel` if Wi-Fi blocks the phone.
- Database opening is split into two modes (`src/db/dbMode.ts`), with a unit test (`__tests__/db.mode.test.ts`).
- The gallery's Database check shows "DEV Â· not encrypted" in Expo Go.
- Checks: typecheck âœ…, lint âœ…, tests âœ… (9 suites, 138 tests).

### Phone check (2026-12-10, Galaxy S24, Expo Go)
- The app and the gallery load. Theme, mode and mask switches work.
- Database check: "DEV Â· not encrypted", 22 categories and 1 cash account.
- Fixes made during the check:
  - Expo Go is now detected with `isRunningInExpoGo()` from `expo`. `Constants.executionEnvironment` didn't detect it, so the app tried the encrypted DB and stopped.
  - The gallery's sample buttons now show a toast when tapped.
  - The Database check skips the file-header read in Expo Go (that read failed there).

### Not done yet
- **Encrypted-on-device proof** ("plain sqlite3 can't read the file"): moved to Phase 10, because Expo Go can't run SQLCipher.

### Decisions made in Phase 0 (beyond the brief)
- **Extra packages:**
  - Approved in the plan: `expo-crypto`, `react-native-worklets`, `@expo-google-fonts/inter`, `@date-fns/tz` (replaces `date-fns-tz`), `expo-build-properties`, `babel-plugin-inline-import`.
  - Needed by others: `react-dom` 19.3.0 (peer of expo-router, web only), `babel-preset-expo` (needed by our Babel config), `expo-asset` (imported by expo-sqlite; without it the app would not bundle).
  - Types only: `@types/node` (tests).
- `categories.kind` has a third value, `system` (owner approved). `categories.system_code` gives system categories a stable code (`salary`, `transfer`, `card_bill`, `debt_repayment`, `uncategorized`, `refund`) for later rules.
- A new setting, `block_screenshots` (default on, per DECISIONS), will drive screenshot and recents blocking in Screen 0.
- Category names follow DECISIONS.md ("Food and dining"), not the brief's "&".

## Screen W â€” Welcome

### Done
- **`app/welcome.tsx`:** the full-bleed photo (`assets/images/welcome-bg.jpg`, copied from `design/assets`), the brand row, the glass quote card, and the bottom fade with:
  - the tagline
  - a bobbing chevron
  - "Swipe up to start"
  - "100% On-Device â€¢ Zero Cloud"
- **Theme colour:** only the emblem, quote mark, divider, the word "freedom" and the chevron fill follow the theme (`BRAND_LIGHT`). Everything else is fixed (`WELCOME` in `src/theme/fixed.ts`), the same in Day and Dark.
- **Start:**
  - swipe up anywhere: a drag of at least 60 pt, or a fast flick;
  - or tap the bottom area (screen reader: "Start setting up Thuttu Flow").
  - A double swipe or tap moves on only once.
- **Start gate (`app/index.tsx`):** Welcome shows while `onboarded = false`, and never again once it is true (`src/navigation/entry.ts`).
- **Small phones (height under 700 dp):** a smaller quote (24/30) and less padding, so everything fits on a 360Ã—640 screen.
- **Bars:** dark status-bar icons over the photo, light navigation-bar icons over the dark fade.
- **Owner check fix (2026-12-10):** the photo was drawn at its file size (736Ã—1592), so only the top-left grass showed. It is now sized to the screen with `cover`, so the boy and the dog are visible as in the design.
- **Tests:** `__tests__/welcome.test.tsx`, 10 tests. They cover:
  - the start rule
  - swipe thresholds
  - `withAlpha`
  - the copy
  - "freedom" in the theme colour
  - a single navigation on a double tap
- **Checks:** typecheck âœ…, lint âœ…, tests âœ… (10 suites, 148 tests), Android bundle export âœ….

### Not done yet / differences from the design
- **No background blur behind the glass card.** The design uses `backdrop-filter: blur(18px)`; React Native needs `expo-blur` for that, which is a new package. The card uses the design's 80% white without blur. Ask to add `expo-blur` if the difference shows.
- **Phone bars:** the design's fake status bar ("9:41") and home indicator are not drawn; the phone's real bars are used.
- **Where the swipe goes:** it opens a temporary page (`app/start.tsx`). Screen 1 will point it at onboarding 1A, and Screen 1 sets `onboarded = true` at the end.

### New UI, needs review
- **`app/start.tsx`:** the temporary page after Welcome. It replaces the Phase 0 placeholder and has dev-only buttons "Open component gallery" and "Show Welcome again".

### How to see it on the phone
1. Run `npm start` (or press `r` if it's already running). Scan the QR code in Expo Go.
2. Welcome opens first. Check the photo, the quote card, and the chevron bobbing.
3. Swipe up from anywhere. The temporary page opens. Tap **Show Welcome again** to repeat.
4. Tap the bottom area (chevron / "Swipe up to start") instead. It also moves on.
5. Gallery â†’ switch to Heritage, then **Show Welcome again**. The emblem, quote mark, divider, "freedom" and the chevron change to the Heritage teal.

## Phase 10 hardening checklist (owner approved the goals, 2026-12-10)
Goals: make copying slow and painful, and keep nothing valuable inside the app.
Nothing here is built yet. Items marked (dep) need dependency approval at Phase 10.

**Source**
- [x] Private GitHub repo (`balajikumar07/ThuttuFlow`, checked private 2026-12-10). Never commit keystores, `.env` or passwords; scan before every push.
- [x] `LICENSE`: proprietary, all rights reserved.
- [ ] No secrets in code. The DB key is generated per phone and kept in the Android Keystore.

**Release build (no new packages)**
- [ ] Hermes bytecode on (default). Check the APK holds no plain JS bundle.
- [ ] R8/ProGuard minify and obfuscate, plus resource shrinking (via `expo-build-properties`).
- [ ] No source maps inside the APK. Keep them offline, never in the repo.

**Extra scrambling**
- [ ] Remove all `console.*` calls in release (dep).
- [ ] JS obfuscator before Hermes (dep):
  - string encoding, control-flow flattening, dead-code injection;
  - measure the cost in size, start-up time and battery;
  - keep only if the app stays fast and all tests pass on the obfuscated build.
- [ ] Hide the SMS-parser rules (the most valuable logic): keep them as data tables split across modules, not readable regex lists.

**Runtime (APK only)**
- [ ] Signature self-check at start-up: refuse to run if the app was re-signed by someone else.
- [ ] Debuggable, root and hook detection: warn and lock (it slows attackers; it doesn't stop them).
- [ ] No Play Integrity (it needs internet).

**Data (what really protects users)**
- [ ] SQLCipher on, key in the Keystore; PIN stored only as a slow hash; `allowBackup: false`; screenshots blocked.

**Rejected on purpose**
- Prompt-injection text aimed at AI tools: easily stripped, and the hidden text could look malicious to Play Store review.
- Anything that harms the user's device: code bombs or deliberate slowdowns.

## New UI waiting for review
- **Temporary start page** (`app/start.tsx`, was the Phase 0 placeholder): shown after Welcome until Screen 1 exists.
- **Database error screen** (boot): shown if the encrypted DB can't open (key missing, no SQLCipher, migration failed), with "Try again". No design frame exists; built in the same style. Needs review.
- **Component gallery**: dev builds only, never in release.

## Known gaps
- **Haptics:** the PIN-error vibration (0C) needs `expo-haptics`. It will be asked for in Screen 0.
- **Animations in Jest:** Jest uses a small stand-in for Reanimated (`__tests__/mocks/reanimated.js`), because Reanimated 4.7 + Worklets 0.13 don't start under Jest. Animations are checked on the device, not in unit tests.
- **Current career role:** it can only be closed, not edited (strict append-only trigger). If typo fixes on the current role are wanted, decide in Screen 7.
- **Card due date:** always `due_day` of the month **after** the statement (brief Â§7.6), even when the due day is later than the statement day.
- **`npm audit`** reports warnings in dev-only tooling packages. Not addressed; none of them ship in the app.

## How to see Phase 0 on the phone (Expo Go)
One-time: install **Expo Go** from the Play Store. Put the phone and the PC on the same Wi-Fi. No USB cable or developer mode is needed.

Every time:
1. In this folder run `npm start`. A QR code appears in the terminal.
   - If the phone can't connect, stop with Ctrl+C and run `npm run start:tunnel`.
2. Open Expo Go on the S24 â†’ **Scan QR code** â†’ scan it. The first load takes about a minute.
3. The app opens on the placeholder screen. Tap **Open component gallery**.
4. Switch Ocean/Heritage, Day/Dark and the mask. Scroll through every component. Try:
   - the PIN keypad (2580 is accepted; any other PIN shakes)
   - the amount keypad
   - Open sheet and Show toast
5. In **Database check**, tap **Run check**. You should see "DEV Â· not encrypted (Expo Go test databaseâ€¦)" and "22 categories Â· 1 cash account".
6. To stop: Ctrl+C in the terminal, then close Expo Go.
