# Thuttu Flow — progress

Status values:
- ⬜ not started
- 🔨 in progress
- 👀 waiting for owner review
- ✅ approved

Only the next ⬜ step may start, and only after the step before it is ✅.

| Step | Status | Notes |
|---|---|---|
| Phase 0 — Foundation (project, tokens, components, DB) | ✅ Approved | Built 2026-12-09; switched to Expo Go and checked on the owner's S24 2026-12-10 |
| Screen W — Welcome | ✅ Approved | Built and checked on the S24 2026-12-10 |
| Screen 1 — Onboarding 1A–1D | 👀 Waiting for owner review | Built 2026-12-10 |
| Screen 0 — App lock + Forgot PIN | 👀 Waiting for owner review | Built 2026-12-10 (with the next 4 steps, as the owner asked) |
| Screen 2 — Home | 👀 Waiting for owner review | Built on real data directly, 2026-12-10 |
| Screen 4 — Add entry sheet | 👀 Waiting for owner review | Built 2026-12-10 |
| Screen 3 — Ledger + detail sheet | 👀 Waiting for owner review | Built 2026-12-10 |
| Screen 2 — Home on real data | 👀 Waiting for owner review | Done together with Screen 2 |
| Screen 6 — Accounts, cards, limits | ⬜ | Frames 6A–6E |
| Screen 5 — Borrowed | ⬜ | |
| Screen 7 — Profile, career, settings | ⬜ | |
| Screen 8 — Reports and backup | ⬜ | |
| Phase 9a — SMS parser + "Paste sample SMS" test box | ⬜ | Works in Expo Go; fake sample messages only |
| Phase 9b — Native SMS reader | ⬜ | APK only; can't run in Expo Go |
| Phase 10 — Polish, hardening and release APK | ⬜ | SQLCipher on, no INTERNET, hardening checklist below, APK built on Linux (GitHub Actions or EAS; decide then) |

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

## Phase 0 — Foundation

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
  - Keypads and overlays: Keypad (PIN) + PinDots (±8 px shake twice), AmountKeypad, Sheet (bottom sheet), Toast, TabBar with centre +, AppStatusBar.
  - Charts and patterns: ProgressBar, Donut, Pattern (Ocean / Heritage × hero / card / lock).
- **Database:**
  - Drizzle schema for all 11 tables in brief §4. Migration `0000_init` has these checks:
    - `last4` is exactly 4 digits (null only for cash).
    - Amounts are > 0, and days are 1–31.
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
  - `cardCycle`: statement days 29–31 handled, due date in the month after the statement.
- **Screens and routes:**
  - Placeholder start screen (`app/index.tsx`).
  - Dev-only component gallery (`app/dev/gallery.tsx`) with:
    - theme / mode / mask switches
    - an "All four looks" grid
    - every component
    - a live "Database check" that reads the file header to prove it is encrypted
- **Checks run:**
  - `npm run typecheck` ✅, `npm run lint` ✅.
  - `npm test` ✅: 8 suites, 135 tests.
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
- The gallery's Database check shows "DEV · not encrypted" in Expo Go.
- Checks: typecheck ✅, lint ✅, tests ✅ (9 suites, 138 tests).

### Phone check (2026-12-10, Galaxy S24, Expo Go)
- The app and the gallery load. Theme, mode and mask switches work.
- Database check: "DEV · not encrypted", 22 categories and 1 cash account.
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

## Screen W — Welcome

### Done
- **`app/welcome.tsx`:** the full-bleed photo (`assets/images/welcome-bg.jpg`, copied from `design/assets`), the brand row, the glass quote card, and the bottom fade with:
  - the tagline
  - a bobbing chevron
  - "Swipe up to start"
  - "100% On-Device • Zero Cloud"
- **Theme colour:** only the emblem, quote mark, divider, the word "freedom" and the chevron fill follow the theme (`BRAND_LIGHT`). Everything else is fixed (`WELCOME` in `src/theme/fixed.ts`), the same in Day and Dark.
- **Start:**
  - swipe up anywhere: a drag of at least 60 pt, or a fast flick;
  - or tap the bottom area (screen reader: "Start setting up Thuttu Flow").
  - A double swipe or tap moves on only once.
