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
| Screen 6 — Accounts, cards, limits | 👀 Waiting for owner review | Built 2026-12-10 (frames 6A–6E, 6D = masked); also fixed the 1D SMS spinner |
| Screen 5 — Borrowed | 👀 Waiting for owner review | Built 2026-12-11 (frames 5A–5G); also the 3B link row and a Home "Borrowed due" fix |
| Screen 7 — Profile, career, settings | 👀 Waiting for owner review | Built 2026-12-11 with Screen 8 (frames 7A–7K; 7G screenshot toggle and reminders not built) |
| Screen 8 — Reports and backup | 👀 Waiting for owner review | Built 2026-12-11 (frames 8A–8G); also Home 2D reminder, Home/Ledger export, 0H restore |
| Phase 9a — SMS parser + "Paste sample SMS" test box | 👀 Waiting for owner review | Built 2026-12-11; 66 fake samples (HDFC, SBI, ICICI, Axis, Kotak), test page in Profile → SMS |
| Phase 9b — Native SMS reader | 👀 Waiting for owner review | Built 2026-12-11; dev APK from GitHub Actions; needs a phone check with real bank SMS |
| Extra — Ledger smart search (offline) | 👀 Waiting for owner review | Built 2026-12-16, owner asked for it before Phase 10 |
| Phase 10 — Polish, hardening and release APK | ⬜ | SQLCipher on, no INTERNET, hardening checklist below, APK built on Linux (GitHub Actions or EAS; decide then) |

---

## How we develop (since 2026-12-10)
- **Expo Go first.** The app runs in Expo Go on the Galaxy S24, loading code from this PC over Wi-Fi.
  - No Android Studio, no local native builds, no Windows admin settings.
- **Expo Go mode uses a plain test database** (`thuttuflow-dev.db`, not encrypted). Only fake test data goes in it.
  - The mode is chosen in `src/db/dbMode.ts`.
  - The real app (APK) always uses the encrypted `thuttuflow.db`. If SQLCipher is missing it stops with an error; it never falls back to plain.
- **SQLCipher is on in `app.json`** (`useSQLCipher: true`, since 2026-12-14). It has no effect in Expo Go, which keeps its plain test database; every APK opens the encrypted one.
- **Native code from Phase 9b:** the SMS reader is a local module (`modules/thuttu-sms`). Expo Go still runs everything else (`npm start`); real SMS needs the dev APK (`npm run start:dev`). SQLCipher is on from 2026-12-14 (see Phase 9b fix).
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
- **Encrypted-on-device proof** ("plain sqlite3 can't read the file"): moved to Phase 10, because Expo Go can't run SQLCipher. (SQLCipher itself is on in APKs since 2026-12-14.)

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
- **Borrowed and Accounts tabs** were placeholders here; built in Screens 5 and 6.
- **Profile:** there is no name yet (Screen 7), so Home says "Welcome back" and the avatar shows a person icon instead of "BK".
- **Backup nudge** on Home waits for Screen 8 (backups).
- **Export** buttons show "arrives with Reports" until Screen 8.
- **Block screenshots / hide in recents** (setting on by default) needs `expo-screen-capture`, a new package. It will be asked for before Phase 10.
- **New fingerprint added on the phone:** the brief wants biometrics turned off until the next PIN entry. Detecting that needs native code (Phase 10).
- **Ledger:**
  - uses React Native's `SectionList`, not FlashList (no new package). Fine for a month of rows; revisit if it feels slow.
  - The design's "All modes" chip is left out (payment modes come from SMS in Phase 9).
  - The 3B "Link as borrowed money repayment" row arrived with Screen 5. "Link to an extra money entry" (for credits) is still left out.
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

## Screen 5 — Borrowed money (built 2026-12-11)

### Done
- **5A · Borrowed tab** (`app/(tabs)/borrowed.tsx`):
  - **+ Add** and an **I borrowed / I lent** switch.
  - Patterned summary: total unpaid, Due this month (overdue included, the same rule as Home), Next month, Settled all-time.
  - **Active / Settled** tabs. Filter chips with counts: All, This month, Next month, Overdue. Overdue means the due date is before today (IST) and the entry isn't settled.
  - Each card shows initials, name, borrowed date and mode, a due badge (red border and "Was due…" when overdue), the amount left of the original, a repayment bar, the note, **Details** and **Pay / close**.
- **5B · Add** (`src/components/borrowed/BorrowSheet.tsx`):
  - Name with suggestions from past names (entry count and last date, or "Settled · month").
  - Amount, date (today and the 6 days before), plan (This month / Next month / Pick a date) with a "Due by…" hint, Cash or Bank / UPI, and a note.
  - **Bank / UPI:** if a bank credit SMS with the same amount is found within a day, it is shown with a "Link it" switch (on by default). Linking turns it into a `borrowed_in` transfer, so it never counts as income.
- **5C · Pay / close** (`src/components/borrowed/PaySheet.tsx`):
  - Full / Half / Custom. Custom can't be more than what's left. Half rounds up to the paisa, so two halves always close the entry.
  - **Paid as cash**, or **Paid via bank / UPI**. Bank lists bank debits from SMS in the last 14 days (card swipes excluded), best match first: same amount and the name in the payee. The picked debit becomes a `debt_repayment` transfer, never spending.
  - Settlement date and a note. Partial payments reduce what's left. At ₹0 the entry moves to Settled with that date and method.
