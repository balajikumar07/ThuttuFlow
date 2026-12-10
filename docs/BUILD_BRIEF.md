# Thuttu Flow — Build brief (React Native)

This is the single source of truth for building Thuttu Flow. The look lives in `design/thuttuflow-screens.html`; this brief defines how each screen works, the data behind it and the business rules. When the design and this brief disagree on behaviour, follow the brief. When they disagree on looks, follow the design and flag it.

---

## 1. Product in one paragraph

Thuttu Flow tracks an Indian user's money without ever leaving the phone. It reads bank and card SMS (Android) to log transactions automatically, and lets the user add cash spends, "extra money" (from Appa, bonus, freelance…), transfers and card bills by hand in under 5 seconds. It keeps borrowed money apart from spending, shows credit-card cycles and monthly category limits, keeps an append-only career and salary timeline, and exports CSV and PDF statements plus a password-encrypted local backup. Two themes (Ocean, Heritage), each with Day and Dark modes. Privacy eye masks all amounts.

**Platforms:** Android first (SMS needs Android). On iOS the app works in manual-only mode, so hide every SMS and UPI-notification control there.

---

## 2. Tech stack (decisions)

Before installing, verify the current stable versions and New Architecture support. Ask the user before adding anything not listed.

| Concern | Choice | Notes |
|---|---|---|
| App framework | **Expo (current stable SDK) with a development build** (`expo prebuild`, not Expo Go) | Custom native code is needed for SMS. |
| Language | TypeScript, `strict: true` | |
| Navigation | Expo Router (or React Navigation): a tab layout plus stack and modal routes | 4 tabs + centre FAB, as in the design. Profile opens from the Home avatar. |
| Bottom sheets | `@gorhom/bottom-sheet` | Add entry, details, borrowed, account, bill, role, share, backup, date picker. |
| Animation | `react-native-reanimated`, `react-native-gesture-handler` | Swipe-up on Welcome, PIN shake, sheet motion. |
| Icons | `lucide-react-native` + `react-native-svg` | The HTML uses Lucide at 1.75 stroke. |
| Patterns and charts | `react-native-svg` | Port `oceanPat`/`heritagePat` (hero, card, lock) and the donut from the HTML as SVG components. |
| Font | Inter via `expo-font` | Tabular numbers for amounts. |
| Local database | **`expo-sqlite` with SQLCipher enabled** + **Drizzle ORM** (schema, migrations, typed queries, live queries) | Encrypted at rest. |
| DB key and PIN storage | `expo-secure-store` (Android Keystore) | See §5. |
| Biometrics | `expo-local-authentication` | |
| Screen privacy | `expo-screen-capture` (block screenshots and recents preview), user-toggleable | |
| UI state | Zustand (theme, mode, mask, lock state, sheet state) | Data comes from DB queries, not from a global store. |
| Dates | `date-fns` + `date-fns-tz`, Asia/Kolkata | |
| Crypto (PIN hash, backup) | `react-native-quick-crypto` (PBKDF2 / scrypt, AES-256-GCM, random bytes); Argon2id if a maintained RN lib exists | |
| SMS read / receive | **Custom Expo Module (Kotlin)**: inbox query + `SMS_RECEIVED` BroadcastReceiver | §6. |
| UPI app notification tagging | Custom Expo Module (Kotlin) `NotificationListenerService` | Optional helper, off by default. |
| CSV / PDF / share | `expo-file-system` (Storage Access Framework to save in Downloads), `expo-print` (HTML → PDF), `expo-sharing` | |
| Backup file pick | `expo-document-picker` | |
| Tests | Jest + React Native Testing Library; Maestro for E2E flows later | |
| Lint and format | ESLint + Prettier | |

**Folder layout (suggested)**
```
app/                 routes (Expo Router): (tabs)/home, ledger, borrowed, accounts; profile, reports, welcome, lock, onboarding
src/theme/           tokens.ts (4 sets from TK), chartPalettes.ts, typography.ts, ThemeProvider
src/components/      Money, Card, Chip, Segmented, Toggle, Tile, Badge, Input, Keypad, Sheet, Toast, TabBar, Patterns/
src/db/              schema.ts, migrations/, client.ts, queries/*.ts
src/domain/          money.ts, dates.ts, ledgerRules.ts, budgets.ts, borrowed.ts, career.ts, reports.ts, backup.ts
src/sms/             parser/ (bank templates, filters), dedupe.ts, ingest.ts, fixtures/
modules/thuttu-sms/   Expo native module (Kotlin)
docs/                this brief, PROGRESS.md
design/              thuttuflow-screens.html (+ assets)
```

---

## 3. Design system (port from the HTML first)

Source: the `<style>` block and the `TK`, `CH`, `CHD`, `BRAND_LIGHT`, `IP` objects in `design/thuttuflow-screens.html`.