- **Start gate (`app/index.tsx`):** Welcome shows while `onboarded = false`, and never again once it is true (`src/navigation/entry.ts`).
- **Small phones (height under 700 dp):** a smaller quote (24/30) and less padding, so everything fits on a 360×640 screen.
- **Bars:** dark status-bar icons over the photo, light navigation-bar icons over the dark fade.
- **Owner check fix (2026-12-10):** the photo was drawn at its file size (736×1592), so only the top-left grass showed. It is now sized to the screen with `cover`, so the boy and the dog are visible as in the design.
- **Tests:** `__tests__/welcome.test.tsx`, 10 tests. They cover:
  - the start rule
  - swipe thresholds
  - `withAlpha`
  - the copy
  - "freedom" in the theme colour
  - a single navigation on a double tap
- **Checks:** typecheck ✅, lint ✅, tests ✅ (10 suites, 148 tests), Android bundle export ✅.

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
5. Gallery → switch to Heritage, then **Show Welcome again**. The emblem, quote mark, divider, "freedom" and the chevron change to the Heritage teal.

## Screen 1 — Onboarding 1A–1D

### Done
- **Pages** (`app/onboarding/`), sharing a frame (`ObScreen`): back, 4-part progress, "n of 4", title block, scrolling body, footer at the bottom.
  - **1A · Privacy promise** (`privacy.tsx`): pattern hero with glass shield and "PRIVATE BY DESIGN", 3 promise cards, "Get started →".
  - **1B · Security and appearance** (`security.tsx`):
    - Ocean/Heritage theme cards and Day/Dark/System apply live and are saved.
    - **Biometric lock:** the toggle shows only when the phone has a fingerprint/face enrolled. Turning it on asks for the fingerprint first.
    - **Backup PIN:** opens the PIN sheet. **Continue stays disabled until a PIN is set.**
  - **PIN sheet** (`src/components/PinSetupSheet.tsx`, reused later by 0F and 7F):
    - Enter, then Confirm (step pills).
    - 1234 and repeated digits (0000, 7777 …) are blocked before Confirm, with "1234 is too easy to guess. Try another."
    - A mismatch shakes, shows "PINs don't match…" and starts again at Enter.
  - **1C · Add banks and cards** (`accounts.tsx`):
    - Each account has: Bank/Card switch, nickname, last 4 digits ("•••• ", counter n/4, amber warning).
    - Cards also have: live card-art preview, credit limit (₹), billing date.
    - Trash removes an account; "Add another" adds one. Continue works with zero accounts (Cash in hand always exists).
  - **1D · Choose how Thuttu tracks** (`tracking.tsx`):
    - Auto-SMS card (Recommended), UPI matching card (Optional) with a toggle and a "see how" sheet.
    - The activation note shows the exact time now in IST.
    - "Allow and start tracking" and "Skip — use manual entry only".
- **PIN storage** (`src/security/`):
  - Only a salted PBKDF2-SHA256 hash is stored, in SecureStore (Android Keystore). The PIN itself is never stored.
  - Rounds are measured on the phone so one check takes about 0.5 s (owner choice), within 20k–310k, and saved with the hash.
  - Constant-time comparison.
  - Packages: `@noble/hashes` 2.5.0 (owner approved).
- **Biometrics:** `expo-local-authentication` 58.0.3 (owner approved).
- **Resume:** the page is saved (`onboarding_step`). Closing the app mid-way reopens the same page, skipping Welcome. 1C drafts are saved as you type (`onboarding_draft`): nicknames, last 4, limit and day only.
- **Saving:**
  - 1C Continue saves the accounts. Going back and continuing again replaces them, with no duplicates.
  - The DB still refuses anything but 4 digits.
  - 1D sets `activation_ts = now` (older SMS ignored), `sms_enabled`, and `onboarded = true`, and clears the drafts.
- **Tests:** `onboarding.rules`, `onboarding.db`, `onboarding.ui`, and the updated `welcome` tests, 31 new in total.
  - PIN rules, mismatch and weak flow
  - PIN hash (salted, verify, wrong PIN, rounds limits)
  - last-4 sanitising (a pasted full number keeps only 4 digits)
  - draft validation and restore
  - save/replace/rollback in a real DB
  - finish settings
  - resume routes
  - IST activation time
  - the PIN sheet and page frame on screen