- **5D Settled:** green tick, Settled badge, settled date, and how it was paid ("Paid via bank / UPI • HDFC" or "Paid as cash").
- **5E Empty**, **5F Masked** (every amount, % and bar hidden) and **5G I lent** (mirrored wording: "Total to get back", "Mark received", "Received all-time").
- **Details sheet** (`DetailsSheet.tsx`): amounts, dates, how it came in, note, and every payment.
- **3B Ledger detail:** **Link as borrowed money repayment** on bank and cash expenses picks an open borrowed entry and records the payment.
  - Rows already linked to borrowed money show "Linked to borrowed money" instead of the classification choices, so an edit can't turn them back into spending.
- **Ledger names:** "Debt repayment" / "Borrowed" badges, and "Borrowed money repaid / received" titles when there is no merchant. The Accounts "moved to your own accounts" line no longer includes debt repayments.
- **Bug fixed:** the "paid so far" query matched the wrong id (Drizzle prints column names without the table), so Home's "Borrowed due" could ignore payments. Fixed in both places, with a test.
- **Rules and tests:**
  - `src/domain/borrowed.ts`: buckets, summary, sort, initials, form, suggestions, pay amounts, debit ranking.
  - `src/db/queries/borrowed.ts`: list, payments, people, SMS credit match, repay debits, save, add payment.
  - `__tests__/borrowed.test.tsx` (18):
    - rules, including "Home Borrowed due = this screen's total"
    - real-DB linking and settling, with Spent and Income unchanged
    - lent kept apart
    - 3B "keep"
    - 5E, 5A/5D/5F, 5G, 5B, 5C (half, bank link, too much) and the 3B link row
- **Checks:** typecheck ✅, lint ✅, tests ✅ (18 suites, 255 tests), Android bundle export ✅.

### Not done yet / differences from the design
- **Reminders** (a local notification 3 days before the due date and on it) need `expo-notifications`, a new package. Not added; ask before adding.
  - For the same reason the 5G **"Remind me"** button is replaced by **Details**.
- **Lent money and SMS:** lent entries record cash or bank, but don't link bank SMS yet. Tagging the debit as "Money lent" needs two new transaction types (a database change). Planned for Phase 9a, when real SMS rows exist; until then no SMS rows exist in Expo Go anyway.
- **SMS linking** (5B credit, 5C debits) is built and unit-tested, but on the phone it only shows once Phase 9 brings SMS rows. Today it shows "No matching bank credit yet" / "No bank debits…".
- **Dates:** "Borrowed on" and the settlement date go back 7 days only. "Pick a date" picks a day of the month (this month, or next month if it has passed), as in the Add sheet. No calendar package.
- **Amount fields** use the standard ₹ input, not the design's large 24 px box (5B). The Pay sheet keeps the large box for Full and Half.
- **Edit or delete an entry** isn't in the design and isn't built. Details is read-only.
- `src/components/tabs/TabPlaceholder.tsx` is no longer used by any tab. It's kept until you OK deleting it.

### New UI, needs review
- **Details sheet** (no frame exists).
- **Bank credit SMS card** in 5B with the "Link it" switch, and its "no match" line.
- **"No bank debits…"** line in 5C, and the **"More than what's left"** error.
- **Empty Settled tab** text, and the **5G empty state** ("Nobody owes you money").
- **3B:** "Which borrowed entry does this repay?" picker and the "Linked to borrowed money" note.

### How to see it on the phone
1. `npm start` (or press `r`), scan the QR code and unlock. Tap the **Borrowed** tab: the empty state shows.
2. **Add borrowed money:** name "Karthik S", ₹4,000, This month, Cash → Save. Add a second one: type "Ka", and Karthik S is suggested.
3. Check that Home's **Borrowed due** shows the same total, and that Income and Spent didn't change.
4. **Pay / close** → Half → Mark as paid: the card shows "₹2,000 left of ₹4,000" and the bar. Pay / close again → Full: it moves to **Settled history**.
5. Tap the eye on Home, then come back: every amount on Borrowed is hidden.
6. Switch to **I lent**: add one, then **Mark received**.
7. **Ledger:** open a cash expense → **Link as borrowed money repayment** → pick the entry. The expense leaves Spent and the entry's "left" goes down.

## Screen 6 — Accounts, cards, limits (built 2026-12-10)

### Done
- **6A · Accounts tab** (`app/(tabs)/accounts.tsx`):
  - Header with the eye (mask) and month pill. The summary shows Money in, Money out and Card dues.
    - Money in and out add up every bank account's flow for the month.
    - Card dues add up each card's unbilled spend in its current cycle.
  - **Bank accounts:** SMS on/paused pill, Inflow / Outflow / Net for the month, a "₹X moved to your own accounts (not spending)" line, and **View in Ledger** (opens the Ledger filtered to that account).
  - **Credit cards:** card art alternates between the pattern and the gradient style. Each card shows:
    - unbilled spend and its cycle dates
    - a usage bar of the limit (teal under 30 %, amber from 30 %, red from 70 %)
    - "Bill on" and "Due" pills
    - **Log bill payment**
  - **Limits:** each category's spend against its monthly limit, highest % first (amber from 80 %, red from 100 %), with a legend and **Edit**.
  - Add bank and Add card. Home's **Add card** now opens Accounts with the Add card sheet already showing.
