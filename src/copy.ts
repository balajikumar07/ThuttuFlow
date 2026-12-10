/**
 * Every user-facing string lives here (brief §10), ready for Tamil/Hindi later.
 * Screens add their own sections as they are built.
 */
export const copy = {
  app: {
    name: 'Thuttu Flow',
    short: 'Thuttu',
  },
  boot: {
    opening: 'Opening your encrypted vault…',
    errorTitle: 'Thuttu Flow could not open your data',
    errors: {
      key_missing:
        'The key that unlocks your data is missing from this phone. Your data is still on the phone but cannot be read. Restore from a backup, or erase and start fresh.',
      no_sqlcipher:
        'This build has no database encryption. Reinstall the app built with encryption turned on.',
      wrong_key: 'The saved key does not open this database.',
      migration_failed: 'Updating your data to the new version failed. Nothing was deleted.',
      unknown: 'Something unexpected went wrong. Nothing was deleted.',
    },
    retry: 'Try again',
  },
  money: {
    transferA11y: 'Transfer',
    maskedA11y: 'Amount hidden',
  },
  input: {
    lastFourHelp: 'Never enter full account or card numbers',
  },
  amount: {
    errors: {
      empty: 'Enter an amount to save',
      zero: 'Enter an amount to save',
      invalid: 'Enter a valid amount',
      too_large: 'Amount is too large',
      too_many_decimals: 'Use at most 2 decimal places',
    },
  },
  nav: {
    home: 'Home',
    ledger: 'Ledger',
    borrowed: 'Borrowed',
    accounts: 'Accounts',
    add: 'Add entry',
  },
  keypad: {
    delete: 'Delete',
    biometric: 'Use fingerprint',
  },
  placeholder: {
    title: 'Foundation ready',
    body: 'Screens arrive one by one. Open the component gallery to review the design system.',
    gallery: 'Open component gallery',
  },
  gallery: {
    title: 'Component gallery',
    subtitle: 'Development builds only',
    theme: 'Theme',
    mode: 'Mode',
    mask: 'Mask amounts',
    ocean: 'Ocean',
    heritage: 'Heritage',
    day: 'Day',
    dark: 'Dark',
    dbCheck: 'Database check',
    dbRun: 'Run check',
    dbEncrypted: 'Encrypted on disk',
    dbPlain: 'NOT encrypted: plain SQLite header found',
    tapped: 'Tapped',
    dbDevPlain: 'DEV · not encrypted (Expo Go test database, fake data only)',
    toast: 'Expense saved · −₹349.50 · Groceries',
    showToast: 'Show toast',
    openSheet: 'Open sheet',
    sheetTitle: 'Sample sheet',
    sheetBody: 'Bottom sheets use the surface token, a 24 radius and the scrim backdrop.',
    close: 'Close',
    allLooks: 'All four looks',
    sections: {
      type: 'Type scale',
      money: 'Money',
      buttons: 'Buttons',
      chips: 'Chips',
      segmented: 'Segmented',
      toggles: 'Toggles',
      tiles: 'Tiles and chart slots',
      badges: 'Badges',
      inputs: 'Inputs',
      pin: 'PIN keypad (try 2580)',
      amount: 'Amount keypad',
      progress: 'Progress bars',
      donut: 'Donut',
      patterns: 'Patterns',
      overlays: 'Sheet and toast',
      tabbar: 'Tab bar',
    },
    dbRows: 'Seeded rows',
    dbCipher: 'SQLCipher version',
    dbFile: 'File',
  },
} as const;