- **Checks:** typecheck ✅, lint ✅, tests ✅ (13 suites, 179 tests), Android bundle export ✅.

### Not done yet / differences from the design
- **SMS permission in Expo Go:** Expo Go can't be given SMS permission, so "Allow and start tracking" always falls back to manual mode with the message "SMS permission wasn't given…". This is the brief's denied-permission path. The real permission comes with Phase 9b in the APK.
- **UPI toggle:** saves your choice (`upi_tagging`) only. Opening Android's notification-access settings and reading UPI alerts is Phase 9b (APK only).
- **PIN strength in Expo Go:** about 0.5 s of JavaScript PBKDF2 (probably 20k–100k rounds). Phase 10 moves to native code at ≥ 310k rounds, and existing PINs upgrade on the next unlock (`needsUpgrade`).
- **Credit limit field:** shows the digits as typed ("50000"), not grouped ("50,000") while typing.
- **Card fields:** a billing date is required for cards (needed for bill cycles); the credit limit is optional. The due day is added later in Accounts (Screen 6).
- **The design's "Set PIN" button** uses 14 px text; ours uses the standard 15 px button text.

### New UI, needs review
- **Billing date picker** (`DayPickerSheet`): a sheet with a 1–31 grid. No design frame exists.
- **"Set a PIN to continue"** caption above the disabled Continue (1B), and "PIN is set" in green after saving.
- **"Saving your PIN…"** state in the PIN sheet while the hash is computed.
- **"Allow restricted settings" sheet** (1D "see how"): 3 numbered steps and a privacy note.
- **1C validation:** red field errors, plus "Finish or remove the highlighted account to continue".
- **Temporary page after setup** (`app/start.tsx`): shows the saved account count and SMS on/off, and has a dev-only "Reset setup and start again" button.

### How to see it on the phone
1. `npm start`, or press `r`, then scan the QR code. If you already finished setup once, tap **Reset setup and start again (dev)**.
2. **Welcome → swipe up → 1A.** Tap **Get started**.
3. **1B:**
   - Tap Heritage / Ocean and Day / Dark / System. The page changes instantly.
   - Tap **Set PIN**. Try 1234 (blocked), then 2580 + 2581 (mismatch), then a good PIN twice. "PIN is set" appears and Continue turns on.
   - If your fingerprint is set up, try the biometric toggle.
4. **1C:**
   - Type a nickname and 4 digits.
   - Switch to Credit card and watch the card art update.
   - Pick a billing date. Add another account, then delete one.
   - **Close Expo Go here and reopen.** It should come back to 1C with your typing.
5. **1D:**
   - The note shows today's time. Tap **see how**.
   - Tap **Allow and start tracking**. In Expo Go it falls back to manual with a message.
   - The temporary page shows how many accounts were saved.

## Screens 0, 2, 4, 3 and Home on real data (built together, 2026-12-10)
The owner asked for these 5 steps in one go. Home went straight to the database, so the "fixture data first" step was skipped.

### Done
- **Navigation:**
  - The app now lives in `app/(tabs)/`: Home, Ledger, Borrowed, Accounts, plus the centre + button (custom `TabBar`).
  - After onboarding (and on every later start) the app opens Home. `app/start.tsx` is now a dev-only tools page.
- **Screen 0 · App lock** (`src/components/lock/`), shown over the tabs:
  - **0A:** shown when biometrics are on; the fingerprint prompt opens by itself.
  - **0B/0C:** 4-digit PIN checked against the slow hash. A wrong PIN shakes the dots, vibrates (React Native `Vibration`, no new package), then clears.
  - **0D:** 5 wrong PINs pause 30 s, then 1 m, 5 m, 15 m. The count and pause are saved in settings, so closing the app does not skip the wait. Nothing is ever deleted.
  - **0E–0G Forgot PIN:** Android's own fingerprint / screen-lock check → choose a new PIN (weak and mismatched PINs blocked) → "PIN updated". Entries are untouched.
  - **0H:** the phone has no screen lock → Restore (arrives with Screen 8) · Try my PIN again · Erase all data (confirm first; deletes the database file, its key and the PIN, then starts at Welcome).
  - **Auto-lock:** Immediately / 1 min / 5 min (setting `auto_lock`). The fingerprint or phone-lock prompt itself never triggers a lock. Open sheets are hidden while locked.