- **6B · Add / edit account sheet** (`src/components/accounts/AccountSheet.tsx`):
  - Bank / Credit card switch (new accounts only) with a live preview.
  - Fields: nickname, bank name, last 4 (digits only, counter; anything other than exactly 4 digits is refused), SMS keyword, SMS tracking toggle.
  - Cards also have a credit limit and statement and due days (1–31 picker).
  - **Archive** (when editing) asks first. It hides the account and keeps its history. The cash account can't be archived.
- **6C · Log bill payment sheet** (`src/components/accounts/BillSheet.tsx`):
  - From bank → card. Amount: Full (unbilled), Minimum (5 %, rounded up to a rupee) or Custom. Paid on: today and the 6 days before.
  - If a bank debit SMS from that bank with the same amount is found within a day, it is shown and turned into the card-bill transfer, so the money isn't counted twice. Otherwise a manual transfer is saved.
  - Always saved as a **transfer**, never as spending (shown on the sheet).
- **6E · Edit limits sheet** (`src/components/accounts/LimitsSheet.tsx`): per category "Set limit" → ₹ field, monthly total, Save (replaces the whole set).
- **Rules and tests:**
  - `src/domain/accounts.ts`: bank flows, card usage, minimum due, limit tones and rows, form validation, SMS keyword cleaning, bill amount.
  - `src/db/queries/accounts.ts`: save and archive account, budgets, SMS bill match, save bill payment.
  - `__tests__/accounts.test.tsx` (14): rules, real-DB queries, the SMS permission fix, 6A (including masked), the Add card intent, 6B, 6C and 6E.
- **Checks:** typecheck ✅, lint ✅, tests ✅ (17 suites, 237 tests), Android bundle export ✅.

### Fix in Screen 1 (1D)
- **"Allow and start tracking" kept spinning in Expo Go:** Expo Go can't hold the SMS permission, so Android's request never answered.
- **Fixed** (`src/platform/smsPermission.ts`):
  - In Expo Go the request is skipped. Setup finishes in manual mode with "Manual mode for now. SMS needs the installed app."
  - In the APK the request gives up after 60 s and falls back to manual.

### Not done yet / differences from the design
- **"Alert me at 80 % and 100 %"** toggle (6E) is left out. Alerts need `expo-notifications`, a new package; ask at Phase 9/10.
- **Card cycles** always show the current cycle. The month pill changes bank flows and limits only.
- **Bill "Paid on"** goes back 7 days only (no calendar package). The Custom amount is a plain ₹ field.
- **Bank flows count transfers** in Inflow and Outflow, and show transfers out on their own line as "not spending".
- **Account delete:** only Archive. Nothing is ever deleted.

### New UI, needs review
- **Bank name** field in 6B (optional).
- **Empty states** for banks, cards and limits.
- **"No credit limit set"** text on a card without a limit.
- **"Set limit"** flow in 6E (button turns into a ₹ field).
- **No bank account** note in 6C.
- **"Manual mode for now…"** message in 1D when running in Expo Go.

### How to see it on the phone
1. `npm start` (or press `r`), then scan the QR code and unlock.
2. Tap the **Accounts** tab.
   - Check the bank and card rows, then tap the eye: every amount turns into ₹ •••••.
   - Switch the month pill.
3. **Add card:** type a nickname and 4 digits, a limit, and statement and due days, then tap **Save card**. Also try Home → **Add card**.
4. Tap a card → change the due day → Save. Tap a card → **Archive**.
5. **Log bill payment** → pick Full / Minimum / Custom → Save. The Ledger shows a Card bill transfer, and Home's Spent doesn't change.
6. **Limits → Edit** → Set limit on Food → ₹5,000 → Save. The bar fills as you add Food expenses.
7. To check the 1D fix: long-press the Home avatar → **Reset setup and start again (dev)** → go to 1D → **Allow and start tracking**. It moves on at once.

## Screens 7 and 8 — Profile, settings, Reports and backup (built together, 2026-12-11)
The owner asked for both screens in one step.

### Done
- **New packages (owner approved "Add all 4"):**
  - `expo-print` ~58.0.9: makes the PDF on the phone.
  - `expo-sharing` ~58.0.24: opens the Android share sheet.
  - `@noble/ciphers` 2.5.0: AES-256-GCM for backups.
  - `fflate` 0.8.4: gzip for backups.
  - All four work in Expo Go and make no network calls.
- **Navigation:** the new pages are hidden tab routes inside `(tabs)`, so the app lock covers them:
  - `profile`, `reports`, `change-pin`, `rules`, `ignored`, `categories`.
  - Back returns to where you came from. Only Profile keeps the tab bar.
- **7A Profile** (`app/(tabs)/profile.tsx`):
  - Hero: monogram or icon, name, current title @ company, "Stored only on this phone".
  - Salary and experience cards (salary through `<Money>`, so the eye masks it).
  - Career timeline: current role first, archived roles below, salary growth line, "Add role".
  - Reports card.
- **Settings in Profile:**
  - **Appearance:** theme and Day / Dark / System.
  - **Security:** biometrics, auto-lock (Immediately / 1 / 5 min), Change PIN, hide amounts on open.
  - **SMS:** tracking start date (read-only), pause / resume auto-SMS, merchant rules, UPI tagging, ignored senders.
    - Resuming never reads SMS that arrived while paused.
  - **Money:** categories, limits (the 6E limits sheet).
  - **Data:** reports and backup, erase.
  - **Footer:** local storage size and app version.
