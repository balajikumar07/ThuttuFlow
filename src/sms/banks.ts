/**
 * Bank and card SMS senders (Phase 9a). Indian senders look like "AD-HDFCBK", "VM-SBIINB",
 * "JD-ICICIT-S": a 2-letter operator/circle prefix, a 6-letter header, sometimes a -S/-T/-P
 * suffix. First banks (DECISIONS default): HDFC, SBI, ICICI, Axis, Kotak and their cards, plus
 * City Union Bank (owner, 2026-12-15).
 */
export type BankCode = 'HDFC' | 'SBI' | 'ICICI' | 'AXIS' | 'KOTAK' | 'CUB';

export const BANK_NAMES: Record<BankCode, string> = {
  HDFC: 'HDFC Bank',
  SBI: 'SBI',
  ICICI: 'ICICI Bank',
  AXIS: 'Axis Bank',
  KOTAK: 'Kotak Mahindra Bank',
  CUB: 'City Union Bank',
};

/** 6-letter headers per bank (bank accounts and credit cards). */
const HEADERS: Record<BankCode, readonly string[]> = {
  HDFC: ['HDFCBK', 'HDFCBN', 'HDFCCC', 'HDFCSC'],
  SBI: ['SBIINB', 'SBIPSG', 'SBIUPI', 'CBSSBI', 'SBICRD', 'SBIATM', 'SBYONO', 'ATMSBI'],
  ICICI: ['ICICIB', 'ICICIT', 'ICICIC', 'ICICIO'],
  AXIS: ['AXISBK', 'AXISCC', 'AXISMR', 'AXISBN'],
  KOTAK: ['KOTAKB', 'KOTAKM', 'KMBLTD', 'KOTAKC'],
  // Added 2026-12-15 (owner banks with CUB). Headers not yet confirmed from a real SMS.
  CUB: ['CUBANK', 'CUBLTD', 'CUBSMS'],
};

/** Every known bank and card header, for the native reader's sender filter (Phase 9b). */
export const ALL_HEADERS: readonly string[] = Object.values(HEADERS).flat();

/** "vm-hdfcbk-s" → "VM-HDFCBK"; plain numbers and names are upper-cased as they are. */
export function normalizeSender(sender: string): string {
  const s = sender.trim().toUpperCase().replace(/\s+/g, '');
  const m = /^([A-Z]{2})-([A-Z0-9]{3,9})(?:-[A-Z])?$/.exec(s);
  return m ? `${m[1]}-${m[2]}` : s;
}

/** The 6-letter header without the prefix: "VM-HDFCBK" → "HDFCBK". */
export function senderHeader(sender: string): string {
  const n = normalizeSender(sender);
  const i = n.indexOf('-');
  return i >= 0 ? n.slice(i + 1) : n;
}

export function bankOfSender(sender: string): BankCode | null {
  const h = senderHeader(sender);
  for (const [code, list] of Object.entries(HEADERS) as [BankCode, readonly string[]][]) {
    if (list.includes(h)) return code;
  }
  return null;
}

/** Card-issuer headers (their SMS are about a credit card). */
export function isCardSender(sender: string): boolean {
  return ['HDFCCC', 'SBICRD', 'ICICIC', 'AXISCC', 'KOTAKC'].includes(senderHeader(sender));
}

/** A header the user set on an account ("SMS keyword"), matched inside the sender. */
export function matchesKeyword(sender: string, keyword: string | null | undefined): boolean {
  const k = (keyword ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return k.length >= 3 && normalizeSender(sender).replace(/[^A-Z0-9]/g, '').includes(k);
}
