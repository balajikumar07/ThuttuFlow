/**
 * Sample SMS for the parser tests and the "Paste sample SMS" box.
 * ALL FAKE: names, account digits, card digits, VPAs and reference numbers are invented.
 * The wording follows the public formats of HDFC, SBI, ICICI, Axis and Kotak (DECISIONS
 * default list). Replace or extend with the owner's real formats once they are anonymised.
 *
 * Test accounts (see FIXTURE_ACCOUNTS): banks HDFC 4821, SBI 0417, ICICI 1122, Axis 7788,
 * Kotak 3344, HDFC-2 5005 (SMS off); cards HDFC 9012, SBI Card 5530, ICICI 6611, Axis 2244.
 */
import type { SkipReason } from '../classify';

export interface SampleExpect {
  kind: 'expense' | 'income' | 'transfer';
  subtype?: 'card_bill' | 'self_transfer' | null;
  amount: number;
  /** last 4 of the account the row is on (null = unknown). */
  account?: string | null;
  to?: string;
  /** 'salary' | 'refund' | 'uncategorized' | a rule keyword | null. */
  category?: string | null;
  merchant?: string | null;
  mode?: string | null;
  ref?: string | null;
  review?: boolean;
}

export interface Sample {
  id: string;
  bank: 'HDFC' | 'SBI' | 'ICICI' | 'AXIS' | 'KOTAK' | 'CUB' | 'OTHER';
  sender: string;
  body: string;
  expect: SampleExpect | { skip: SkipReason };
}