- **Screen 2 · Home** (`app/(tabs)/home.tsx`), all from the database:
  - Greeting by IST time, eye (mask), Day/Dark flip, bell with the needs-review count (opens the Ledger filtered).
  - Hero: net = income − spent for the chosen month (month sheet, last 12 months). Income shows "incl. ₹X extra"; Spent is bank + cards + cash.
  - Quick actions: Extra money, Cash spend, Borrowed (open the Add sheet on that tab), Export (toast until Screen 8).
  - Borrowed due: unpaid total plus the part due this month.
  - Review banner, or "Tracking started…" when the month is empty.
  - My cards: credit cards with this cycle's unbilled spend of the limit and the due date; bank cards with this month's In / Out; Add card.
  - Insight vs last month (only when last month had spending and something changed by ≥ 5%).
  - Spending by category: All / Bank / Credit card, donut, rows with % (tap → Ledger filtered).
  - Recent 5 transactions; empty state with "Add your first manual entry".
- **Screen 4 · Add entry** (`src/components/add/AddEntrySheet.tsx`), one sheet with 4 tabs:
  - **Expense:** date (today and the 6 days before), Paid via (any account), the 7 most-used categories + More, note.
  - **Extra money:** sources (+ Add source, e.g. Appa), Received into (cash or bank, never a card). If a bank credit SMS with the same amount exists within a day, "Match an existing bank credit SMS" links to it instead of counting the money twice.
  - **Transfer:** Self-transfer / Card bill payment, From / To with swap. Always a transfer, never spending. A card bill must go to a credit card.
  - **Borrowed:** lender, repay by this month / next month / a day you pick. Saved in `borrowings`, never income or spending.
  - Errors under the amount, then a toast such as "Expense saved · −₹349.50 · Food and dining".
- **Screen 3 · Ledger** (`app/(tabs)/ledger.tsx`):
  - Oldest first (Date ↑ / ↓), grouped by IST day with the daily net.
  - Search: merchant, note, account, category or amount ("349.5", "₹349.50").
  - Chips: month, type (Debit / Credit / Self-transfer / Card bill), account, UPI app, category, Needs review, Clear all. Count / In / Out strip (transfers left out).
  - Empty and "no match" states.
  - **3B detail sheet:** amount, badges, date, source account, reference, capture method. You can edit merchant, category, payment mode, UPI app and note; turn on "Always assign X to Y" (merchant rule); set the classification (Normal / Self-transfer / Card bill). Delete asks first and is a soft delete.
- **Rules and tests:**
  - New domain files: `lockout.ts`, `home.ts`, `insights.ts`, `ledger.ts`, `addEntry.ts`, plus new date helpers.
  - Queries: `src/db/queries/ledger.ts`.
  - Tests:
    - `__tests__/screens.rules.test.ts` (25)
    - `__tests__/ledger.db.test.ts` (6, on a real migrated database)
    - `__tests__/screens.ui.test.tsx` (11: lock, lockout, Forgot PIN, 0H, Add sheet, Home, mask, Ledger, 3B)
- **Fixes found by the new tests:**
  - `InfoBox` now wraps plain text. Without that, 0H would have crashed.
  - The toast and PIN timers are cleared when the screen closes.
- **Checks:** typecheck ✅, lint ✅, tests ✅ (16 suites, 223 tests), Android bundle export ✅.

### Not done yet / differences from the design
- **Borrowed and Accounts tabs** are placeholders until Screens 5 and 6. Manage, Add card and the Borrowed due card open them.
- **Profile:** there is no name yet (Screen 7), so Home says "Welcome back" and the avatar shows a person icon instead of "BK".
- **Backup nudge** on Home waits for Screen 8 (backups).
- **Export** buttons show "arrives with Reports" until Screen 8.
- **Block screenshots / hide in recents** (setting on by default) needs `expo-screen-capture`, a new package. It will be asked for before Phase 10.
- **New fingerprint added on the phone:** the brief wants biometrics turned off until the next PIN entry. Detecting that needs native code (Phase 10).
- **Ledger:**
  - uses React Native's `SectionList`, not FlashList (no new package). Fine for a month of rows; revisit if it feels slow.
  - The design's "All modes" chip is left out (payment modes come from SMS in Phase 9).
  - The 3B "Link as borrowed repayment / extra money" row is left out; it comes with Screen 5.