- **7B Add role** (`RoleSheet`): Promotion or New company, salary with "% vs now", start month (past months only, after the current role).
  - Saving closes the current role at the month before and adds the new one, in one transaction.
  - The DB triggers still refuse any edit to an archived role and any delete.
- **7E Erase:** type ERASE, then your PIN or fingerprint. It deletes the DB, its key, the PIN and any cached export files, then restarts.
- **7F Change PIN** (`app/(tabs)/change-pin.tsx`): current PIN (with the same lockout as the lock screen), then new and confirm.
  - "Forgot it?" uses the phone's own screen lock.
- **7H Merchant rules** (`rules.tsx`): search, keyword → category, "used n×", delete, and "New rule" (keyword + category grid).
- **7I Ignored senders and spam** (`ignored.tsx`): one field.
  - Text that looks like an SMS header ("VK-PAYTMB") becomes a sender; anything else becomes a keyword.
  - Duplicates are refused.
- **7J Categories** (`categories.tsx`): Expense / Extra money tabs, up / down arrows to reorder, tap to edit, archived count.
- **7K Category sheet** (`CategorySheet`): preview, kind, name (max 24, no duplicates), 18 icons, 7 theme colour slots, Archive.
  - "Refund / cashback" has a system code and can't be archived.
- **8A Reports** (`app/(tabs)/reports.tsx`):
  - By month (the year pill picks the year; future months are dimmed), by year (the year before data shows "Before tracking"), or a custom range.
  - Account and card chips with Select all / Clear all.
  - "Include borrowed settlements", and a Date ascending / descending switch.
  - CSV or PDF.
  - Live preview: matches, income and spent (masked by the eye), file name and size.
  - **Download to phone:** saves into a folder you pick once (Android folder picker); the folder is remembered.
  - **Share:** opens the Android share sheet.
- **8B PDF statement:** header, Income / Spent / Net / count cards, a category donut with legend, the date-sorted table, and a borrowed-settlements section.
  - Footer: "Generated on device by Thuttu Flow. Nothing was uploaded."
  - Always printed in the Day colours of the current theme.
- **CSV:** UTF-8 with BOM, so Excel shows ₹ and names correctly.
  - Columns: Date, Time, Description, Account, Category, Type, Mode, UPI app, Debit, Credit, Note, Reference.
  - Then totals, then a separate borrowed-settlements block.
  - Cells starting with `= + - @` get a leading `'`, so a spreadsheet can't run them as formulas.