export const SAMPLES: readonly Sample[] = [
  /* ---------------- HDFC ---------------- */
  {
    id: 'hdfc-upi-sent',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Sent Rs.250.00 From HDFC Bank A/C *4821 To SWIGGY On 03/12/26 Ref 634512987654 Not You? Call 18002586161/SMS BLOCK UPI to 7308080808',
    expect: { kind: 'expense', amount: 25_000, account: '4821', merchant: 'SWIGGY', mode: 'UPI', ref: '634512987654', category: 'swiggy', review: false },
  },
  {
    id: 'hdfc-upi-received',
    bank: 'HDFC',
    sender: 'VM-HDFCBK-S',
    body: 'Money Received - INR 1,500.00 in your HDFC Bank A/c xx4821 on 04-12-26 by A/c linked to VPA ravi.k@okicici (UPI Ref No 512398765432).',
    expect: { kind: 'income', amount: 150_000, account: '4821', merchant: 'ravi.k@okicici', mode: 'UPI', ref: '512398765432', category: null, review: true },
  },
  {
    id: 'hdfc-card-spent',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Spent Rs.1,240 On HDFC Bank Card 9012 At AMAZON PAY INDIA On 2026-12-05:14:22:10.Not You? To Block+Reissue Call 18002586161/SMS BLOCK CC 9012 to 7308080808',
    expect: { kind: 'expense', amount: 124_000, account: '9012', merchant: 'AMAZON PAY INDIA', mode: 'Card', category: 'amazon', review: false },
  },
  {
    id: 'hdfc-card-bill',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Payment of Rs 10,000.00 towards your HDFC Bank Credit Card XX9012 debited from A/c XX4821 on 15-12-26. Ref 778812345678',
    expect: { kind: 'transfer', subtype: 'card_bill', amount: 1_000_000, account: '4821', to: '9012', review: false },
  },
  {
    id: 'hdfc-salary',
    bank: 'HDFC',
    sender: 'JD-HDFCBK',
    body: 'Rs 85,000.00 credited to HDFC Bank A/c XX4821 on 01-12-26 by NEFT from ACME TECH PVT LTD SALARY DEC-2026. Ref N336260012345678. Avl bal: Rs 1,02,340.50',
    expect: { kind: 'income', amount: 8_500_000, account: '4821', category: 'salary', mode: 'NEFT', ref: 'N336260012345678', review: false },
  },
  {
    id: 'hdfc-debit-card-pos',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs.760.00 debited from HDFC Bank A/c XX4821 using Debit Card at RELIANCE FRESH on 06-12-26 18:40. Avl Bal Rs 40,110.00',
    expect: { kind: 'expense', amount: 76_000, account: '4821', merchant: 'RELIANCE FRESH', review: true },
  },
  {
    id: 'hdfc-atm',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs.5000.00 withdrawn from A/c XX4821 at ATM HDFC0001234 on 07-12-26. Avl bal Rs 35,110.00. Not you? Call 18002586161',
    expect: { kind: 'expense', amount: 500_000, account: '4821', mode: 'ATM', review: true },
  },
  {
    id: 'hdfc-nach',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs 2,999.00 debited from A/c XX4821 on 08-12-26 towards NACH mandate ACME MUTUAL FUND SIP. Avl bal Rs 32,111.00',
    expect: { kind: 'expense', amount: 299_900, account: '4821', mode: 'Auto-debit', review: true },
  },
  {
    id: 'hdfc-refund-card',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Refund of Rs 499.00 for your Amazon order has been credited to your HDFC Bank Card XX9012 on 19-12-26',
    expect: { kind: 'income', amount: 49_900, account: '9012', category: 'refund', review: false },
  },
  {
    id: 'hdfc-imps-self',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'IMPS INR 20,000.00 sent from HDFC Bank A/c XX4821 to A/c XX0417 on 18-12-26 Ref 634511122233',
    expect: { kind: 'transfer', subtype: 'self_transfer', amount: 2_000_000, account: '4821', to: '0417', mode: 'IMPS', ref: '634511122233' },
  },
  {
    id: 'hdfc-cc-spent-issuer',
    bank: 'HDFC',
    sender: 'VM-HDFCCC',
    body: 'Thank you for using your HDFC Bank Credit Card ending 9012 for Rs 3,150.00 at DECATHLON SPORTS on 09-12-26 at 17:05:33. Avl Limit Rs 96,850.00',
    expect: { kind: 'expense', amount: 315_000, account: '9012', merchant: 'DECATHLON SPORTS', review: true },
  },
  {
    id: 'hdfc-upi-to-vpa',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Sent Rs.120.00 From HDFC Bank A/C *4821 To chai.point@ybl On 10/12/26 Ref 634500012345 Not You? Call 18002586161',
    expect: { kind: 'expense', amount: 12_000, account: '4821', merchant: 'chai.point@ybl', mode: 'UPI', review: true },
  },
  {
    id: 'hdfc-unknown-account',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs 300.00 debited from A/c XX9999 on 11-12-26 to VPA kirana.store@okaxis (UPI Ref No 634509998887)',
    expect: { skip: 'unknown_account' },
  },
  {
    id: 'hdfc2-sms-off',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs 450.00 debited from A/c XX5005 on 11-12-26 to VPA metro.card@okhdfcbank (UPI Ref No 634500077771)',
    expect: { skip: 'account_off' },
  },
  /* ---------------- SBI ---------------- */
  {
    id: 'sbi-upi-debit',
    bank: 'SBI',
    sender: 'VM-SBIUPI',
    body: 'Dear UPI user A/C X0417 debited by 420.0 on date 06Dec26 trf to ZOMATO Refno 634598761234. If not u? call 1800111109. -SBI',
    expect: { kind: 'expense', amount: 42_000, account: '0417', merchant: 'ZOMATO', ref: '634598761234', mode: 'UPI', category: 'zomato', review: false },
  },
  {
    id: 'sbi-upi-credit',
    bank: 'SBI',
    sender: 'VM-SBIUPI',
    body: 'Dear SBI UPI User, ur A/cX0417 credited by Rs500 on 07Dec26 by (Ref no 634512340987)',
    expect: { kind: 'income', amount: 50_000, account: '0417', ref: '634512340987', merchant: null, review: true },
  },
  {
    id: 'sbi-atm',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, Rs.2,000 withdrawn at SBI ATM S1NB000123 from A/cX0417 on 08Dec26 Transaction Number 1234. Avl Bal Rs 15,230.00.',
    expect: { kind: 'expense', amount: 200_000, account: '0417', mode: 'ATM', review: true },
  },
  {
    id: 'sbi-salary',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, Your A/c XX0417 is credited with INR 62,500.00 on 30-11-26 by NEFT SAL-ACME PVT LTD. Avl Bal INR 64,210.00',
    expect: { kind: 'income', amount: 6_250_000, account: '0417', category: 'salary', mode: 'NEFT', review: false },
  },
  {
    id: 'sbi-neft-credit',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, INR 7,500.00 credited to your A/c No XX0417 on 12Dec26 through NEFT with UTR SBIN226345001234 by KAVITHA M.',
    expect: { kind: 'income', amount: 750_000, account: '0417', ref: 'SBIN226345001234', mode: 'NEFT', merchant: 'KAVITHA M', review: true },
  },
  {
    id: 'sbi-imps-credit-self-pair',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, INR 20,000.00 credited to your A/c No XX0417 on 18Dec26 through IMPS Ref 634511122233',
    expect: { kind: 'income', amount: 2_000_000, account: '0417', ref: '634511122233', mode: 'IMPS' },
  },
  {
    id: 'sbi-card-spent',
    bank: 'SBI',
    sender: 'VM-SBICRD',
    body: 'Rs.3,499.00 spent on your SBI Credit Card ending 5530 at FLIPKART on 09/12/26. Trxn. not done by you? Report at https://sbicard.com/Dispute',
    expect: { kind: 'expense', amount: 349_900, account: '5530', merchant: 'FLIPKART', category: 'flipkart', review: false },
  },
  {
    id: 'sbi-card-spent-2',
    bank: 'SBI',
    sender: 'VM-SBICRD',
    body: 'Rs.899.00 spent on your SBI Credit Card ending 5530 at BOOKMYSHOW on 13/12/26. Trxn. not done by you? Report at https://sbicard.com/Dispute',
    expect: { kind: 'expense', amount: 89_900, account: '5530', merchant: 'BOOKMYSHOW', review: true },
  },
  {
    id: 'sbi-card-bill-from-sbi',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, Rs 6,200.00 debited from A/c XX0417 on 14Dec26 for SBI Card payment of card ending 5530. Ref 634577778888',
    expect: { kind: 'transfer', subtype: 'card_bill', amount: 620_000, account: '0417', to: '5530' },
  },
  {
    id: 'sbi-ignored-sender',
    bank: 'SBI',
    sender: 'VM-SBIPSG',
    body: 'Rs 100.00 debited from A/c XX0417 on 14Dec26 to VPA test@sbi',
    expect: { skip: 'ignored_sender' },
  },
  /* ---------------- ICICI ---------------- */
  {
    id: 'icici-salary-3digit',
    bank: 'ICICI',
    sender: 'JD-ICICIB-S',
    body: 'ICICI Bank Account XX122 credited:Rs. 85,000.00 on 01-Dec-26. Info NEFT-SALARY-ACME TECH PVT LTD. Available Balance is Rs. 1,02,340.00.',
    expect: { kind: 'income', amount: 8_500_000, account: '1122', category: 'salary' },
  },
  {
    id: 'icici-upi-3digit',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'ICICI Bank Acct XX122 debited for Rs 1.00 on 15-Dec-26; CUB credited. UPI:634512340000. Call 18002662 for dispute. SMS BLOCK 122 to 9215676766.',
    expect: { kind: 'expense', amount: 100, account: '1122', mode: 'UPI', ref: '634512340000' },
  },
  {
    id: 'icici-upi-debit',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'ICICI Bank Acct XX1122 debited for Rs 649.00 on 10-Dec-26; AIRTEL credited. UPI:634587659876. Call 18002662 for dispute. SMS BLOCK 1122 to 9215676766.',
    expect: { kind: 'expense', amount: 64_900, account: '1122', merchant: 'AIRTEL', ref: '634587659876', mode: 'UPI', category: 'airtel', review: false },
  },
  {
    id: 'icici-upi-credit',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'Dear Customer, Acct XX1122 is credited with Rs 2,500.00 on 11-Dec-26 from PRIYA S. UPI:634512398700-ICICI Bank.',
    expect: { kind: 'income', amount: 250_000, account: '1122', merchant: 'PRIYA S', ref: '634512398700', review: true },
  },
  {
    id: 'icici-card-spent',
    bank: 'ICICI',
    sender: 'VM-ICICIB',
    body: 'INR 1,850.00 spent using ICICI Bank Card XX6611 on 12-Dec-26 on IND*SWIGGY. Avl Limit: INR 48,150.00. If not you, call 1800 2662/SMS BLOCK 6611 to 9215676766',
    expect: { kind: 'expense', amount: 185_000, account: '6611', merchant: 'IND*SWIGGY', category: 'swiggy', review: false },
  },
  {
    id: 'icici-card-bill',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'Your account XX1122 has been debited with INR 12,000.00 on 13-Dec-26 towards payment of ICICI Bank Credit Card XX6611. Info: BIL*ONL.',
    expect: { kind: 'transfer', subtype: 'card_bill', amount: 1_200_000, account: '1122', to: '6611' },
  },
  {
    id: 'icici-neft-debit',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'ICICI Bank Acct XX1122 debited for Rs 15,000.00 on 14-Dec-26; LANDLORD R KUMAR credited. NEFT Ref ICIN26348001234.',
    expect: { kind: 'expense', amount: 1_500_000, account: '1122', merchant: 'LANDLORD R KUMAR', mode: 'NEFT', review: true },
  },
  {
    id: 'icici-card-refund',
    bank: 'ICICI',
    sender: 'VM-ICICIB',
    body: 'Dear Customer, a reversal of INR 1,850.00 has been credited to your ICICI Bank Credit Card XX6611 on 15-Dec-26.',
    expect: { kind: 'income', amount: 185_000, account: '6611', category: 'refund' },
  },
  {
    id: 'icici-interest',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'Dear Customer, Acct XX1122 is credited with Rs 312.00 on 16-Dec-26 towards interest.',
    expect: { kind: 'income', amount: 31_200, account: '1122', review: true },
  },
  /* ---------------- Axis ---------------- */
  {
    id: 'axis-upi-debit',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'INR 799.00 debited from A/c no. XX7788 on 14-12-26 at 19:20:11 IST. UPI/P2M/634511112222/NETFLIX. Not you? SMS BLOCKUPI Cust ID to 919951860002. Axis Bank',
    expect: { kind: 'expense', amount: 79_900, account: '7788', merchant: 'NETFLIX', ref: '634511112222', mode: 'UPI', category: 'netflix', review: false },
  },
  {
    id: 'axis-neft-credit',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'INR 5,000.00 credited to A/c no. XX7788 on 15-12-26 at 10:05:33 IST. Info- NEFT/AXIR263450012345/KAVYA R. Avl Bal INR 40,210.00 Axis Bank',
    expect: { kind: 'income', amount: 500_000, account: '7788', merchant: 'KAVYA R', mode: 'NEFT', review: true },
  },
  {
    id: 'axis-card-spent',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'Spent INR 2,150.00 Axis Bank Card no. XX2244 15-12-26 21:44:02 IST AMAZON Avl Lmt INR 97,850.00 SMS BLOCK 2244 to 919951860002',
    expect: { kind: 'expense', amount: 215_000, account: '2244', merchant: 'AMAZON', category: 'amazon', review: false },
  },
  {
    id: 'axis-card-bill',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'INR 8,400.00 debited from A/c no. XX7788 on 16-12-26 at 09:12:40 IST towards Credit Card XX2244 bill payment. Axis Bank',
    expect: { kind: 'transfer', subtype: 'card_bill', amount: 840_000, account: '7788', to: '2244' },
  },
  {
    id: 'axis-upi-credit',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'INR 650.00 credited to A/c no. XX7788 on 16-12-26 at 13:30:00 IST. UPI/P2A/634523456789/MANOJ T. Axis Bank',
    expect: { kind: 'income', amount: 65_000, account: '7788', ref: '634523456789', review: true },
  },
  {
    id: 'axis-atm',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'INR 3,000.00 withdrawn from A/c no. XX7788 on 17-12-26 at 20:01:10 IST at ATM AXIS BANDRA. Avl Bal INR 31,210.00 Axis Bank',
    expect: { kind: 'expense', amount: 300_000, account: '7788', mode: 'ATM' },
  },
  /* ---------------- Kotak ---------------- */
  {
    id: 'kotak-upi-sent',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Sent Rs.300.00 from Kotak Bank AC X3344 to rahul.m@okaxis on 16-12-26.UPI Ref 634599990001. Not you, https://kotak.com/KBANKT/Fraud',
    expect: { kind: 'expense', amount: 30_000, account: '3344', merchant: 'rahul.m@okaxis', ref: '634599990001', mode: 'UPI', review: true },
  },
  {
    id: 'kotak-upi-received',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Received Rs.1,200.00 in your Kotak Bank AC X3344 from anita.d@okhdfcbank on 17-12-26.UPI Ref:634500001111.',
    expect: { kind: 'income', amount: 120_000, account: '3344', merchant: 'anita.d@okhdfcbank', ref: '634500001111', review: true },
  },
  {
    id: 'kotak-debit-card',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Rs.1,099.00 spent at DMART AVENUE using Kotak Debit Card XX3344 on 17-12-26. Not you? Call 18602662666',
    expect: { kind: 'expense', amount: 109_900, account: '3344', merchant: 'DMART AVENUE', review: true },
  },
  {
    id: 'kotak-self-credit',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Rs 5,000.00 credited to your Kotak Bank AC X3344 from A/c XX7788 via IMPS on 18-12-26. IMPS Ref No 634566667777',
    expect: { kind: 'transfer', subtype: 'self_transfer', amount: 500_000, account: '7788', to: '3344', ref: '634566667777' },
  },
  {
    id: 'kotak-rupee-symbol',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Sent ₹75 from Kotak Bank AC X3344 to swiggy.instamart@icici on 19-12-26.UPI Ref 634511110000.',
    expect: { kind: 'expense', amount: 7_500, account: '3344', merchant: 'swiggy.instamart@icici', category: 'swiggy', review: false },
  },
  /* ---------------- Must be dropped ---------------- */
  {
    id: 'otp-hdfc-card',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: '123456 is the OTP for your transaction of Rs 2,500 at AMAZON on HDFC Bank Card XX9012. Valid for 10 mins. Do not share it with anyone.',
    expect: { skip: 'otp' },
  },
  {
    id: 'otp-sbi',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'OTP for online purchase of Rs. 1999.00 at FLIPKART thru State Bank Debit Card 1234 is 784512. Do not share this with anyone.',
    expect: { skip: 'otp' },
  },
  {
    id: 'otp-icici',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'Dear Customer, 482910 is your one time password for login to iMobile. Never share your OTP.',
    expect: { skip: 'otp' },
  },
  {
    id: 'otp-axis-verification',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'Your verification code for adding payee is 918273. Axis Bank never asks for it.',
    expect: { skip: 'otp' },
  },
  {
    id: 'promo-loan',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Congratulations! You are pre-approved for a Personal Loan of up to Rs 5,00,000. Apply now: https://hdfc.example/pl',
    expect: { skip: 'promo' },
  },
  {
    id: 'promo-cashback',
    bank: 'KOTAK',
    sender: 'BP-KOTAKB',
    body: 'Get 10% cashback up to Rs 150 on your next UPI payment. T&C apply. -Kotak',
    expect: { skip: 'promo' },
  },
  {
    id: 'promo-upgrade',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'Axis Bank: Upgrade your card to Magnus and win rewards worth Rs 10,000. Limited period offer.',
    expect: { skip: 'promo' },
  },
  {
    id: 'promo-kyc',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, your KYC update is pending. Visit your branch to avoid a hold on Rs 0 transactions.',
    expect: { skip: 'promo' },
  },
  {
    id: 'balance-only',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Avl Bal in your A/c XX4821 as on 20-12-26 is Rs 45,210.50. -HDFC Bank',
    expect: { skip: 'balance' },
  },
  {
    id: 'balance-sbi',
    bank: 'SBI',
    sender: 'AD-SBIINB',
    body: 'Dear Customer, the available balance in your A/c XX0417 is Rs 12,400.00 as on 20Dec26.',
    expect: { skip: 'balance' },
  },
  {
    id: 'failed-declined',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Your transaction of Rs 1,200 at ZOMATO using HDFC Bank Card XX9012 has been declined due to incorrect PIN.',
    expect: { skip: 'failed' },
  },
  {
    id: 'failed-upi',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'UPI txn of Rs 500 to xyz@ybl failed. Amount, if debited, will be refunded in 3 working days.',
    expect: { skip: 'failed' },
  },
  {
    id: 'failed-insufficient',
    bank: 'AXIS',
    sender: 'AX-AXISBK',
    body: 'NACH debit of INR 2,999.00 on A/c XX7788 was not successful due to insufficient funds.',
    expect: { skip: 'failed' },
  },
  {
    id: 'reminder-statement',
    bank: 'HDFC',
    sender: 'VM-HDFCCC',
    body: 'Your HDFC Bank Credit Card XX9012 statement is generated. Total Amt Due: Rs 12,340.00, Min Amt Due: Rs 620.00, Due Date: 05-Jan-27.',
    expect: { skip: 'reminder' },
  },
  {
    id: 'reminder-due',
    bank: 'SBI',
    sender: 'VM-SBICRD',
    body: 'Payment of Rs 8,000 is due on 05-Jan-27 for your SBI Card ending 5530. Pay now to avoid late fee.',
    expect: { skip: 'reminder' },
  },
  {
    id: 'reminder-collect',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'ravi.k@okicici has requested money of Rs 500 from you. Approve only if you know the person.',
    expect: { skip: 'reminder' },
  },
  {
    id: 'reminder-autodebit',
    bank: 'ICICI',
    sender: 'JD-ICICIT',
    body: 'Rs 499.00 will be debited from Acct XX1122 on 22-Dec-26 for your NETFLIX mandate.',
    expect: { skip: 'reminder' },
  },
  {
    id: 'card-payment-received',
    bank: 'HDFC',
    sender: 'VM-HDFCCC',
    body: 'Payment of Rs 10,000.00 received towards your HDFC Bank Credit Card XX9012 on 15-12-26. Thank you.',
    expect: { skip: 'card_payment_received' },
  },
  {
    id: 'card-payment-thanks',
    bank: 'ICICI',
    sender: 'VM-ICICIC',
    body: 'Dear Customer, thank you for your payment of INR 12,000.00 to ICICI Bank Credit Card XX6611.',
    expect: { skip: 'card_payment_received' },
  },
  {
    id: 'not-bank-telco',
    bank: 'OTHER',
    sender: 'VM-AIRTEL',
    body: 'Your Airtel bill of Rs 499 has been paid. Thank you.',
    expect: { skip: 'not_bank' },
  },
  {
    id: 'not-bank-person',
    bank: 'OTHER',
    sender: '+919876543210',
    body: 'Sent Rs 500 to you on GPay, check pls',
    expect: { skip: 'not_bank' },
  },
  {
    id: 'not-bank-shop',
    bank: 'OTHER',
    sender: 'BZ-ZOMATO',
    body: 'Your order of Rs 420 is on the way! Use code TREAT for 20% off next time.',
    expect: { skip: 'not_bank' },
  },
  {
    id: 'ignored-keyword',
    bank: 'HDFC',
    sender: 'AD-HDFCBK',
    body: 'Rs 1,200.00 debited from A/c XX4821 on 12-12-26 for insurance premium ACME LIFE.',
    expect: { skip: 'ignored_keyword' },
  },
];
