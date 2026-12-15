# Thuttu Flow — owner decisions

These are business details only the owner can decide. Claude reads this file before every step.
I've filled in sensible defaults. Change any line you disagree with, and replace every `TBD` before the step that needs it.

## Identity (needed for Phase 0)
| Item | Value |
|---|---|
| App name on the phone | Thuttu Flow (short form "Thuttu" on the lock screen, home screen and small spaces) |
| Android package id (permanent, can't change after publishing) | `com.balajikumar07.thuttuflow` |
| Publisher / developer name (Play Store) | Not needed: personal use, no Play Store for now |
| App version to start with | 1.0.0 |

## Distribution (decided)
- **Personal use only for now.** No Google Play upload; maybe in the future.
- **How it gets installed:**
  - During development: Expo development build on my phone over USB, or on the emulator.
  - For daily use: a **release APK** signed with my own key and installed on my phone (sideload).
- **Signing key:**
  - Create one release keystore in Phase 0 or the first release build. Keep it **outside the repo** and back it up (two copies).
  - Every update must be signed with the same key, or Android refuses to update and I'd have to uninstall, which loses the data.
  - Claude must never commit the keystore or its passwords.
- **Before any reinstall or uninstall:** export an encrypted backup first (Screen 8).
- **Play Store rules don't apply for now.** SMS permissions are used directly, with no declaration form. Keep the code ready for Play later: no internet, manual-only mode works.

## Platform
| Item | Value |
|---|---|
| Platforms for v1 | Android only; iOS later, in manual-only mode |
| Minimum Android version | Android 8.0 (API 26). Covers almost every phone in use in India. |
| Test device(s) | Samsung Galaxy S24 (Snapdragon), Android 17, over USB. The Android emulator is the backup. |
| Languages | English only for v1; all text kept in one file for later Tamil/Hindi |
| Currency | INR only, Indian number format (₹1,24,500) |
| Time zone | Asia/Kolkata |

## Look
| Item | Value |
|---|---|
| Default theme on first install | Ocean |
| Default mode | System (follows the phone) |
| Font | Inter |

## Security
| Item | Value |
|---|---|
| App PIN length | 4 digits |
| Blocked PINs | 0000, 1234, any one repeated digit (1111…) |
| Wrong-PIN pauses | after 5 wrong tries: 30 s, then 1 min, 5 min, 15 min. Never wipe data. |
| Forgot PIN | phone's fingerprint or screen lock, then a new PIN. No screen lock: restore backup or erase. |
| Default auto-lock | Immediately |
| Hide in recent apps / block screenshots | On by default |
| Backup password minimum | 8 characters; it can't be recovered |
| Backup reminder | after 30 days; snooze 7 days |

## Money rules (summary — full rules in the brief §7)
- Card swipes count as spending when swiped. Card bill payments and self-transfers never count.
  - **Why:** the bill pays for swipes that were already counted. Counting both would show the same ₹ twice.
  - **Example:** ₹1,200 fuel swiped on 2 Dec counts as Fuel spending that day. The ₹10,000 bill on 5 Jan pays for that fuel plus other swipes, so it is shown as a bank → card transfer.
  - The money still leaves the bank: it shows in the bank's Outflow on Accounts and in "Card dues" before the due date.
- Borrowed and lent money never count as income or spending.
- "Extra money" counts as income.
- The ledger shows oldest first by default.
- Budgets turn amber at 80% and red at 100%.

## Categories (seed on first install)
- **Expense:** Food and dining, Groceries, Fuel and commute, Travel, Bills and utilities, Rent, Shopping, Health and gym, Entertainment, Personal, Other
- **Extra money sources (defaults):** Freelance, Bonus, Gift, Refund / cashback, Interest, Other.
  - People such as Appa, Amma or relatives are **not** pre-filled. The user adds their own with "+ Add source" (in the Add entry sheet, or Profile → Categories → Extra money). They then appear as chips like any other source.

## SMS reading (needed for Phase 9)
| Item | Value |
|---|---|
| Banks to support first | HDFC, SBI, ICICI, Axis, Kotak (default from the brief, used in Phase 9a on 2026-12-11), plus City Union Bank (owner, 2026-12-15). Any other bank works through the account's "SMS sender keyword". |
| Account digits | 4 digits, or "X" + 3 digits when the bank's SMS shows only 3 (ICICI). Never a guessed digit (owner, 2026-12-15). |
| SMS for an account not added in Accounts | **Skipped**, not saved (owner, 2026-12-15). Was: saved with "Needs review". Reason: a transfer to your own un-added account counted as spending on one side and income on the other. |
| Credit cards to support first | The same banks’ cards: HDFC, SBI Card, ICICI, Axis, Kotak (default, owner may change) |
| Sample SMS for testing | 66 fake samples written from public formats in `src/sms/fixtures/samples.ts`. Still wanted: 3–5 of the owner’s real messages per bank, **with names, account digits and reference numbers replaced by fake ones** |
| Publish on Google Play? | No, not for now (personal use). Revisit later. |

## Reports and backup
| Item | Value |
|---|---|
| Statement file name | `ThuttuFlow_Statement_{period}.csv` / `.pdf` |
| Backup file name | `ThuttuFlow-backup-DDMonYYYY.thuttu` |
| Save location | Downloads/ThuttuFlow |

## Out of scope for v1 (don't build unless I add it here)
- Cloud sync, login or accounts of any kind
- Ads, analytics, crash reporting, anything that uses the internet
- Investments, stocks, loans/EMI tracking, bill payments inside the app
- Multiple users or shared budgets
