import { Invoice, CompanyProfile } from '../types';
import { calculateLineItem, generateHsnSummary } from './gstCalculator';

/**
 * Generates official GSTR-1 JSON compatible with the GST Portal offline utility schema
 */
export function generateGstr1Json(
  invoices: Invoice[],
  company: CompanyProfile,
  periodMonth: number, // 1 to 12
  periodYear: number
): string {
  // Filter only GST invoices for the selected period
  const gstInvoices = invoices.filter((inv) => {
    if (!inv.isGstInvoice) return false;
    const invDate = new Date(inv.date);
    return invDate.getMonth() + 1 === periodMonth && invDate.getFullYear() === periodYear;
  });

  const fp = `${String(periodMonth).padStart(2, '0')}${periodYear}`;

  // Group B2B by Client GSTIN
  const b2bMap = new Map<string, any[]>();
  const b2csList: any[] = [];
  const hsnMap = new Map<string, any>();

  gstInvoices.forEach((inv) => {
    const isB2B = Boolean(inv.clientGstin && inv.clientGstin.trim().length >= 15);
    const posCode = inv.clientStateCode ? inv.clientStateCode.padStart(2, '0') : company.stateCode;

    const itemsPayload = inv.items.map((item, idx) => {
      const calc = calculateLineItem(item, true, company.stateCode, inv.clientStateCode);
      return {
        num: idx + 1,
        itm_det: {
          txval: calc.taxableAmount,
          rt: item.taxRate,
          iamt: calc.igstAmount,
          camt: calc.cgstAmount,
          samt: calc.sgstAmount,
          csamt: 0,
        },
      };
    });

    if (isB2B) {
      const ctin = inv.clientGstin!.toUpperCase();
      if (!b2bMap.has(ctin)) {
        b2bMap.set(ctin, []);
      }
      b2bMap.get(ctin)!.push({
        inum: inv.invoiceNumber,
        idt: formatDateForGst(inv.date),
        val: inv.grandTotal,
        pos: posCode,
        rchrg: inv.reverseCharge ? 'Y' : 'N',
        etin: '',
        inv_typ: 'R',
        itms: itemsPayload,
      });
    } else {
      // B2C Supply
      inv.items.forEach((item) => {
        const calc = calculateLineItem(item, true, company.stateCode, inv.clientStateCode);
        b2csList.push({
          sply_ty: inv.supplyType === 'inter-state' ? 'INTER' : 'INTRA',
          pos: posCode,
          typ: 'OE',
          txval: calc.taxableAmount,
          rt: item.taxRate,
          iamt: calc.igstAmount,
          camt: calc.cgstAmount,
          samt: calc.sgstAmount,
          csamt: 0,
        });
      });
    }

    // Accumulate HSN/SAC summary
    inv.items.forEach((item) => {
      const sac = item.hsnSac?.trim() || '998314';
      const calc = calculateLineItem(item, true, company.stateCode, inv.clientStateCode);
      if (!hsnMap.has(sac)) {
        hsnMap.set(sac, {
          num: hsnMap.size + 1,
          hsn_sc: sac,
          desc: item.description,
          uqc: 'OTH',
          qty: 0,
          val: 0,
          txval: 0,
          iamt: 0,
          camt: 0,
          samt: 0,
          csamt: 0,
        });
      }
      const hsnEntry = hsnMap.get(sac)!;
      hsnEntry.qty += Number(item.quantity) || 1;
      hsnEntry.val += calc.totalAmount;
      hsnEntry.txval += calc.taxableAmount;
      hsnEntry.iamt += calc.igstAmount;
      hsnEntry.camt += calc.cgstAmount;
      hsnEntry.samt += calc.sgstAmount;
    });
  });

  const b2bPayload = Array.from(b2bMap.entries()).map(([ctin, invList]) => ({
    ctin,
    inv: invList,
  }));

  const docIssuePayload = {
    doc_det: [
      {
        doc_num: 1,
        doc_typ: 'Invoices for outward supply',
        docs: [
          {
            num: 1,
            from: gstInvoices[0]?.invoiceNumber || 'INV-001',
            to: gstInvoices[gstInvoices.length - 1]?.invoiceNumber || 'INV-001',
            totnum: gstInvoices.length,
            canc: 0,
            net_issue: gstInvoices.length,
          },
        ],
      },
    ],
  };

  const gstr1 = {
    gstin: company.gstin || '29AAACN1234F1Z8',
    fp,
    version: 'GSTR1_v2.0',
    hash: 'hash',
    b2b: b2bPayload,
    b2cs: b2csList,
    hsn: { data: Array.from(hsnMap.values()) },
    doc_issue: docIssuePayload,
  };

  return JSON.stringify(gstr1, null, 2);
}