- **8C Range calendar** (`RangeSheet`): From / To boxes, a Monday-first month grid, future days disabled, "Apply · n days".
- **8D Empty state:** "No transactions in …". If the period is before SMS tracking began, it says so.
- **8F Encrypted backup** (`BackupSheet`):
  - Shows what's inside: transaction, account and borrowed counts, plus career and settings.
  - Password (min 8) with a 4-bar strength meter and show / hide.
  - Confirm, "can't recover" warning, optional hint (can't contain the password), and file name.
  - After the file is made: **Save to a folder** or **Share**. Saves `last_backup_ts` and `last_backup_size`.
- **Backup file format** (`src/domain/backup.ts`): `TFBK` + a readable header (date, app version, schema, KDF, hint), then gzip, then AES-256-GCM.
  - The key is PBKDF2-SHA256 with a random 16-byte salt. Rounds are measured to take about 1.5 s, between 100k and 600k.
  - The header is GCM associated data, so changing the hint or rounds breaks the file.
  - The header holds no counts or amounts.
- **What a backup leaves out:** the PIN, the DB key, the SMS queue (encrypted SMS bodies), lockout counters, the download folder, biometrics, onboarding drafts and backup dates.
- **8G Restore** (`RestoreSheet`): pick a `.thuttu` file, see its date, size and hint, enter the password, tick "I understand", then "Restore and restart".
  - All tables are replaced in **one transaction**. A wrong password, a damaged file or a bad row changes nothing.
  - A backup from a newer app version is refused.
  - The career triggers are dropped and re-created inside that transaction.
- **0H "Restore from a backup"** on the lock screen now works: restore, then set a new PIN (the old one is forgotten), then the app restarts locked.
- **Home:**
  - The avatar opens Profile (long-press still opens dev tools in dev builds).
  - The greeting shows your name. **Export** opens Reports.
  - **2D backup reminder:** shown when you have entries and the last backup is 30+ days old (or never).
    - "Remind me in 7 days" hides it for 7 days; ✕ hides it for 30.
    - It shows how many entries were added since the last backup.
- **Ledger:** the export button opens Reports.
- **Fix:** Ledger / Home / Reports rows kept losing their category name once that category was archived. `loadRows` now reads archived categories too.
- **Tests:** `__tests__/profile.test.tsx` (15) and `__tests__/reports.test.tsx` (24). They cover:
  - Career: durations, validation, close + add in one step, triggers still blocking edits and deletes.
  - Rules, ignored senders and categories: duplicate, reorder, archive, locked refund, history kept.
  - Periods, names, calendar, account filter, sort, preview (transfers and settlements never counted).
  - CSV escaping and formula guard, PDF HTML escaping with no links.
  - Password strength, 2D reminder rule.
  - Backup round-trip, wrong password, edited header, non-backup file, newer schema.
  - Dump without SMS bodies or device settings, restore into another DB, rollback on a bad row.
  - UI for 7H, 7I, 7J, 7K, 8A (with mask), 8D, 8F and 8G.
- **Checks:** typecheck ✅, lint ✅, tests ✅ (20 suites, 294 tests), Android bundle export ✅.

### Not done yet / differences from the design
- **Bill and due reminders:** not built. They need `expo-notifications` (a new package, not approved yet).
- **7G "Hide in recents / block screenshots" toggle:** not built. It needs `expo-screen-capture`; Phase 10 hardening handles it in the APK.
- **7I:** ignored senders show "Never read" instead of "Promotional offers · added 2 Dec". A description and date need a DB migration.
- **7I "Skipped this week"** stats are not shown; they arrive with the SMS parser (Phase 9).
- **7J reorder:** up / down arrows instead of drag (no drag package). The hint says so.
- **8E share sheet:** Android's own share sheet opens instead of the drawn 8-icon grid. Apps shown are the phone's.
- **"Saved to Downloads › Thuttu":** Android asks you to pick the folder the first time (e.g. make Downloads/Thuttu), then remembers it. Expo Go can't write to Downloads directly without that.
- **PDF size** in the preview is an estimate (~120 KB + 1.2 KB per row). The CSV size is exact.
- **Backup button text:** "Export encrypted backup" / "Restore backup" sit on one line each instead of two.
- **Backup in Expo Go:** PBKDF2 runs in JavaScript, so making or opening a backup takes 1–3 s with a spinner.
- **Ledger export** opens Reports on this month; it does not carry the Ledger's filters.
- **Current career role** still can't be edited (strict append-only); a new role closes it.

### New UI, needs review
- **Name sheet** (edit your name on Profile).
- **New rule sheet** (7H).
- **Empty texts:** no rules, no ignored senders or keywords.
- **"Backup ready" step** (Save to a folder / Share) after creating a backup.
- **"No backup yet"** line on Reports, and the 2D card's "No backup yet" title when you never backed up.
- **Restore errors:** not a backup, newer version, wrong password, damaged file.
- **0H restore** then new PIN.

### How to see it on the phone
1. `npm start` (or press `r`), scan the QR code and unlock.
2. **Profile:** tap the avatar on Home.
   - Tap the pencil to add your name; Home's greeting changes.
   - **Add role:** add a first role, then a promotion with a later start month. The first one moves to archived.
   - Try the toggles, auto-lock, Change PIN (old PIN, new, confirm), and the theme switch.
3. **Rules / Ignored / Categories:** from the SMS and Money groups.
   - Add a rule, add "VK-PAYTMB" and "lottery".
   - Move a category up, then edit or archive one.
4. **Reports:** Home → **Export** (or Profile → Reports).
   - Switch By month / By year / Custom range, untick accounts, tap the eye, flip CSV / PDF.
   - **Download to phone:** pick or create a folder (e.g. Downloads/Thuttu) once.
   - **Share:** pick any app, e.g. Files or Gmail drafts.
5. **Backup:** Reports → **Export encrypted backup** → password twice → Create → Save to a folder.
6. **Restore:** Reports → **Restore backup** → pick the file → password → tick → Restore and restart. Try a wrong password first: nothing changes.
7. **2D reminder:** it shows on Home if you have entries and no backup yet. "Remind me in 7 days" hides it.

## Phase 9a — SMS reader + "Test the SMS reader" box (2026-12-11)

### Done
- **Banks:** HDFC, SBI, ICICI, Axis, Kotak and their credit cards. This is the brief's default list; the owner didn't pick one, so it is recorded in DECISIONS.md as changeable.
- **Reader** (`src/sms/`, pure TypeScript, no DB):
  - **`banks.ts`:** bank and card sender headers (e.g. AD-HDFCBK, VM-SBICRD, JD-ICICIT-S), plus the user's own per-account "SMS keyword".
  - **`parse.ts`:**
    - **Dropped as junk:** OTPs and security codes, offers and promos, balance-only alerts, failed or declined transactions.
    - **Also dropped:** reminders and requests ("is due", "will be debited", "has requested money"), and card-issuer "payment received" messages (the bank's SMS records the bill).
    - **Reads:**
      - the amount in paise (Rs / INR / ₹ / no currency as in SBI's "debited by 420.0"), skipping balances and limits
      - debit or credit
      - masked last-4 groups only, never phone numbers
      - mode (UPI / IMPS / NEFT / RTGS / ATM / Card / Auto-debit / Cheque / NetBanking)
      - the reference (UTR, UPI ref, RRN)
      - merchant or payee (name or VPA)
      - the date and time written in the SMS
  - **`classify.ts`:** the brief's pipeline:
    - **Gates:** the activation time; ignored senders and spam words; accounts whose SMS tracking is off.
    - **Account by last 4:** no match means "Unknown •••• 1234" and review.
    - **Card swipe:** spending on that card.
    - **Card bill from a bank:** bank → card transfer, not spending.
    - **Money between your own banks:** self-transfer.
    - **Salary:** income, Salary.
    - **Refund or reversal:** income, Refund / cashback.
    - **Other debits:** category from your merchant rules, otherwise Uncategorized with review.
    - **Other credits:** income with review (you pick the source).
- **Ingest** (`src/db/queries/sms.ts`):
  - **Duplicates:** the key is the reference, or debit/credit + amount + last 4 + 2-minute time. Reading the same SMS again saves nothing (idempotent).
  - **Self-transfer seen by both banks:** saved once.
  - **Manual twin:** if you already entered the same amount on the same account within ±1 day, your manual row stays and the SMS row is stored hidden and linked to it, so nothing is counted twice.
  - **Batches:** `ingestBatch` (for the real inbox in 9b) also moves `sms_checkpoint_ts`.
  - **The SMS text is never stored**, only the fields above.
- **"Test the SMS reader" page** (`app/(tabs)/sms-test.tsx`, Profile → SMS → Test the SMS reader):
  - Sender + message box, or 9 sample buttons.
  - "Read SMS" shows Will be saved / Will be skipped (with the reason) and every field.
  - "Save to ledger" runs the real pipeline, so a second save says "Already saved".
  - In Expo Go tracking is off, so the page skips the date gate and says so.
- **Samples:** 66 fake SMS in `src/sms/fixtures/samples.ts`: debits, credits, cards, bills, self-transfers, salary, refunds, 30 that must be dropped, and an unknown account.
- **Tests:**
  - `__tests__/sms.test.ts` (85): every sample, the reader pieces, and the DB rules (idempotent re-run, rules, nothing saved for junk, card bill, self-transfer pair, manual twin, unknown account, batch + checkpoint).
  - `__tests__/smsTest.ui.test.tsx` (2).
- **Test setup:** the Jest per-test timeout is now 20 s (was 5 s). The big screens suite passed alone but timed out when all 22 suites ran at once on this PC.
- **Checks:** typecheck ✅, lint ✅, tests ✅ (22 suites, 381 tests), Android bundle export ✅.

### Not done yet / known gaps
- **Real SMS formats:** the samples are written from public formats, not the owner's real messages. Some real wordings will parse poorly until real (anonymised) samples are added. Unsure rows go to "Needs review" rather than being dropped.
- **Unknown account:** was shown as a note "Account ••1234 isn't added yet". Since 2026-12-15 such SMS are skipped instead (see Phase 9b).
- **Reading the inbox and live SMS:** built in Phase 9b (see below).
- **UPI app tagging** from GPay / PhonePe / Paytm notifications: built in Phase 9b.
- **"Skipped this week" counts** on 7I: need the 9b reader to count skipped SMS.
- **Lent money ↔ bank SMS link** (noted in Screen 5): still not built. It needs two new transaction types (a DB change); ask before adding. A bank debit for money you lent shows as spending with "Needs review" for now.

### New UI, needs review
- **The whole "Test the SMS reader" page.** No design frame exists; it is built from the existing input, chip, card and info styles.

### How to see it on the phone
1. `npm start` (or press `r`), scan the QR code and unlock.
2. Profile (Home avatar) → **SMS** group → **Test the SMS reader**.
3. Tap a sample (e.g. `hdfc-upi-sent`) → **Read SMS** → check the fields.
   - It will say "Unknown •••• 4821" unless you have an account with those last 4 digits; add one in Accounts to see it match.
4. **Save to ledger** → open the Ledger: the row is there with "Needs review". Tap Save again: "Already saved".
5. Try `otp-hdfc-card` or `promo-loan`: "Will be skipped" with the reason.
6. Paste your own bank SMS (change the digits first) and see how it reads. Send me any it gets wrong.

## Phase 9b — Native SMS reader (2026-12-11)

### Done
- **Dev APK** (owner chose: GitHub Actions, development build, debug key):
  - `.github/workflows/android-dev-build.yml` runs on Ubuntu. It runs typecheck and tests, then `expo prebuild` and `gradlew assembleDebug`.
  - It checks that the merged manifest has READ_SMS, RECEIVE_SMS and the UPI listener, then uploads `app-debug.apk`, which is kept for 7 days.
  - It runs by hand (Actions → Android dev build → Run workflow) and on pushes to main that change native files.
  - Signed with the standard debug key made fresh on the runner. No keystore or secret anywhere; the owner's release key is Phase 10.
  - New package `expo-dev-client` ~58.0.22, approved by the owner's choice of a development build. It lets the APK load JavaScript from this PC like Expo Go does.
  - New scripts: `npm run start:dev` and `npm run start:dev:tunnel`. `npm start` still opens Expo Go.
- **Native module** `modules/thuttu-sms` (Kotlin, Android only, found by Expo autolinking):
  - **Inbox catch-up:** reads inbox SMS newer than a given time, from bank senders only. The app passes every known bank header plus each account's own SMS keyword. Personal SMS never reach JavaScript.
  - **Live:** while the app is open, a new bank SMS sends a signal with the sender and time only, no text. The app then reads it from the inbox after 3 s, and again at 15 s if the SMS app was slow to save it.
    - This way every SMS has one source and one time, so the 2-minute duplicate key can't split it in two.
    - The receiver only accepts broadcasts from the system (`BROADCAST_SMS`).
  - **UPI tagging** (optional): a notification listener keeps only which UPI app posted a notification and when, for 2 days. It covers GPay, PhonePe, Paytm, BHIM, CRED and Amazon Pay, and never reads the notification text.
    - It runs only after the user gives "Notification access" in Android settings. Turning the toggle on opens that page; turning it off clears the list.
  - Permissions READ_SMS and RECEIVE_SMS come from the module's manifest. Release still removes INTERNET.
- **App side:**
  - `src/platform/smsNative.ts`: the bridge. It is `null` in Expo Go and tests, so the app stays manual there.
  - `src/sms/sync.ts`:
    - `catchUp` reads from max(activation time, last resume, checkpoint − 5 min) and runs the 9a pipeline (`ingestBatch`). Re-reading the overlap saves nothing twice.
    - It also drops anything older than that from the reader, so old SMS are ignored even if Android returns them.
    - A UPI payment SMS gets the UPI app nearest in time, within ±3 minutes.
  - `src/sms/useSmsSync.ts` (in the tabs layout): catch-up on open, on return to the app and after live signals. Home and Ledger refresh at once.
  - **1D "Allow and start tracking"** now gets the real permission in the APK.
  - **Profile → Auto-SMS → Resume** asks for the permission again. If it is refused, tracking stays paused with a message.
    - Resuming sets a new `sms_floor_ts`, so SMS from the paused time are never read, even within the 5-minute overlap.
- **Tests:** `__tests__/smsSync.test.ts` (12) covers:
  - the read window (activation, resume floor, overlap) and the sender list
  - UPI matching
  - the gates (no module, tracking off, no permission, not started)
  - idempotent re-reads and the checkpoint
  - dropping old SMS from a misbehaving reader
  - UPI tags on and off, and the UPI switch
  - the hook: catch-up on open, live signal → catch-up, listener removed on close
- **Checks:** typecheck ✅, lint ✅, tests ✅ (23 suites, 393 tests), Android bundle export ✅. Autolinking finds `thuttu-sms` and `expo-dev-client`. **First APK built 2026-12-14** (GitHub Actions run 49287049540): the first two runs failed in the Gradle build (`catch (_: …)` in Kotlin, fixed). The run now posts any Gradle error as a public annotation, because full logs need a login.

### Fix (2026-12-14): SQLCipher switched on
- Every APK (not Expo Go) opens the encrypted database. With SQLCipher off, the first dev APK would have stopped on the "Database error" screen. The owner chose to switch it on now (option A) rather than give dev APKs a plain database.
- `app.json`: `useSQLCipher: true`. The workflow checks the flag reached `android/gradle.properties`.
- On first open the app makes a random 32-byte key, keeps it in the Android Keystore (SecureStore), and checks `PRAGMA cipher_version`; without SQLCipher it stops with an error and never falls back to a plain file.
- Still to prove on the phone (Phase 10 checklist): a copied database file can't be read without the key.

### Changes after the first phone test (2026-12-15)
- **The phone test worked:** a real ICICI credit SMS was read and shown on Home.
- **Two problems seen:** a ₹1 self-transfer CUB → ICICI showed as ₹1 income, and the CUB debit was missed.
  - CUB wasn't a known bank, so its SMS were never read.
  - The ICICI account wasn't added, but its credit was saved anyway (the old "unknown account" rule).
- **Fixes (owner approved):**
  - **SMS for accounts not added in Accounts are now skipped** (reason "unknown_account"), and so are SMS that name no account and match no account keyword. The "Account ••1234 isn't added yet" note is gone. DECISIONS.md updated.
  - **City Union Bank added** (headers CUBANK, CUBLTD, CUBSMS: a guess until the owner confirms the real sender name).
  - Tests: skipped credit into an un-added account, skipped SMS with no account, CUB debit saved on the added CUB account.
- JavaScript only: no new APK needed. Restart `npm run start:dev` and reload the app.
- **3-digit banks (ICICI):** ICICI SMS show only 3 digits ("Acct XX123").
  - The owner didn't want to type a 4th digit they don't know, so the digits field now takes **"X" + 3 digits** (e.g. `X123`), as the SMS shows it, or 4 digits as before.
  - Database migration `0002_accounts_last3`: the accounts table is rebuilt to allow `X` + 3 digits. It runs inside drizzle's single transaction, so the rows are copied aside, the table swapped, and the rows put back, with foreign-key checks deferred to COMMIT. A test runs it on an "old phone" database with linked transactions.
  - The backup schema version moves to 3 by itself (older app versions will refuse newer backups with a clear message).
  - **Matching:** exact digits win ("4123" = "4123", "X123" = "123"). Otherwise saved "4123" also matches an SMS "123", and saved "X123" matches an SMS "…4123". Only 3 digits right after an x / * mask count, so "SMS BLOCK 123" or an OTP never match.
  - **Typing:** the field uses a keyboard with letters (Android "visible-password": number row, no suggestions), so X can be typed. "*123" and "XX123" become "X123". Help text: "If your bank SMS shows only 3 digits, type X and those 3 (e.g. X123)." **New UI detail, needs review.**
  - Two ICICI 3-digit samples added (68 samples).
- **Still true:** a transfer to your own bank that isn't added shows as spending on the added side. Add both accounts and it becomes a self-transfer.

### Differences from the brief
- **No `pending_sms` queue.** The brief stored live SMS encrypted in `pending_sms` for later. Instead, the inbox itself is the queue: SMS that arrive while the app is closed are read by the next catch-up. No SMS text is ever written by the app, not even encrypted. The table stays in the schema, unused (removing it is a migration; ask first).
- **No reading while the app is closed** (brief: optional WorkManager job, "not needed for v1"). New SMS show up when you next open the app.

### Not done yet / known gaps
- **Not checked on the phone yet.** This needs the APK and real bank SMS.
- **"Allow restricted settings":** Android 13+ may block SMS permission and/or Notification access for apps installed from a file. If the permission dialog doesn't show or the switch is greyed out: App info → ⋮ → Allow restricted settings, then try again. (The 1D "see how" sheet already explains this for UPI.)
- **Real SMS formats:** as in 9a, wordings the samples miss go to "Needs review" or are skipped. Use the test page and send me any it gets wrong.
- **"Skipped this week" counts** on 7I: still not counted.
- **Lent money ↔ bank SMS link:** still not built (needs a DB change; ask first).
- **Installing the dev APK replaces nothing in Expo Go,** but it is a different app install from any later release APK. The release APK (Phase 10) is signed with the owner's key, so the dev APK must be uninstalled first, which erases its fake data (owner agreed).

### New UI, needs review
- None. A new message "SMS permission wasn't given, so tracking stays paused." appears after a refused Resume.

### How to see it on the phone
1. Push to GitHub (done with this step). On github.com → the repo → **Actions** → **Android dev build** → it runs on its own; or press **Run workflow**. It takes about 15–25 minutes.
2. Open the finished run → **Artifacts** → download `thuttuflow-dev-apk` (a zip), unzip it on the phone → install `app-debug.apk`. Allow "Install unknown apps" for your browser or file manager when asked.
3. On the PC: `npm run start:dev` (or `npm run start:dev:tunnel` if the phone is on another network). Open **Thuttu Flow** on the phone. It shows the dev launcher: pick the PC's server or scan the QR.
4. Go through onboarding (fake data only). On 1D tap **Allow and start tracking**, then allow SMS. If no dialog appears, see "Allow restricted settings" above.
5. Wait for a real bank SMS (or make a small UPI payment). With the app open it shows in Home and Ledger within a few seconds. With the app closed it shows the next time you open it.
6. Optional: Profile → **UPI app notification tagging** on, give Notification access, make a GPay/PhonePe payment: the row shows "UPI · GPay".
7. Older SMS (before activation) never appear.

## Extra — Ledger smart search, offline (2026-12-16)
The owner asked for "AI-like" search: describe what you want in plain words. Built **without** an AI model or the internet (owner chose the offline option; a cloud AI would break the no-network rule).

### Done
- **Same search box on the Ledger**, placeholder "Search or ask: “petrol in October”". Plain words become filters:
  - **Categories:** your category names first, then unique words of those names ("gym", "groceries", "refund"), then a built-in English word list (`src/domain/searchWords.ts`: food, lunch, biryani → Food; petrol, diesel, auto, toll → Fuel; electricity bill, recharge → Bills; medicine → Health …). English only (owner: no Tamil/Hindi words; add your own words as categories or rules).
    - "food bills" means Food; "bills" alone means Bills and utilities.
    - A renamed or removed category is never guessed.
  - **Shop names** (your rules in Profile → Rules, then built-in: Swiggy, Zomato, HPCL, BPCL, Indian Oil, Uber, Amazon, Airtel …) are searched as text, so "swiggy" shows Swiggy only. Their usual category is offered: "swiggy usually goes in Food and dining · See all Food and dining".
  - **Dates:** `october`, `oct 2025`, `5 oct`, `1 oct to 15 nov`, `1 to 15 oct`, `1/10 to 15/11`, `nov to feb`, `today`, `yesterday`, `this week` (from Monday), `last week`, `last month`, `last 10 days`, `in 2025`. A month without a year is the most recent one. A date may cross months: the Ledger then loads that whole range and the month chip shows it.
  - **Amounts:** `above 500`, `more than 2k`, `under 1,000`, `less than 1 lakh`, `between 200 and 800`.
  - **Type:** spent / paid (expenses only: never transfers, card bills or borrowed money), received / income, card bill, transfer, needs review.
  - **Accounts:** nickname, or digits (`cub`, `4821`, `x888`); "card" when you have one card.
  - **Anything else** is a plain text search, as before (merchant, note, account, category, amount); every word must match.
- **"Understood" chips** under the box show what was read; tapping one removes those words from the search.
- **"Where do I put …" card:** "where do i put gym fees", "which category for biryani" → "Goes in Health and gym" + **Add an entry here** (the Add sheet opens with that category picked). Unknown things say so and point to Rules.
- Chip filters picked by hand win over the search. The privacy eye masks amounts in chips.
- Files: `src/domain/smartSearch.ts` (pure reader + `smartFilterRows` + `removePart`), `src/domain/searchWords.ts`, Ledger screen, Add sheet store (`categoryId` option).
- Tests: `__tests__/smartSearch.test.ts` (28) and one Ledger UI test. Checks: typecheck ✅, lint ✅, tests ✅ (24 suites, 432 tests), Android export ✅. No new package, no DB change, no new APK.

### Known gaps
- It understands only the words in its list plus your categories, rules and account names. It does not understand full sentences or spelling mistakes.
- When a category is found, other unknown words are not searched ("food ganesh" shows all Food). Shop names are always searched.
- Home has no search box; search is on the Ledger only.

### New UI, needs review
- The "Understood" chip row and the "Goes in …" / "usually goes in …" card. No design frame; built from the existing chip, card and button styles.

### How to see it on the phone
1. Restart `npm run start:dev` (or `npm start` in Expo Go) and reload.
2. Ledger → search box → try `petrol october`, `food above 300`, `1 oct to 15 oct`, `where do i put gym fees`, `swiggy`.
3. Tap a chip under the box to remove that part. On "Goes in …", tap **Add an entry here**.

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
- **Current career role:** it can only be closed, not edited (strict append-only trigger). Kept that way in Screen 7; say if typo fixes on the current role are wanted.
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