- **Tokens:** the same names in all 4 sets (ocean or heritage × day or dark):
  - Surfaces: `canvas, surface, subtle, border, strong`
  - Text: `ink, sub, muted`
  - Brand: `brand, onBrand, brandSoft, link`
  - Money and status: `inc, incSoft, exp, expSoft, warn, warnSoft, xfer, xferSoft`
  - Insight card: `insBg, insInk, insAc`
  - Shadows: `shadow, navSh`

  Copy the hex values exactly. Components read tokens through `useTheme()` and never use hex directly. The only exceptions are the fixed pattern art and the Screen W image.
- **Chart palettes:** `CH` (day) and `CHD` (dark) per theme, 7 category slots.
- **Type scale:** hero 34/700, title 22/600, section 16/600, body-strong 15/500, body 14/20, caption 12/500, micro 11/600.
- **Spacing and shape:**
  - 8pt grid; screen padding 16.
  - Radius: card 18, sheet 24, button 14, input 12, pill 999.
  - Phone layout reference: 375×812.
- **Amounts:**
  - `<Money paise={…} sign="auto|plus|minus|none" kind="inc|exp|xfer|neutral" />`.
  - Formats ₹ with Indian grouping and shows paise only when non-zero (₹349.50, ₹1,24,500).
  - Colour: income green (`inc`), expense red (`exp`), transfer neutral (`xfer`) with no sign and a ⇄ icon.
  - When the privacy mask is on, it renders `₹ •••••` everywhere. Salary on Profile renders blurred.
- **Theme and mode:**
  - Theme is stored in settings (`ocean` | `heritage`). Mode is `day` | `dark` | `system`.
  - Changing either re-themes the whole app instantly. Set the Android status-bar and navigation-bar colours too.
- **Shared components to build in Phase 0:**
  - Card, Button (primary, secondary, ghost), Chip (on/off with caret), Segmented (seg2), Toggle, Tile, Badge, Input (label, prefix, counter, help, error), Keypad (PIN) and AmountKeypad (Add entry).
  - BottomSheet wrapper, Toast, TabBar with centre FAB, StatusBar handling, Money.
  - Patterns: OceanPattern and HeritagePattern, each with hero, card and lock variants.
  - Donut chart, progress bar.

---

## 4. Data model (SQLite via Drizzle)

All money is in integer paise. All times are UTC epoch ms; display them in Asia/Kolkata. Soft-delete with `deleted_at` where noted.

**settings** (key → value)
- `theme`, `mode`, `mask_default`
- `activation_ts`: set once, when tracking starts in onboarding 1D
- `sms_enabled`, `upi_tagging`
- `auto_lock`: `immediate` | `1m` | `5m`
- `biometric_enabled`
- `sms_checkpoint_ts`
- `last_backup_ts`, `onboarded`

**accounts**
- `id`, `type` (`bank` | `card` | `cash`), `nickname`, `bank_name`
- `last4`: exactly 4 digits; null for cash
- `sms_keyword` (e.g. HDFCBK), `sms_tracking` (bool)
- `credit_limit`, `statement_day` (1–31), `due_day` (1–31): cards only
- `created_at`, `archived_at`
- Create one `Cash in hand` account automatically.

