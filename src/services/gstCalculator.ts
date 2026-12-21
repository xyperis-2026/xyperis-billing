import { LineItem, CalculatedItem, Invoice, InvoiceStatus, TaxMode } from '../types';

/**
 * Returns the Indian Financial Year label (Apr–Mar), e.g., "2026-27".
 */
export function getIndianFinancialYear(dateStr?: string): string {
  const date = dateStr ? new Date(dateStr) : new Date();
  const validDate = isNaN(date.getTime()) ? new Date() : date;
  const year = validDate.getFullYear();
  const month = validDate.getMonth(); // 0 = Jan, 3 = Apr
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

/**
 * Extracts a clean prefix code (e.g., "XP" from "XP/", "XP-2026-", or "XP").
 */
export function normalizeInvoicePrefix(rawPrefix?: string): string {
  const trimmed = (rawPrefix || 'XP').trim().toUpperCase();
  if (!trimmed) return 'XP';
  const cleaned = trimmed.replace(/[/-]\d{4}(?:-\d{2,4})?[/-]?$/i, '').replace(/[/-]+$/, '');
  return cleaned || 'XP';
}

/**
 * Generates a unique, auto-incremented invoice number in format PREFIX/FY/001 (e.g. XP/2026-27/001).
 * Scans the maximum existing numeric suffix for that prefix+FY so deletions never cause duplicates.
 */
export function generateNextInvoiceNumber(
  existingInvoices: Pick<Invoice, 'invoiceNumber'>[],
  dateStr?: string,
  rawPrefix?: string
): string {
  const prefix = normalizeInvoicePrefix(rawPrefix);
  const fy = getIndianFinancialYear(dateStr);
  const base = `${prefix}/${fy}/`;
  const existingSet = new Set(existingInvoices.map((inv) => inv.invoiceNumber.trim().toUpperCase()));

  let maxNum = 0;
  for (const inv of existingInvoices) {
    const numStr = inv.invoiceNumber.trim().toUpperCase();
    if (numStr.startsWith(base)) {
      const tail = numStr.slice(base.length);
      const parsed = parseInt(tail, 10);
      if (!isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  let nextNum = maxNum + 1;
  let candidate = `${base}${String(nextNum).padStart(3, '0')}`;
  while (existingSet.has(candidate.toUpperCase())) {
    nextNum += 1;
    candidate = `${base}${String(nextNum).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Generates a unique Payment Receipt number in format RCP/FY/001.
 */
export function generateNextReceiptNumber(
  existingInvoices: Pick<Invoice, 'payments'>[],
  dateStr?: string
): string {
  const fy = getIndianFinancialYear(dateStr);
  const base = `RCP/${fy}/`;
  let maxNum = 0;
  const used = new Set<string>();

  for (const inv of existingInvoices) {
    for (const p of inv.payments || []) {
      const r = (p.receiptNumber || '').trim().toUpperCase();
      if (!r) continue;
      used.add(r);
      if (r.startsWith(base)) {
        const parsed = parseInt(r.slice(base.length), 10);
        if (!isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }

  let next = maxNum + 1;
  let candidate = `${base}${String(next).padStart(3, '0')}`;
  while (used.has(candidate)) {
    next += 1;
    candidate = `${base}${String(next).padStart(3, '0')}`;
  }
  return candidate;
}

/**
 * Sums all recorded payments on an invoice.
 */
export function getInvoicePaidAmount(invoice: Pick<Invoice, 'payments'>): number {
  const total = (invoice.payments || []).reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  return Math.round(total * 100) / 100;
}

/**
 * Computes accurate remaining balance on an invoice.
 */
export function getInvoiceBalanceDue(invoice: Pick<Invoice, 'grandTotal' | 'payments'>): number {
  const paid = getInvoicePaidAmount(invoice);
  return Math.max(0, Math.round(((Number(invoice.grandTotal) || 0) - paid) * 100) / 100);
}

/**
 * Derives invoice status strictly from recorded payments, draft/cancelled flags, and due date.
 * Never marks an invoice as paid without recorded payments.
 */
export function deriveInvoiceStatus(
  invoice: Pick<Invoice, 'status' | 'grandTotal' | 'payments' | 'dueDate'>
): Exclude<InvoiceStatus, 'pending'> {
  if (invoice.status === 'draft') return 'draft';
  if (invoice.status === 'cancelled') return 'cancelled';

  const grandTotal = Number(invoice.grandTotal) || 0;
  const paid = getInvoicePaidAmount(invoice);

  if (grandTotal > 0 && paid >= grandTotal - 0.01) {
    return 'paid';
  }
  if (paid > 0) {
    return 'partially_paid';
  }

  const today = new Date().toISOString().split('T')[0];
  if (invoice.dueDate && invoice.dueDate < today) {
    return 'overdue';
  }

  return 'unpaid';
}

/**
 * Resolves effective split mode (intra-state vs inter-state vs non-gst) given TaxMode and state codes.
 */
export function resolveSupplyType(
  taxMode: TaxMode | undefined,
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string
): 'intra-state' | 'inter-state' | 'non-gst' {
  if (taxMode === 'none' || !isGstEnabled) return 'non-gst';
  if (taxMode === 'cgst_sgst') return 'intra-state';
  if (taxMode === 'igst') return 'inter-state';
  const cCode = (companyStateCode || '').trim();
  const clCode = (clientStateCode || '').trim();
  return cCode && clCode && cCode === clCode ? 'intra-state' : 'inter-state';
}

/**
 * Calculates a single line item supporting configurable taxMode & place of supply.
 */
export function calculateLineItem(
  item: LineItem,
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string,
  taxMode?: TaxMode
): CalculatedItem {
  const quantity = Math.max(0, Number(item.quantity) || 0);
  const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
  const discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
  const rawSubtotal = quantity * unitPrice;
  const discountAmount = (rawSubtotal * discountPercent) / 100;
  const taxableAmount = Math.max(0, Math.round((rawSubtotal - discountAmount) * 100) / 100);

  const supplyType = resolveSupplyType(taxMode, isGstEnabled, companyStateCode, clientStateCode);

  if (supplyType === 'non-gst') {
    return {
      ...item,
      taxableAmount,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: 0,
      igstAmount: 0,
      totalAmount: taxableAmount,
    };
  }

  const taxRate = Math.max(0, Number(item.taxRate) || 0);
  let cgstRate = 0;
  let cgstAmount = 0;
  let sgstRate = 0;
  let sgstAmount = 0;
  let igstRate = 0;
  let igstAmount = 0;

  if (supplyType === 'intra-state') {
    cgstRate = taxRate / 2;
    sgstRate = taxRate / 2;
    cgstAmount = Math.round(((taxableAmount * cgstRate) / 100) * 100) / 100;
    sgstAmount = Math.round(((taxableAmount * sgstRate) / 100) * 100) / 100;
  } else {
    igstRate = taxRate;
    igstAmount = Math.round(((taxableAmount * igstRate) / 100) * 100) / 100;
  }

  const totalAmount = Math.round((taxableAmount + cgstAmount + sgstAmount + igstAmount) * 100) / 100;

  return {
    ...item,
    taxableAmount,
    cgstRate,
    cgstAmount,
    sgstRate,
    sgstAmount,
    igstRate,
    igstAmount,
    totalAmount,
  };
}

export interface ComputeTotalsOptions {
  items: LineItem[];
  isGstEnabled: boolean;
  taxMode?: TaxMode;
  companyStateCode: string;
  clientStateCode: string;
  overallDiscount?: number;
  overallDiscountType?: 'flat' | 'percent';
  additionalCharges?: number;
}

/**
 * Full invoice totals engine supporting TaxMode, overall discount, additional charges, and exact GST split.
 */
export function computeInvoiceFinancials(opts: ComputeTotalsOptions) {
  const {
    items,
    isGstEnabled,
    taxMode,
    companyStateCode,
    clientStateCode,
    overallDiscount = 0,
    overallDiscountType = 'flat',
    additionalCharges = 0,
  } = opts;

  const supplyType = resolveSupplyType(taxMode, isGstEnabled, companyStateCode, clientStateCode);
  const effectiveGst = supplyType !== 'non-gst';

  const calculatedItems = items.map((it) =>
    calculateLineItem(it, effectiveGst, companyStateCode, clientStateCode, taxMode)
  );

  let subtotal = 0;
  let lineDiscount = 0;
  let preOverallTaxable = 0;
  let rawCgst = 0;
  let rawSgst = 0;
  let rawIgst = 0;

  for (const it of calculatedItems) {
    const qty = Math.max(0, Number(it.quantity) || 0);
    const price = Math.max(0, Number(it.unitPrice) || 0);
    const discPct = Math.min(100, Math.max(0, Number(it.discountPercent) || 0));
    const rawTotal = qty * price;
    subtotal += rawTotal;
    lineDiscount += (rawTotal * discPct) / 100;
    preOverallTaxable += it.taxableAmount;
    rawCgst += it.cgstAmount;
    rawSgst += it.sgstAmount;
    rawIgst += it.igstAmount;
  }

  const safeOverallInput = Math.max(0, Number(overallDiscount) || 0);
  const overallDiscountAmount =
    overallDiscountType === 'percent'
      ? Math.min(preOverallTaxable, (preOverallTaxable * Math.min(100, safeOverallInput)) / 100)
      : Math.min(preOverallTaxable, safeOverallInput);

  const taxableAmount = Math.max(0, preOverallTaxable - overallDiscountAmount);
  const ratio = preOverallTaxable > 0 ? taxableAmount / preOverallTaxable : 0;

  const cgstTotal = effectiveGst ? Math.round(rawCgst * ratio * 100) / 100 : 0;
  const sgstTotal = effectiveGst ? Math.round(rawSgst * ratio * 100) / 100 : 0;
  const igstTotal = effectiveGst ? Math.round(rawIgst * ratio * 100) / 100 : 0;
  const totalTax = Math.round((cgstTotal + sgstTotal + igstTotal) * 100) / 100;

  const extraCharges = Math.max(0, Number(additionalCharges) || 0);
  const grandTotal = Math.round((taxableAmount + totalTax + extraCharges) * 100) / 100;
  const totalDiscount = Math.round((lineDiscount + overallDiscountAmount) * 100) / 100;

  return {
    calculatedItems,
    subtotal: Math.round(subtotal * 100) / 100,
    lineDiscount: Math.round(lineDiscount * 100) / 100,
    overallDiscountAmount: Math.round(overallDiscountAmount * 100) / 100,
    totalDiscount,
    taxableAmount: Math.round(taxableAmount * 100) / 100,
    cgstTotal,
    sgstTotal,
    igstTotal,
    totalTax,
    additionalCharges: Math.round(extraCharges * 100) / 100,
    grandTotal,
    supplyType,
    amountInWords: convertNumberToIndianWords(grandTotal),
  };
}

/**
 * Backward-compatible aggregator used by QuotationManagement, PackageManagement, etc.
 */
export function calculateInvoiceTotals(
  items: LineItem[],
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string
) {
  return computeInvoiceFinancials({
    items,
    isGstEnabled,
    companyStateCode,
    clientStateCode,
  });
}

/**
 * HSN/SAC-wise tax summary table (as required by GST rules)
 */
export interface HsnSummaryRow {
  hsnSac: string;
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalTax: number;
}

export function generateHsnSummary(
  items: LineItem[],
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string,
  taxMode?: TaxMode
): HsnSummaryRow[] {
  const supplyType = resolveSupplyType(taxMode, isGstEnabled, companyStateCode, clientStateCode);
  if (supplyType === 'non-gst') return [];

  const summaryMap = new Map<string, HsnSummaryRow>();

  items.forEach((item) => {
    const calc = calculateLineItem(item, true, companyStateCode, clientStateCode, taxMode);
    const sac = item.hsnSac?.trim() || 'General';

    if (!summaryMap.has(sac)) {
      summaryMap.set(sac, {
        hsnSac: sac,
        taxableValue: 0,
        cgstRate: calc.cgstRate,
        cgstAmount: 0,
        sgstRate: calc.sgstRate,
        sgstAmount: 0,
        igstRate: calc.igstRate,
        igstAmount: 0,
        totalTax: 0,
      });
    }

    const entry = summaryMap.get(sac)!;
    entry.taxableValue += calc.taxableAmount;
    entry.cgstAmount += calc.cgstAmount;
    entry.sgstAmount += calc.sgstAmount;
    entry.igstAmount += calc.igstAmount;
    entry.totalTax += calc.cgstAmount + calc.sgstAmount + calc.igstAmount;
  });

  return Array.from(summaryMap.values()).map((row) => ({
    ...row,
    taxableValue: Math.round(row.taxableValue * 100) / 100,
    cgstAmount: Math.round(row.cgstAmount * 100) / 100,
    sgstAmount: Math.round(row.sgstAmount * 100) / 100,
    igstAmount: Math.round(row.igstAmount * 100) / 100,
    totalTax: Math.round(row.totalTax * 100) / 100,
  }));
}

/**
 * Converts numeric amount to Indian currency words
 * e.g. 118000 -> "Rupees One Lakh Eighteen Thousand Only"
 */
export function convertNumberToIndianWords(amount: number): string {
  if (!amount || amount <= 0) return 'Rupees Zero Only';

  const single = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const double = [
    'Ten',
    'Eleven',
    'Twelve',
    'Thirteen',
    'Fourteen',
    'Fifteen',
    'Sixteen',
    'Seventeen',
    'Eighteen',
    'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n: number): string {
    if (n === 0) return '';
    if (n < 10) return single[n];
    if (n >= 10 && n < 20) return double[n - 10];
    const t = Math.floor(n / 10);
    const r = n % 10;
    return (tens[t] + (r > 0 ? ' ' + single[r] : '')).trim();
  }

  function convertThreeDigits(n: number): string {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    let str = '';
    if (h > 0) {
      str += single[h] + ' Hundred';
    }
    if (rem > 0) {
      if (str !== '') str += ' and ';
      str += convertTwoDigits(rem);
    }
    return str.trim();
  }

  const [rupeesPart, paisePart] = amount.toFixed(2).split('.');
  let n = parseInt(rupeesPart, 10);

  if (n === 0 && parseInt(paisePart, 10) === 0) return 'Rupees Zero Only';

  let words = '';

  const crores = Math.floor(n / 10000000);
  n %= 10000000;

  const lakhs = Math.floor(n / 100000);
  n %= 100000;

  const thousands = Math.floor(n / 1000);
  n %= 1000;

  const hundreds = n;

  if (crores > 0) {
    words += convertTwoDigits(crores) + ' Crore ';
  }
  if (lakhs > 0) {
    words += convertTwoDigits(lakhs) + ' Lakh ';
  }
  if (thousands > 0) {
    words += convertTwoDigits(thousands) + ' Thousand ';
  }
  if (hundreds > 0) {
    words += convertThreeDigits(hundreds) + ' ';
  }

  words = words.trim();
  let result = words ? `Rupees ${words}` : '';

  const paise = parseInt(paisePart, 10);
  if (paise > 0) {
    const paiseWords = convertTwoDigits(paise);
    result += (result ? ' and ' : 'Rupees ') + `${paiseWords} Paise`;
  }

  return `${result} Only`;
}

/**
 * Format currency with Indian Comma Separation (e.g. ₹1,50,000.00)
 */
export function formatINR(val: number): string {
  const num = Number(val);
  if (isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(num);
}

/**
 * PDF-safe INR string using "Rs." since standard Helvetica in jsPDF lacks the ₹ glyph.
 */
export function formatINRForPdf(val: number): string {
  const num = Number(val);
  if (isNaN(num)) return 'Rs. 0.00';
  return `Rs. ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