/**
 * Format YYYY-MM-DD to DD-MM-YYYY as expected by GST Portal
 */
function formatDateForGst(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return dateStr;
}

/**
 * Generates CSV string for GSTR-1 Inward/Outward invoices
 */
export function generateGstr1Csv(invoices: Invoice[], company: CompanyProfile): string {
  const headers = [
    'GSTIN/UIN of Recipient',
    'Receiver Name',
    'Invoice Number',
    'Invoice date',
    'Invoice Value',
    'Place Of Supply',
    'Reverse Charge',
    'Applicable % of Tax Rate',
    'Invoice Type',
    'E-Commerce GSTIN',
    'Rate',
    'Taxable Value',
    'Cess Amount',
    'Integrated Tax (IGST)',
    'Central Tax (CGST)',
    'State Tax (SGST)',
  ];

  const rows: string[][] = [];

  invoices
    .filter((inv) => inv.isGstInvoice)
    .forEach((inv) => {
      inv.items.forEach((item) => {
        const calc = calculateLineItem(item, true, company.stateCode, inv.clientStateCode);
        rows.push([
          `"${inv.clientGstin || 'URP'}"`,
          `"${inv.clientName.replace(/"/g, '""')}"`,
          `"${inv.invoiceNumber}"`,
          `"${formatDateForGst(inv.date)}"`,
          inv.grandTotal.toFixed(2),
          `"${inv.clientStateCode ? inv.clientStateCode + '-' + inv.clientState : company.state}"`,
          `"${inv.reverseCharge ? 'Y' : 'N'}"`,
          '""',
          '"Regular"',
          '""',
          String(item.taxRate),
          calc.taxableAmount.toFixed(2),
          '0.00',
          calc.igstAmount.toFixed(2),
          calc.cgstAmount.toFixed(2),
          calc.sgstAmount.toFixed(2),
        ]);
      });
    });

  return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

/**
 * Generates GSTR-3B Summary CSV
 */
export function generateGstr3bCsv(invoices: Invoice[], company: CompanyProfile): string {
  const gstInvoices = invoices.filter((i) => i.isGstInvoice);
  const nonGstInvoices = invoices.filter((i) => !i.isGstInvoice);

  let totalTaxable = 0;
  let totalIgst = 0;
  let totalCgst = 0;
  let totalSgst = 0;

  gstInvoices.forEach((inv) => {
    totalTaxable += inv.taxableAmount;
    totalIgst += inv.igstTotal;
    totalCgst += inv.cgstTotal;
    totalSgst += inv.sgstTotal;
  });

  const totalNonGst = nonGstInvoices.reduce((acc, curr) => acc + curr.taxableAmount, 0);

  const lines = [
    `"GSTR-3B Monthly Return Summary"`,
    `"Company:","${company.name}"`,
    `"GSTIN:","${company.gstin}"`,
    `"Date Generated:","${new Date().toLocaleDateString('en-IN')}"`,
    '',
    `"Table 3.1: Details of Outward Supplies and inward supplies liable to reverse charge"`,
    `"Nature of Supplies","Total Taxable Value (₹)","Integrated Tax IGST (₹)","Central Tax CGST (₹)","State/UT Tax SGST (₹)","Cess"`,
    `"(a) Outward taxable supplies (other than zero rated, nil rated and exempted)",${totalTaxable.toFixed(
      2
    )},${totalIgst.toFixed(2)},${totalCgst.toFixed(2)},${totalSgst.toFixed(2)},0.00`,
    `"(b) Outward taxable supplies (zero rated)",0.00,0.00,0.00,0.00,0.00`,
    `"(c) Other outward supplies (Nil rated, exempted)",0.00,0.00,0.00,0.00,0.00`,
    `"(d) Inward supplies (liable to reverse charge)",0.00,0.00,0.00,0.00,0.00`,
    `"(e) Non-GST outward supplies",${totalNonGst.toFixed(2)},0.00,0.00,0.00,0.00`,
    '',
    `"Total Tax Liability",${(totalTaxable + totalNonGst).toFixed(2)},${totalIgst.toFixed(
      2
    )},${totalCgst.toFixed(2)},${totalSgst.toFixed(2)},0.00`,
  ];

  return lines.join('\n');
}

/**
 * Triggers file download in browser
 */
export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