- **Add sheet:** dates go back 7 days only (no calendar package). The time is the current time of day.
- **Delete:** asks to confirm instead of showing an Undo toast (the toast has no buttons).
- **Card due date** shows only when the card has a due day. 1C doesn't ask for it; Accounts (Screen 6) will.

### New UI, needs review
- **Option sheets** (month, filters, Paid via, From/To, all categories): a radio list in a sheet.
- **"New source" sheet** in Extra money.
- **"Erase everything?" confirm** (0H) and the **delete confirm** in 3B.
- **"Checking…"** under the PIN dots while the hash runs, and **"Not verified. Try again."** in 0E.
- **Placeholder Borrowed and Accounts tabs.**
- **The auto-lock line** in 0A follows the setting ("Locks as soon as you leave the app" for Immediately).

### How to see it on the phone
1. `npm start` (or press `r`), then scan the QR code in Expo Go.
   - If setup is already done you land on the **lock screen**. Enter your PIN.
   - To start over, long-press the Home avatar → **Reset setup and start again (dev)**.
2. **Lock:**
   - Switch to another app and come back: it locks (auto-lock is Immediately).
   - Try a wrong PIN: shake + vibration. 5 wrong PINs: the 30 s pause. Close Expo Go and reopen: the pause is still there.
   - **Forgot PIN?** → Verify (your phone's fingerprint or PIN) → new PIN twice → **Open Thuttu**.
3. **Add entries:** tap **+**. Add a cash expense, an Extra money entry, a card bill (if you added a card) and a Borrowed entry. Each one shows a toast.
4. **Home:**
   - Income, Spent and Net update.
   - The card shows the unbilled spend; Borrowed due shows the borrowed amount.
   - Tap the eye: every amount turns into ₹ •••••.
   - Tap the month pill to switch months.
5. **Ledger:**
   - Search "tea" or an amount; try the Type chip and Date ↑/↓.
   - Tap a row: edit the note or category, or set Self-transfer, then **Save changes**. Home totals follow.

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
- **Dev tools page** (`app/start.tsx`): dev builds only, opened by a long-press on the Home avatar.
- **Database error screen** (boot): shown if the encrypted DB can't open (key missing, no SQLCipher, migration failed), with "Try again". No design frame exists; built in the same style. Needs review.
- **Component gallery**: dev builds only, never in release.

## Known gaps
- **Haptics:** the PIN-error vibration (0C) uses React Native's built-in `Vibration` (no new package). It is a short buzz, not a fine haptic tick.
- **Animations in Jest:** Jest uses a small stand-in for Reanimated (`__tests__/mocks/reanimated.js`), because Reanimated 4.7 + Worklets 0.13 don't start under Jest. Animations are checked on the device, not in unit tests.
- **Current career role:** it can only be closed, not edited (strict append-only trigger). If typo fixes on the current role are wanted, decide in Screen 7.
- **Card due date:** always `due_day` of the month **after** the statement (brief §7.6), even when the due day is later than the statement day.
- **`npm audit`** reports warnings in dev-only tooling packages. Not addressed; none of them ship in the app.

## How to see Phase 0 on the phone (Expo Go)
One-time: install **Expo Go** from the Play Store. Put the phone and the PC on the same Wi-Fi. No USB cable or developer mode is needed.

Every time:
1. In this folder run `npm start`. A QR code appears in the terminal.
   - If the phone can't connect, stop with Ctrl+C and run `npm run start:tunnel`.
2. Open Expo Go on the S24 → **Scan QR code** → scan it. The first load takes about a minute.
3. The app opens on the placeholder screen. Tap **Open component gallery**.
4. Switch Ocean/Heritage, Day/Dark and the mask. Scroll through every component. Try:
   - the PIN keypad (2580 is accepted; any other PIN shakes)
   - the amount keypad
   - Open sheet and Show toast
5. In **Database check**, tap **Run check**. You should see "DEV · not encrypted (Expo Go test database…)" and "22 categories · 1 cash account".
6. To stop: Ctrl+C in the terminal, then close Expo Go.
