import { LineItem, CalculatedItem, Invoice } from '../types';

/**
 * Calculates item totals, handling intra-state vs inter-state GST or non-GST
 */
export function calculateLineItem(
  item: LineItem,
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string
): CalculatedItem {
  const quantity = Number(item.quantity) || 0;
  const unitPrice = Number(item.unitPrice) || 0;
  const discountPercent = Number(item.discountPercent) || 0;
  const rawSubtotal = quantity * unitPrice;
  const discountAmount = (rawSubtotal * discountPercent) / 100;
  const taxableAmount = Math.max(0, rawSubtotal - discountAmount);

  if (!isGstEnabled) {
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

  const taxRate = Number(item.taxRate) || 0;
  const isIntraState = companyStateCode.trim() === clientStateCode.trim();

  let cgstRate = 0;
  let cgstAmount = 0;
  let sgstRate = 0;
  let sgstAmount = 0;
  let igstRate = 0;
  let igstAmount = 0;

  if (isIntraState) {
    cgstRate = taxRate / 2;
    sgstRate = taxRate / 2;
    cgstAmount = (taxableAmount * cgstRate) / 100;
    sgstAmount = (taxableAmount * sgstRate) / 100;
  } else {
    igstRate = taxRate;
    igstAmount = (taxableAmount * igstRate) / 100;
  }

  const totalTax = cgstAmount + sgstAmount + igstAmount;
  const totalAmount = taxableAmount + totalTax;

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

/**
 * Aggregates all line items to calculate invoice totals
 */
export function calculateInvoiceTotals(
  items: LineItem[],
  isGstEnabled: boolean,
  companyStateCode: string,
  clientStateCode: string
) {
  const calculatedItems = items.map((it) =>
    calculateLineItem(it, isGstEnabled, companyStateCode, clientStateCode)
  );

  let subtotal = 0;
  let totalDiscount = 0;
  let taxableAmount = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  for (const it of calculatedItems) {
    const rawTotal = it.quantity * it.unitPrice;
    const disc = (rawTotal * (it.discountPercent || 0)) / 100;
    subtotal += rawTotal;
    totalDiscount += disc;
    taxableAmount += it.taxableAmount;
    cgstTotal += it.cgstAmount;
    sgstTotal += it.sgstAmount;
    igstTotal += it.igstAmount;
  }

  const totalTax = cgstTotal + sgstTotal + igstTotal;
  const grandTotal = Math.round((taxableAmount + totalTax) * 100) / 100;
  const isIntraState = companyStateCode.trim() === clientStateCode.trim();
  const supplyType = !isGstEnabled
    ? ('non-gst' as const)
    : isIntraState
    ? ('intra-state' as const)
    : ('inter-state' as const);

  return {
    calculatedItems,
    subtotal: Math.round(subtotal * 100) / 100,
    totalDiscount: Math.round(totalDiscount * 100) / 100,
    taxableAmount: Math.round(taxableAmount * 100) / 100,
    cgstTotal: Math.round(cgstTotal * 100) / 100,
    sgstTotal: Math.round(sgstTotal * 100) / 100,
    igstTotal: Math.round(igstTotal * 100) / 100,
    totalTax: Math.round(totalTax * 100) / 100,
    grandTotal,
    supplyType,
    amountInWords: convertNumberToIndianWords(grandTotal),
  };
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
  clientStateCode: string
): HsnSummaryRow[] {
  if (!isGstEnabled) return [];

  const summaryMap = new Map<string, HsnSummaryRow>();

  items.forEach((item) => {
    const calc = calculateLineItem(item, true, companyStateCode, clientStateCode);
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
  if (amount <= 0) return 'Rupees Zero Only';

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
 * Format currency with Indian Comma Separation (e.g. ₹ 1,50,000.00)
 */
export function formatINR(val: number): string {
  if (isNaN(val)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(val);
}