**categories**
- `id`, `kind` (`expense` | `extra`), `name`, `icon` (Lucide name), `color_slot` (0–6), `sort`, `is_default`, `archived_at`
- **Seed expense categories:** Food & dining, Groceries, Fuel & commute, Travel, Bills & utilities, Rent, Shopping, Health & gym, Entertainment, Personal, Other
- **Seed extra-money sources:** Freelance, Bonus, Gift, Refund / cashback, Interest, Other.
  - Personal sources (Appa, Amma, a relative's name…) are added by the user through "+ Add source", never seeded.
- **System categories:** Salary, Transfer, Card bill, Debt repayment, Uncategorized (Needs review)

**transactions** (the ledger)
- **Identity and amount:**
  - `id`, `kind` (`expense` | `income` | `transfer`)
  - `subtype` (`null` | `card_bill` | `self_transfer` | `debt_repayment` | `borrowed_in`)
  - `amount` (paise > 0, never signed)
- **When and where:** `occurred_at`, `account_id`, `to_account_id` (transfers)
- **Details:**
  - `category_id`, `merchant`, `note`
  - `mode` (UPI, Debit card, Credit card, NEFT, IMPS, Cash, Bank credit…), `upi_app` (GPay / PhonePe / Paytm / null)
- **SMS link:**
  - `source` (`sms` | `manual`)
  - `ref`: UTR or auth code, from the SMS
  - `dedupe_key`: unique
  - `needs_review` (bool)
  - `linked_tx_id`: a manual entry linked to its SMS twin
- **Housekeeping:** `created_at`, `updated_at`, `deleted_at`

**merchant_rules:** `id`, `keyword` (case-insensitive contains), `category_id`, `created_at`

**ignored_senders:** `id`, `type` (`sender` | `keyword`), `pattern`

**budgets:** `category_id`, `monthly_limit` (paise). One row per category, applies to every month.

**borrowings**
- `id`, `direction` (`borrowed` | `lent`), `person`
- `amount`, `borrowed_on`, `due_date`, `plan` (`this_month` | `next_month` | `custom`)
- `received_via` (`cash` | `bank`), `note`
- `status` (`active` | `settled`), `settled_on`

**borrow_payments:** `id`, `borrowing_id`, `amount`, `paid_on`, `method` (`cash` | `bank`), `linked_tx_id`, `note`

**roles** (append-only)
- `id`, `company`, `title`
- `start_month` (YYYY-MM), `end_month` (YYYY-MM or null for the current role)
- `monthly_salary`, `note`, `created_at`
- Enforce read-only on archived rows in the domain layer, and with a SQLite trigger if practical.

**pending_sms** (native ingest queue): `id`, `received_at`, `sender`, `body_encrypted`, `processed`. Delete the body right after parsing.

---

## 5. Security, app lock and "forgot password"

There is **no server and no account**, so there is no "forgot password" email. Thuttu Flow has two different secrets and they recover differently.

### 5a. App-lock PIN (4 digits) + biometrics — recoverable
- **Where the data key lives:**
  - The SQLCipher database key is 32 random bytes, generated at install and stored in `expo-secure-store` (Android Keystore).
  - The key is **not** derived from the PIN, so forgetting the PIN never loses data.
- **How the PIN is stored:**
  - A salted slow hash (PBKDF2-SHA256 at ≥ 310k iterations, or scrypt/Argon2id) kept in SecureStore.
  - Compare in constant time.
- **Unlock:**
  - The biometric prompt shows first (Screen 0A). "Use PIN instead" opens 0B. Demo PIN in the design is 2580; the real PIN is set by the user.
  - Wrong PIN: dots shake twice and haptic feedback fires (0C).
  - After 5 wrong attempts, lock out for 30 s. Each further wrong set lengthens it (1 m, 5 m, 15 m). Persist the counter so restarting the app doesn't reset it.
  - Never wipe data automatically.
- **Forgot PIN?** A link on the PIN screen. Design: frames 0E (verify), 0F (new PIN), 0G (done), 0H (no screen lock).
  1. Ask for **biometric or the phone's own screen lock** (`LocalAuthentication.authenticateAsync` with device-credential fallback allowed).
  2. If that succeeds, set a new PIN (reuse the PIN-creation UI) and keep all data.
  3. If the phone has neither biometric nor a screen lock, offer **Restore from backup** (Screen 8G flow) or **Erase all data and start fresh** (double-confirm). Nobody, including us, can bypass this, and that is the privacy promise.
- **Auto-lock:**
  - Lock when the app goes to background for longer than the `auto_lock` setting (Immediately, 1 min, 5 min).
  - Also hide content in the recents screen.
- **Changing the PIN** (Profile → Change PIN) needs the current PIN or biometric.

### 5b. Backup password — NOT recoverable (by design)
- **Why it can't be recovered:** the backup is encrypted with a key derived from the password (Argon2id or scrypt, random salt, AES-256-GCM). If the user forgets it, the backup cannot be opened by anyone. That is what makes it safe to keep on Drive or WhatsApp.
- **How to reduce the risk:**
  - Require the password twice.
  - Show a strength meter and a minimum of 8 characters.
  - Show the red "Thuttu Flow can't recover this password" warning (8F).
  - Offer an optional **hint**, stored unencrypted in the backup header and warned "anyone holding the file can read the hint".
- **Backup reminder:** show a reminder card on Home (frame 2D) if the last backup is older than 30 days, or if there has never been one. "Remind me in 7 days" snoozes it, and ✕ hides it until the next 30-day mark.

### 5c. Other privacy rules
- No INTERNET permission in the manifest, if feasible with Expo. Otherwise strip all network code and state it in the privacy screen.
- Raw SMS bodies are processed in memory and discarded. Store only parsed fields, last 4 digits and the reference number.
- Mask default (`mask_default`): when on, the app opens with amounts hidden.
- Erase all data: delete the DB file, SecureStore keys and cached exports, then return to Welcome.

---

## 6. Auto-SMS engine (Android)

**Permissions:**
- `READ_SMS` to scan the inbox since the checkpoint, and `RECEIVE_SMS` for live capture.
- Requested only in onboarding 1D, or later from Settings.

> **For now the app is for personal use and installed directly (not from Play), so this note only matters if it's published later.**
> ⚠️ **Google Play policy:** READ_SMS / RECEIVE_SMS are restricted permissions. Publishing needs a Permissions Declaration Form, and the use must fit an allowed exception; SMS-based money management has been one. Check the current policy before release. The manual-only path must always work fully, so the app is useful even if the user denies SMS or Play declines the permission.

**Ingest design (robust to the app being killed):**
1. **Catch-up scan:** on every app start or resume, the native module queries `content://sms/inbox` for messages with `date > max(activation_ts, sms_checkpoint_ts)` and returns `{sender, body, date}` in batches. JS parses them and then moves `sms_checkpoint_ts` forward.
2. **Live receive:** a BroadcastReceiver on `SMS_RECEIVED` stores the message encrypted in `pending_sms`. If the app is alive it emits an event, so Home and Ledger update at once. Otherwise the next catch-up picks it up.
3. Optionally, schedule a WorkManager job to process `pending_sms` periodically. Not needed for v1.

**Pipeline** (pure TypeScript, fully unit-tested with fixture SMS from major Indian banks and cards):
1. **Time gate:** drop if `sms_date < activation_ts`.
2. **Sender filter:**
   - Accept bank or card short-codes (e.g. `AD-HDFCBK`, `VM-SBIINB`, `JD-ICICIT`) and the user's `sms_keyword` values.
   - Drop anything on the `ignored_senders` list.
3. **Drop junk:** OTPs ("OTP", "one time password", "verification code"), promos and offers, balance-only alerts, failed or declined transactions.
4. **Parse** with per-bank regex templates plus a generic fallback. Extract:
   - Direction: debited/spent/sent means debit; credited/received/refund means credit.
   - Amount (`Rs`, `INR`, `₹`, commas, decimals) converted to paise.
   - Last 4 digits from `XX1234`, `*1234`, `ending 1234`, `a/c ...1234`.
   - Mode (UPI/IMPS/NEFT/card) and the reference (UTR, Ref No, Auth code).
   - Merchant or payee (VPA or name), and the date/time from the SMS if present.
5. **Match account by last 4.**
   - No match: save with `needs_review = true` and account "Unknown •••• 1234", and suggest adding the account.
6. **Classify:**
   - Card debit SMS: `expense` on the card (counts as spending now).
   - Bank SMS saying "credit card bill / CC payment / payment to card XX9012", where 9012 is a known card: `transfer`, `subtype = card_bill`, from bank to card. **Not spending.**
   - Bank debit to the user's own other account (matched last 4 or IMPS to self): `transfer`, `subtype = self_transfer`.
   - Salary keywords (SALARY, SAL, payroll NEFT): `income`, category Salary.
   - Refund/reversal: `income`, category Refund / cashback.
   - Otherwise a debit is an `expense`. Category comes from **merchant_rules** first (keyword → category); if nothing matches, use Uncategorized with `needs_review = true`.
7. **Dedupe:** `dedupe_key = ref` if present, else `hash(direction, amount, last4, occurred_at rounded to 2 min)`. If the key exists, skip.
8. **Link manual twins:** if a manual entry (e.g. extra money received in bank, a borrowed repayment via UPI) exists with the same amount and direction on the same account within ±1 day and no link, set `linked_tx_id` so it is **not double-counted**. The SMS row is hidden behind the manual one, or vice versa; pick one display rule and keep to it.
9. **Discard the body.** Insert the row, then update the Home figures, chart and Ledger through live queries.
10. **Needs-review count:** the number of rows with `needs_review = true` feeds the Home banner ("3 auto-captured transactions need a category or note") and the bell badge.

**UPI app tagging (optional):**
- A NotificationListenerService reads payment notifications from GPay, PhonePe and Paytm (amount + time).
- When one matches an SMS-captured transaction (same amount, ±3 min), set `upi_app`.
- Off by default. On Android 13+ the user may need "Allow restricted settings"; the design already shows the hint.

---

## 7. Global business rules (apply everywhere)

1. **Spent (month):** the sum of `expense` rows in the month, from every account: bank, card and cash.
   - Card swipes count **when swiped**.
   - Card bill payments **never** count.
2. **Income (month):** the sum of `income` rows. It includes salary, extra money and refunds; "incl. ₹X extra" on Home is the extra-money part.
3. **Net balance (month)** = Income − Spent.
4. **Transfers** (self-transfer, card bill): no sign, neutral colour, ⇄ icon. They are excluded from In, Out and the charts, but shown in the Ledger and account flows.
5. **Borrowed money** lives in `borrowings` and never touches Income or Spent.
   - "Borrowed due" on Home is the total unpaid amount, plus the "₹X due this month" amount.
   - Repaying via a bank debit links that debit as `debt_repayment`, which is excluded from spending.
6. **Credit card cycle:** unbilled spend is the card's expenses from the day after the last statement day to the next statement day. Utilisation is unbilled ÷ limit.
   - Due date is `due_day` of the month after the statement.
   - Handle statement days of 29–31 in short months by using the last day of the month.
7. **Budgets (monthly limits):** % = spent in that category this month ÷ limit.
   - Colour is teal below 80%, amber from 80%, red at 100% and above ("Over limit").
8. **Ledger default order** is date ascending (oldest first). Users can flip it.
9. **Privacy mask:** a global toggle that hides every amount, including totals, chart centre values, card numbers' amounts and salary.
10. **Activation:** `activation_ts` is fixed at onboarding and shown read-only in Settings. Older SMS are never read.
11. **Career:**
    - Total experience is the sum of the months of all roles, counting the start and end months, with the current role running to the present.
    - It's shown as "1 yr 11 mos". Salary growth = current ÷ first − 1.
12. **Month selector** (Home, Accounts) changes the period for every figure on that screen. The default is the current month.

---

## 8. Screens — build order, behaviour, acceptance

The design shows each screen's frames under the same letters (e.g. 3A–3E). Build in this order. Each step is one session: plan, build, test, review.

### Phase 0 — Foundation (no visible screen yet)

**Set up the project:**
- Expo dev-build project, TypeScript strict, ESLint, Prettier, Jest.
- Theme tokens (4 sets) + ThemeProvider + `useTheme`, the font, Lucide icons, and the shared components from §3.
- A dev-only **component gallery** route showing every component in all four theme/mode combinations.

**Database:**
- Drizzle schema (§4), the first migration, and the seed (categories plus a Cash account).
- Encrypted DB open with the key from SecureStore.

**Domain helpers, all with tests:**
- `formatINR`, `parseAmountInput`, month and cycle helpers.

**Acceptance:** the gallery renders with no hard-coded colours, the tests pass, and the DB opens encrypted. A plain `sqlite3` can't read it.

### Screen W — Welcome (first open only)
- **Design:** full-bleed illustration (`design/assets/welcome-bg.jpg`) and the quote "Money is the tool, not the goal. The goal is freedom." with "Remember that." Swipe up to start.
- **Behaviour:**
  - Shown only when `onboarded = false`.
  - A swipe-up gesture (or tap) goes to onboarding 1A.
  - The layout is fixed. Only the emblem, quote mark, divider and the word "freedom" use the theme brand colour (`BRAND_LIGHT`).
- **Acceptance:** the gesture works, the screen never appears again after onboarding, and it looks right on small (360 dp) and large phones.

### Screen 1 — Onboarding (1A → 1D, progress bar "n of 4")
- **1A · Privacy promise:** static copy, Continue.
- **1B · Security and appearance:**
  - **Create the 4-digit PIN** (the "1B · Set your PIN" sheet): enter it twice. They must match; reject 0000, 1234 and repeated digits.
  - **PIN errors:** "1B · PIN mismatch" shakes and clears, then restarts at Enter. "1B · Weak PIN" is blocked before the confirm step. Use the same sheet and errors in 0F and 7F.
  - **Biometric unlock:** a toggle, shown only if hardware is enrolled.
  - **Theme and mode:** the theme cards and Day/Dark/System apply live and are saved to settings.
- **1C · Add banks and cards:**
  - One or more cards; the type toggle switches between Bank account and Credit card.
  - **Fields:** Nickname, and last 4 digits (numeric, exactly 4, counter "n/4", warning "Never enter full account or card numbers").
  - **Card only:** credit limit and billing date. The card-art preview updates as you type.
  - "Add another" adds a card, and the trash icon removes one.
  - Continue may skip with zero accounts; the Cash account always exists.
- **1D · Permissions:**
  - **"Allow and start tracking":**
    1. Request READ_SMS and RECEIVE_SMS.
    2. On grant: `sms_enabled = true`, `activation_ts = now`, `onboarded = true`.
    3. Go to Home.
  - **"Skip — use manual entry only":** `sms_enabled = false`, `activation_ts = now`, `onboarded = true`.
  - **Optional UPI tagging toggle:** opens the notification-listener settings.
  - The note shows the exact activation time.
- **Acceptance:** killing the app mid-onboarding resumes at the same step; values persist; denied permission falls back to manual mode with a clear message.

### Screen 0 — App lock (cold start and resume)
- **0A · Biometric:** prompts automatically on open. Success goes to Home. "Use PIN" opens 0B.
- **0B · PIN:** keypad and 4 dots. The 4th digit verifies automatically.
- **0C · Error:** shake ±8 px twice plus haptic, then clear.
- **0D · Lockout:** the countdown after 5 wrong PINs, with the keypad dimmed. Rules from §5a.
- **Forgot PIN:** the flow from §5a. Frames 0E–0H.
- **Auto-lock** follows the setting. The recents thumbnail is hidden.
- **Acceptance:**
  - Wrong-PIN and lockout timing survive a restart.
  - Forgot PIN via the device screen lock keeps the data.
  - Biometric changes, such as a new fingerprint added, force the PIN once.

### Screen 2 — Home (tab 1)
- **Header:**
  - Avatar with initials (opens Profile) and "Good morning/afternoon/evening, {first name}".
  - Eye (global mask), Day/Dark quick flip, and a bell with the needs-review count.
- **Hero card (pattern):**
  - Net balance for the selected month.
  - Income: "incl. ₹X extra".
  - Spent: "Bank + cards + cash".
  - The month dropdown changes everything on Home.
- **Quick actions:**
  - Extra money opens Add entry on the Extra tab, and Cash spend opens it on Expense with Paid via = Cash.
  - Borrowed opens the Borrowed tab, and Export opens Reports.
- **Borrowed due card:** the total unpaid amount plus the "due this month" badge. Tapping opens Borrowed.
- **Needs-review banner:** shown when the count > 0. "Review" opens the Ledger filtered to needs-review.
- **My cards carousel:**
  - Card art with unbilled spend, limit, due date and a progress bar.
  - A bank card with In and Out.
  - "Add card" opens the 6B sheet.
- **Insight line:** one generated comparison, e.g. "You spent 12% less on food than November". Show it only if the previous month has data.
- **Spending by category:**
  - Donut with an All / Bank / Credit card filter and a legend with %.
  - Tapping a slice or row opens the Ledger filtered to that category.
- **Recent transactions:** the last 5 with Auto/Manual badges. "See all" opens the Ledger.
- **States:** populated (2A), Day-1 empty (2B, with the "Tracking started today at…" note), and masked (2C).
- **Acceptance:** every number comes from the DB through the §7 rules, and adding a transaction elsewhere updates Home live.

> Build order tip: build Home with seed or fixture data first, then wire it to real data after Screen 4 exists.

### Screen 4 — Add entry sheet (centre FAB, any tab)
- **Tabs:** Expense, Extra, Transfer, Borrowed. The amount keypad is focused straight away. Date and time are pre-filled with now and can be edited.
- **4A · Expense:**
  - Amount, category grid (8 most-used plus Other), Paid via (Cash / account / card chips) and an optional note.
  - Saved as `kind = expense`, `source = manual`.
- **4B · Extra money:**
  - Source chips: the defaults (Freelance, Bonus, Gift, Refund/cashback, Interest, Other), the user's own sources, and "+ Add source" (name only, saved for next time). Received into: Cash in hand or a bank account.
  - **If a bank is chosen:** look for an SMS credit of the same amount within ±1 day.
    - If one exists, show "Match the existing bank SMS" (on by default) and link the two instead of creating a duplicate income.
- **4C · Transfer / card bill:**
  - From and To account rows with a swap button.
  - A subtype toggle switches between Self-transfer and Card bill. The note says it never counts as spending.
- **Borrowed tab:** the quick version of 5B. Name, amount, plan.
- **Validation:**
  - Amount > 0, up to 7 digits plus 2 decimals.
  - Saving at ₹0 shows "Enter an amount to save" (4D).
- **After save:**
  - A toast: "Expense saved · −₹349.50 · Groceries". The sheet closes, and Home and Ledger update.
  - If a merchant or note keyword matches a merchant rule, the category is suggested automatically.
- **Acceptance:** a cash expense can be saved in about 5 seconds (amount, category, save). Extra money in bank with a matching SMS doesn't double the income.

### Screen 3 — Ledger (tab 2)
- **Sticky header:** title, In / Out totals for the filter, search, and filter chips:
  - Date sort (↑ by default)
  - Type: All / Debit / Credit / Self-transfer / Card bill
  - Account
  - Category
  - UPI app
- **Search:** merchant, note, amount ("349", "₹349.50") and account last 4 digits.
- **List:**
  - Grouped by day with a sticky day header showing the day's net.
  - Each row shows the category tile, title, Auto/Manual badge, "Needs review" badge, a meta line (account → to · mode · UPI app · time), the note in italics and a signed amount.
  - Transfers show ⇄ and no sign.
- **3B · Detail/edit sheet (tap a row):**
  - Every field, the reference/UTR (read-only for SMS rows), category re-pick, note and "Always use this category for {merchant}". That last one creates a merchant rule and applies it to past rows on confirm.
  - Delete is allowed (soft delete) for manual rows. SMS rows can be hidden ("Not a transaction") and that adds the sender or keyword to the ignore list on confirm.
- **States:** empty (3C), masked (3D), no filter match (3E, with "Clear filters").
- **Deep links:** filtered entry from Home (category, needs-review) and from Accounts (account).
- **Acceptance:** 10k rows scroll smoothly (FlashList), and the filters combine correctly.

### Screen 6 — Accounts, cards and limits (tab 4)
- **Summary row:** money in, money out and card dues for the month.
- **Bank accounts:**
  - Each card shows nickname, bank and •••• last 4, an "SMS active" / "SMS paused" dot, Inflow, Outflow, Net, and transfers listed separately.
  - Tapping opens the Ledger filtered to that account. "+ Add" opens 6B.
- **Credit cards:**
  - Each card shows card art, nickname, •••• last 4, unbilled cycle spend, a utilisation bar (limit, % used, available) and Bill/Due date pills.
  - **Log bill payment** opens 6C: from bank → to card, amount (Full unbilled, Minimum (5%), Custom), date, and the matching bank debit SMS if it exists. Saving creates a `transfer`/`card_bill` row (or links the SMS one), never spending.
- **Monthly limits:** a row per budgeted category with %, a bar coloured by the §7.7 rule and ₹ left / ₹ over. "Edit" opens a sheet to set or remove limits (frame 6E).
- **6B · Add/Edit account sheet:**
  - Type toggle, nickname, last 4 digits (numeric, exactly 4), optional SMS sender keyword, active SMS tracking switch.
  - **Card only:** credit limit, statement day (1–31) and due day (1–31).
  - Editing an existing account uses the same sheet, with "Archive account" at the bottom. Its history is kept.
- **Masked state** (6D).
- **Acceptance:** the cycle maths is unit-tested, including month ends and statement days of 29–31. Paying a card bill doesn't change Spent.

### Screen 5 — Borrowed money (tab 3)
- **Header:** "+ Add", and an I borrowed / I lent switch. Lent uses the same model with `direction = lent`, mirrored wording (frame 5G).
- **Summary card (pattern):** total unpaid, due this month, next month, and settled all-time.
- **Active / Settled tabs.**
  - **Filter chips with counts:** All, This month, Next month, Overdue. Overdue means `due_date < today` and not settled.
- **Card:**
  - Initials, name, borrowed date and mode, due badge, amount left of original, repayment progress bar and note.
  - Buttons: Details and Pay / close.
- **5B · Add:**
  - Lender name with suggestions from past names, amount, date.
  - Plan: This month (due at the end of the month), Next month (end of next month) or Pick a date.
  - Received as Cash or Bank/UPI, and notes.
  - If Bank/UPI is chosen, offer to link the incoming credit SMS and mark it `borrowed_in`, so it doesn't count as income.
- **5C · Pay / close:**
  - Amount (Full, Half or Custom), method (Paid as cash, or Bank/UPI).
  - If Bank/UPI is chosen, list unlinked bank debits from the last 14 days, best match first (same amount, name in payee). The linked debit becomes `debt_repayment`.
  - Partial payments reduce what's left. At ₹0 the entry moves to Settled with the date and method.
- **5D settled, 5E empty, 5F masked.**
- **Reminders:** a local notification 3 days before the due date and on it, if reminders are on. Use `expo-notifications`, local only.
- **Acceptance:** the Home "Borrowed due" figure always equals this screen's total; repayments via bank never appear as spending.

### Screen 7 — Profile, career and settings (from the Home avatar)
- **Hero:** monogram, full name, edit (name only), current title @ company, "Stored only on this phone".
- **Metric pills:** current salary per month (blurred when masked) and total experience (auto, §7.11).
- **Career journey:**
  - A vertical timeline. The current role has the highlighted dot and the "Current" badge; archived roles have a muted dot, "Archived" with a lock, and are read-only.
  - Each role shows dates, a duration badge, salary and a note. The salary-growth line appears when there are 2 or more roles.
- **7B · Add role:**
  - Promotion / New company, company, role, new monthly salary (with the % change vs the current one), start month and notes.
  - The banner says the active role at {company} will be closed and archived.
  - Save runs one DB transaction that sets the previous role's `end_month` to the month before the start and inserts the new role.
  - Validate that the start month is later than the current role's start.
- **Download statements & local backup card:** opens Screen 8.
- **Settings:**
  - **Appearance:** theme cards plus Day/Dark/System.
  - **Security and privacy:** biometric toggle, Auto-lock (Immediately / 1 min / 5 min), Change PIN, Hide amounts on open.
  - **SMS and parser:**
    - Tracking start date (read-only, lock icon) and Auto-SMS toggle (pause/resume; resuming does not read SMS from the pause window unless the user confirms).
    - Merchant auto-rules (list, add, delete) and the UPI notification tagging toggle.
    - Ignored senders and spam keywords manager.
  - **Categories and reminders:** Categories manager (add, rename, icon picker, colour slot, archive; Expense and Extra money tabs), Monthly limits, Bill and due reminders.
  - **Data:** Reports and downloads, Encrypted backup, Erase all data (double-confirm, §5c).
  - **Sub-screen designs:** 7F Change PIN, 7G Auto-lock, 7H Merchant auto-rules, 7I Ignored senders and spam, 7J Categories manager, 7K New/edit category, 7L Erase all data.
  - **Footer:** "Local storage used: X MB · 0 bytes on cloud" (live DB file size).
- **Acceptance:** past roles cannot be edited by any path, and experience recalculates after adding a role.

### Screen 8 — Reports, downloads and backup (from Home → Export, or Profile)
- **Export statement card:**
  - **Period tabs:**
    - By month: month chips (newest first) and a year dropdown.
    - By year.
    - Custom range: a From/To calendar sheet. Future days are disabled, and days before activation have no data.
  - **Scope:**
    - Multi-select account and card chips with Select all / Clear all.
    - "Include borrowed settlements" checkbox (listed in their own section, not as spending).
    - Sort is date ascending by default, with a Reverse toggle.
  - **Format:**
    - **CSV:** UTF-8 with BOM so Excel shows ₹ correctly. Columns: Date, Time, Description, Account, Category, Type, Mode, UPI app, Debit, Credit, Note, Reference.
    - **PDF:** HTML template through `expo-print`, styled in the current theme's day palette. It holds a KPI summary (Income, Spent, Net), a category donut drawn as SVG and an ascending transaction table, with a page header and footer showing the period and "Generated on device by Thuttu Flow".
  - **Live preview box:** shows the number of matching transactions with Income and Spent, the file name `ThuttuFlow_Statement_{period}.{ext}` and its approximate size. It recalculates on every change and has empty states (before tracking began, or no account selected) that disable Download.
  - **Download to phone:** saves via the Storage Access Framework (Downloads/ThuttuFlow). The share button opens the Android share sheet (`expo-sharing`).
- **Encrypted local backup card:**
  - The copy from the design and the last backup time.
  - **Export encrypted backup (8F):**
    - Shows what's included, then password, confirm, strength and an optional hint.
    - Writes `ThuttuFlow-backup-DDMonYYYY.thuttu`: a JSON dump of all tables, gzip, then AES-256-GCM with a key derived from the password, plus a header (version, salt, KDF parameters, hint, created_at, app version).
    - The user saves or shares it.
  - **Restore backup (8G):**
    - Pick the file, enter the password, and see the red warning that it replaces all current data. The "I understand" checkbox is required.
    - Decrypt, check the version, migrate if older, then replace the DB inside a transaction and restart the app.
    - A wrong password shows an error with no details.
- **Acceptance:**
  - A CSV opens correctly in Excel or Sheets with Indian amounts.
  - A PDF of 500 rows renders in under 10 s.
  - A backup made on one phone restores on another with identical data.
  - A wrong password never crashes the app.

### Phase 9 — Auto-SMS engine (after the manual app works)
- The native module (§6), the parser with a large fixture test suite (at least 60 real-format SMS covering HDFC, SBI, ICICI, Axis, Kotak and the main card issuers, both debit and credit, plus OTPs and promos that must be dropped), dedupe, linking and the needs-review flow.
- **Acceptance:**
  - Re-running ingest is idempotent.
  - OTPs and promos are never saved.
  - Card bill SMS is classified as a transfer.
  - Killing the app and receiving SMS still captures them on the next open.

### Phase 10 — Polish and release
- Accessibility: labels on every icon button, 44 dp touch targets, dynamic type up to 1.3×, contrast check in all 4 themes.
- Performance: Hermes on, FlashList for long lists, memoised selectors.
- Release (personal use, see `docs/DECISIONS.md`):
  - app icon and splash in both themes
  - a signed release APK with the owner's keystore (kept outside the repo, never committed)
  - a short `docs/INSTALL.md` with steps to build, install and update the APK on the owner's phone
- Later, only if the owner decides to publish: Play Store data-safety form ("no data collected or shared"), SMS permission declaration, privacy policy page.

---

## 9. The six end-to-end flows (use them as E2E tests)
1. **Cold start:** first install goes W → 1A–1D (save `activation_ts`) → Home. A returning user goes from 0 (lock) to Home.
2. **Auto-SMS capture:**
   - The SMS arrives and passes the time gate, the junk filter and dedupe.
   - Raw text and the full number are stripped; the account is matched by last 4; merchant rules and UPI tag are applied.
   - It's saved, and Home figures, the chart and the Ledger update. An unknown payee increases Needs review.
3. **Card vs bill:** a card swipe counts as spending, adds to the card's unbilled amount and shows in the chart. The bank bill-pay SMS becomes a card-bill transfer, so it's not counted again.
4. **Extra money and cash:** the + actions open 4A or 4B, which save, link to the SMS if received in bank, and update Home and the Ledger.
5. **Borrowed:**
   - 5B saves the entry; it's not spending, and Home's Borrowed due updates.
   - 5C repays by cash or a linked debit; at ₹0 the entry moves to Settled.
6. **Career switch:** 7B closes the active role, archives it and inserts the new one. The hero salary and experience update.

---

## 10. Definition of done (every screen)
- Matches the HTML frames in Ocean Day, Ocean Dark, Heritage Day and Heritage Dark, including empty, masked and error states.
- All amounts go through `<Money>`, all colours through tokens, all strings in one place (`src/copy.ts`), ready for future languages.
- Business rules are unit-tested, and typecheck, lint and tests are green.
- Works offline and with no SMS permission.
- PROGRESS.md is updated and the user has reviewed it on a device.
