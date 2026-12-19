import type { jsPDF as JsPDFInstance } from 'jspdf';
import { Invoice, Quotation, CompanyProfile, CompanyAuthority } from '../types';
import { calculateLineItem, generateHsnSummary, formatINR } from './gstCalculator';

const DEFAULT_AUTHORITIES: CompanyAuthority[] = [
  { id: 'auth_1', name: 'Sanjay R', position: 'Founder', din: '' },
  { id: 'auth_2', name: 'Samikshaa S', position: 'Founder', din: '' },
];

/**
 * Returns normalized list of founders/authorized signatories from company profile,
 * falling back to default Xyperis Tech founders when none are configured.
 */
export function getCompanyAuthorities(company: CompanyProfile): CompanyAuthority[] {
  if (company.authorities && company.authorities.length > 0) {
    return company.authorities.map((auth, idx) => ({
      id: auth.id || `auth_${idx + 1}`,
      name: auth.name?.trim() || 'Authorized Signatory',
      position: auth.position?.trim() || '',
      din: auth.din?.trim() || '',
    }));
  }
  return DEFAULT_AUTHORITIES;
}

/**
 * Draws the official vertical Authority Signatures block:
 * Client Signature -> Company Seal -> Dynamic Authorities (2-column grid per row).
 * Returns the updated vertical cursor y.
 */
function drawAuthoritySignaturesBox(
  doc: JsPDFInstance,
  opts: {
    y: number;
    margin: number;
    pageWidth: number;
    pageHeight: number;
    contentWidth: number;
    clientTitle: string;
    clientSubtitle?: string;
    sealSubtitle: string;
    company: CompanyProfile;
  }
): number {
  const { margin, pageWidth, pageHeight, contentWidth, clientTitle, clientSubtitle, sealSubtitle, company } = opts;
  let y = opts.y;

  const authorities = getCompanyAuthorities(company);
  const clientHeaderHeight = clientSubtitle ? 18 : 16;
  const sealSectionHeight = 21;

  // Group authorities into rows of 2
  const rows: CompanyAuthority[][] = [];
  for (let i = 0; i < authorities.length; i += 2) {
    rows.push(authorities.slice(i, i + 2));
  }

  const rowHeights = rows.map((row) => (row.some((a) => Boolean(a.din)) ? 25.5 : 22.5));
  const totalAuthHeight = rowHeights.reduce((sum, h) => sum + h, 0);
  const sigBoxHeight = clientHeaderHeight + sealSectionHeight + totalAuthHeight;

  if (y + sigBoxHeight > pageHeight - 16) {
    doc.addPage();
    y = margin;
  }

  // Outer container box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, contentWidth, sigBoxHeight, 'FD');

  // Row 1: Client Signature (Top)
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, clientHeaderHeight, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y + clientHeaderHeight, pageWidth - margin, y + clientHeaderHeight);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text(clientTitle, margin + 4, y + 5);

  if (clientSubtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(71, 85, 105);
    doc.text(clientSubtitle, margin + 4, y + 9.2);
    doc.text('Client Signature: _______________________________', margin + 4, y + 14.5);
    doc.text('Date: _____________________', pageWidth - margin - 4, y + 14.5, { align: 'right' });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('Client Signature: _______________________________', margin + 4, y + 12.2);
    doc.text('Date: _____________________', pageWidth - margin - 4, y + 12.2, { align: 'right' });
  }

  // Row 2: Xyperis Tech Company Seal / Stamp (Middle)
  const sealRowY = y + clientHeaderHeight;
  const sealBoxWidth = 58;
  const sealBoxHeight = 16;
  const sealBoxX = margin + (contentWidth - sealBoxWidth) / 2;

  doc.setDrawColor(100, 116, 139);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.rect(sealBoxX, sealRowY + 2.5, sealBoxWidth, sealBoxHeight, 'D');
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('[ Company Seal / Stamp ]', sealBoxX + sealBoxWidth / 2, sealRowY + 7.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.text((company.name || 'Xyperis Pvt. Ltd.').toUpperCase(), sealBoxX + sealBoxWidth / 2, sealRowY + 12, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(148, 163, 184);
  doc.text(sealSubtitle, sealBoxX + sealBoxWidth / 2, sealRowY + 15.8, { align: 'center' });

  // Divider above Authorities rows
  let rowY = sealRowY + sealSectionHeight;
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, rowY, pageWidth - margin, rowY);

  // Row 3+: Dynamic Founders & Authorized Signatories in 2 equal columns
  const twoColWidth = contentWidth / 2;
  const leftX = margin + 4;
  const rightX = pageWidth - margin - 4;

  rows.forEach((row, rowIdx) => {
    const rHeight = rowHeights[rowIdx];

    if (rowIdx > 0) {
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, rowY, pageWidth - margin, rowY);
    }

    if (row.length === 2) {
      doc.setDrawColor(241, 245, 249);
      doc.line(margin + twoColWidth, rowY + 2, margin + twoColWidth, rowY + rHeight - 2);
    }

    row.forEach((auth, colIdx) => {
      const isRight = colIdx === 1;
      const x = isRight ? rightX : leftX;
      const alignOpt = isRight ? ({ align: 'right' } as const) : undefined;
      const label = auth.position ? `${auth.name} (${auth.position})` : auth.name;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`For ${company.name || 'Xyperis Pvt. Ltd.'}`, x, rowY + 4.8, alignOpt);

      doc.setDrawColor(148, 163, 184);
      if (isRight) {
        doc.line(rightX - 54, rowY + 13, rightX, rowY + 13);
      } else {
        doc.line(leftX, rowY + 13, leftX + 54, rowY + 13);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(15, 23, 42);
      doc.text(label, x, rowY + 16.9, alignOpt);

      if (auth.din) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(71, 85, 105);
        doc.text(`DIN: ${auth.din}`, x, rowY + 20.1, alignOpt);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(100, 116, 139);
        doc.text('Authorized Signatory', x, rowY + 23.1, alignOpt);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.3);
        doc.setTextColor(100, 116, 139);
        doc.text('Authorized Signatory', x, rowY + 20.2, alignOpt);
      }
    });

    rowY += rHeight;
  });

  return y + sigBoxHeight + 3;
}

/**
 * Generates UPI payment payload string
 * Format: upi://pay?pa={upiId}&pn={companyName}&am={amount}&cu=INR&tn={invoiceNo}
 */
export function generateUpiString(
  upiId: string,
  companyName: string,
  amount: number,
  invoiceNo: string
): string {
  const cleanUpi = encodeURIComponent(upiId.trim());
  const cleanPn = encodeURIComponent(companyName.trim());
  const cleanTn = encodeURIComponent(`Payment for ${invoiceNo}`);
  return `upi://pay?pa=${cleanUpi}&pn=${cleanPn}&am=${amount.toFixed(2)}&cu=INR&tn=${cleanTn}`;
}

/**
 * Generates and downloads a professional, pixel-perfect Tax Invoice PDF for Xyperis Tech
 */
export async function downloadInvoicePdf(
  invoice: Invoice,
  company: CompanyProfile
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 12;
  const contentWidth = pageWidth - margin * 2; // 186mm
  let y = margin;

  // 1. Header band (Corporate Slate Navy)
  doc.setFillColor(15, 23, 42); // #0F172A
  doc.rect(margin, y, contentWidth, 22, 'F');

  // Header Left: Company Identity
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text((company.name || 'Xyperis Pvt. Ltd.').toUpperCase(), margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225); // slate-300
  doc.text('Enterprise IT Products, Cloud Services & Billing Suite', margin + 5, y + 13);
  doc.text(
    `${company.email || 'xyperistech@gmail.com'}  |  ${company.phone || '+91 80 4920 8800'}  |  ${company.website || 'https://xyperis.com'}`,
    margin + 5,
    y + 17.5
  );

  // Header Right: Document Title & Invoice Badge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  const docTitle = invoice.isGstInvoice ? 'TAX INVOICE' : 'COMMERCIAL INVOICE';
  doc.text(docTitle, pageWidth - margin - 5, y + 8, { align: 'right' });

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(226, 232, 240);
  doc.text('Original for Recipient', pageWidth - margin - 5, y + 13, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text(`Invoice No: ${invoice.invoiceNumber}`, pageWidth - margin - 5, y + 17.5, { align: 'right' });

  y += 25;

  // 2. Supplier & Billed-To Recipient Cards (Two balanced cards)
  const cardWidth = (contentWidth - 4) / 2; // 91mm each
  const cardHeight = 27;

  // Left Card: Supplier Details
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, cardWidth, cardHeight, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('SUPPLIER (SERVICE PROVIDER)', margin + 3.5, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(company.name || 'Xyperis Pvt. Ltd.', margin + 3.5, y + 9.5);
  doc.text(
    `${company.addressLine1}${company.addressLine2 ? ', ' + company.addressLine2 : ''}`,
    margin + 3.5,
    y + 13.5
  );
  doc.text(`${company.city}, ${company.state} - ${company.pincode}`, margin + 3.5, y + 17.5);
  doc.text(`GSTIN: ${company.gstin || '29AAACX1234F1Z8'}  |  PAN: ${company.pan || 'AAACX1234F'}`, margin + 3.5, y + 21.5);
  doc.text(`State: ${company.state} (Code: ${company.stateCode})`, margin + 3.5, y + 25);

  // Right Card: Billed To Details
  const rightCardX = margin + cardWidth + 4;
  doc.setFillColor(248, 250, 252);
  doc.rect(rightCardX, y, cardWidth, cardHeight, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`BILLED TO: ${invoice.clientName}`, rightCardX + 3.5, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  const clientAddrLines = doc.splitTextToSize(
    `${invoice.clientAddress || ''}, ${invoice.clientCity || ''}, ${invoice.clientState || ''}`,
    cardWidth - 7
  );
  doc.text(clientAddrLines.slice(0, 2), rightCardX + 3.5, y + 9.5);

  doc.text(
    `GSTIN: ${invoice.clientGstin || 'Unregistered B2C'}  |  State: ${invoice.clientStateCode || 'N/A'}`,
    rightCardX + 3.5,
    y + 17.5
  );
  doc.text(
    `Invoice Date: ${invoice.date}   |   Due Date: ${invoice.dueDate}`,
    rightCardX + 3.5,
    y + 21.5
  );
  doc.text(
    `Place of Supply: ${invoice.placeOfSupply} (${invoice.supplyType.toUpperCase()})`,
    rightCardX + 3.5,
    y + 25
  );

  y += cardHeight + 3.5;

  // 3. Items Table Header
  // Columns: # (8mm), Description & SAC (74mm), SAC (16mm), Qty (14mm), Unit Price (22mm), Disc% (14mm), Tax% (16mm), Total (22mm) = 186mm
  const colWidths = [8, 74, 16, 14, 22, 14, 16, 22];
  const headers = ['#', 'Item & SAC Description', 'SAC', 'Qty', 'Unit Price', 'Disc%', 'Tax %', 'Total (INR)'];

  doc.setFillColor(241, 245, 249); // slate-100
  doc.rect(margin, y, contentWidth, 6.5, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y + 6.5, pageWidth - margin, y + 6.5);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);

  let curX = margin;
  headers.forEach((h, idx) => {
    const isRight = idx >= 3;
    if (isRight) {
      doc.text(h, curX + colWidths[idx] - 2, y + 4.5, { align: 'right' });
    } else {
      doc.text(h, curX + 2, y + 4.5);
    }
    curX += colWidths[idx];
  });

  y += 7;

  // 4. Items Table Rows
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);

  invoice.items.forEach((item, index) => {
    const calc = calculateLineItem(
      item,
      invoice.isGstInvoice,
      company.stateCode,
      invoice.clientStateCode
    );

    const descLines = doc.splitTextToSize(item.description, colWidths[1] - 4);
    const rowHeight = Math.max(5.5, descLines.length * 3.5 + 1);

    // Page-break safety check inside table
    if (y + rowHeight > pageHeight - 75) {
      doc.addPage();
      y = margin;
    }

    let cellX = margin;
    doc.text(String(index + 1), cellX + 2, y + 3.8);
    cellX += colWidths[0];

    doc.text(descLines, cellX + 2, y + 3.8);
    cellX += colWidths[1];

    doc.text(item.hsnSac || '998314', cellX + 2, y + 3.8);
    cellX += colWidths[2];

    doc.text(`${item.quantity} ${item.unit || ''}`, cellX + colWidths[3] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[3];

    doc.text(`₹${Number(item.unitPrice).toLocaleString('en-IN')}`, cellX + colWidths[4] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[4];

    doc.text(`${item.discountPercent || 0}%`, cellX + colWidths[5] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[5];

    doc.text(invoice.isGstInvoice ? `${item.taxRate}%` : '0%', cellX + colWidths[6] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[6];

    doc.text(
      `₹${Number(calc.totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
      cellX + colWidths[7] - 2,
      y + 3.8,
      { align: 'right' }
    );

    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y, pageWidth - margin, y);
    y += 1;
  });

  y += 2.5;

  // 5. Two-Column Middle Section:
  // Left: Bank & UPI QR Code (and HSN Breakdown if GST)
  // Right: Subtotal, Taxes, Grand Total, and Amount in words
  const leftColWidth = 100;
  const rightColWidth = contentWidth - leftColWidth - 4; // 82mm
  const rightColX = margin + leftColWidth + 4;
  const midStartY = y;

  // Check if enough room exists on this page for totals & bank
  if (y + 55 > pageHeight - 50) {
    doc.addPage();
    y = margin;
  }

  let leftY = y;

  // Bank & UPI Section with QR Code (Left Column)
  const qrSize = 20;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, leftY, leftColWidth, 25, 'FD');

  try {
    const upiUri = generateUpiString(
      company.upiId || 'xyperis.tech@hdfcbank',
      company.name || 'Xyperis Pvt. Ltd.',
      invoice.grandTotal,
      invoice.invoiceNumber
    );
    const QRCode = (await import('qrcode')).default;
    const qrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 100 });
    doc.addImage(qrDataUrl, 'PNG', margin + 2.5, leftY + 2.5, qrSize, qrSize);
  } catch (err) {
    console.warn('QR code generation error:', err);
  }

  const bankTextX = margin + qrSize + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(15, 23, 42);
  doc.text('BANK TRANSFER & UPI PAYMENT', bankTextX, leftY + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Bank: ${company.bankName || 'HDFC Bank Ltd.'}`, bankTextX, leftY + 9);
  doc.text(`A/C No: ${company.bankAccountNo || '50200048192841'}`, bankTextX, leftY + 13);
  doc.text(`IFSC: ${company.bankIfsc || 'HDFC0001234'}`, bankTextX, leftY + 17);
  doc.text(`VPA: ${company.upiId || 'xyperis.tech@hdfcbank'}`, bankTextX, leftY + 21);

  leftY += 27;

  // HSN Breakdown (Below Bank Box on Left if GST invoice)
  if (invoice.isGstInvoice) {
    const hsnRows = generateHsnSummary(
      invoice.items,
      true,
      company.stateCode,
      invoice.clientStateCode
    );

    doc.setFillColor(248, 250, 252);
    doc.rect(margin, leftY, leftColWidth, 4.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('HSN/SAC TAX SUMMARY BREAKDOWN', margin + 2, leftY + 3.2);

    leftY += 5.5;
    doc.setFontSize(6);
    doc.setFont('helvetica', 'bold');
    doc.text('SAC', margin + 2, leftY);
    doc.text('Taxable Val', margin + 26, leftY, { align: 'right' });
    if (invoice.supplyType === 'intra-state') {
      doc.text('CGST', margin + 48, leftY, { align: 'right' });
      doc.text('SGST', margin + 70, leftY, { align: 'right' });
    } else {
      doc.text('IGST', margin + 66, leftY, { align: 'right' });
    }
    doc.text('Total Tax', margin + 98, leftY, { align: 'right' });

    leftY += 3;
    doc.setFont('helvetica', 'normal');
    hsnRows.forEach((hr) => {
      doc.text(hr.hsnSac, margin + 2, leftY);
      doc.text(`₹${hr.taxableValue.toLocaleString('en-IN')}`, margin + 26, leftY, { align: 'right' });
      if (invoice.supplyType === 'intra-state') {
        doc.text(`₹${hr.cgstAmount.toLocaleString('en-IN')}`, margin + 48, leftY, { align: 'right' });
        doc.text(`₹${hr.sgstAmount.toLocaleString('en-IN')}`, margin + 70, leftY, { align: 'right' });
      } else {
        doc.text(`₹${hr.igstAmount.toLocaleString('en-IN')}`, margin + 66, leftY, { align: 'right' });
      }
      doc.text(`₹${hr.totalTax.toLocaleString('en-IN')}`, margin + 98, leftY, { align: 'right' });
      leftY += 3;
    });
  }

  // Right Column: Totals Calculation Summary
  let rightY = midStartY;

  const addSummaryRow = (label: string, value: string, isBold = false) => {
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(isBold ? 15 : 71, isBold ? 23 : 85, isBold ? 42 : 105);
    doc.text(label, rightColX + 2, rightY);
    doc.text(value, pageWidth - margin - 2, rightY, { align: 'right' });
    rightY += 4.2;
  };

  addSummaryRow('Subtotal:', `₹${invoice.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  if (invoice.totalDiscount > 0) {
    addSummaryRow('Discount:', `-₹${invoice.totalDiscount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
  }
  addSummaryRow('Taxable Amount:', `₹${invoice.taxableAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);

  if (invoice.isGstInvoice) {
    if (invoice.cgstTotal > 0) {
      addSummaryRow('CGST (Central Tax):', `₹${invoice.cgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    }
    if (invoice.sgstTotal > 0) {
      addSummaryRow('SGST (State Tax):', `₹${invoice.sgstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    }
    if (invoice.igstTotal > 0) {
      addSummaryRow('IGST (Integrated Tax):', `₹${invoice.igstTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
    }
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(rightColX, rightY, pageWidth - margin, rightY);
  rightY += 2.5;

  // Highlighted Grand Total Box
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(rightColX, rightY - 1, rightColWidth, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL:', rightColX + 3, rightY + 4.2);
  doc.text(
    `₹${invoice.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
    pageWidth - margin - 3,
    rightY + 4.2,
    { align: 'right' }
  );
  rightY += 9;

  // Amount in words
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  const wordsLines = doc.splitTextToSize(`In Words: ${invoice.amountInWords || 'Indian Rupees Only'}`, rightColWidth - 2);
  doc.text(wordsLines, rightColX + 2, rightY);
  rightY += wordsLines.length * 3.5 + 2;

  // Align vertical cursor
  y = Math.max(leftY, rightY) + 3;

  // 6. Authority Signatures Section for Xyperis Tech
  // Vertical order: Client Signature -> Company Seal -> Dynamic Authorities (2 columns)
  y = drawAuthoritySignaturesBox(doc, {
    y,
    margin,
    pageWidth,
    pageHeight,
    contentWidth,
    clientTitle: 'CLIENT SIGNATURE & ACKNOWLEDGEMENT',
    sealSubtitle: 'Official Corporate Seal',
    company,
  });

  // 7. Terms & Conditions
  if (invoice.termsAndConditions) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text('TERMS & CONDITIONS:', margin, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(100, 116, 139);
    const termsLines = doc.splitTextToSize(invoice.termsAndConditions, contentWidth);
    doc.text(termsLines.slice(0, 3), margin, y + 3);
  }

  // 8. Official Bottom Legal Banner
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `This is a digitally validated tax invoice officially issued by ${company.name || 'Xyperis Pvt. Ltd.'}. Valid under Section 65B of Indian Evidence Act and GST Law.`,
    pageWidth / 2,
    pageHeight - 4.5,
    { align: 'center' }
  );

  doc.save(`${invoice.invoiceNumber}.pdf`);
}

/**
 * Generates and downloads a professional, pixel-perfect Quotation PDF for Xyperis Tech
 */
export async function downloadQuotationPdf(
  quotation: Quotation,
  company: CompanyProfile
): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  // 1. Header band (Slate-900 / Deep Navy)
  doc.setFillColor(15, 23, 42);
  doc.rect(margin, y, contentWidth, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text((company.name || 'Xyperis Pvt. Ltd.').toUpperCase(), margin + 5, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Official Commercial Proposal & Services Scope', margin + 5, y + 13);
  doc.text(
    `${company.email || 'xyperistech@gmail.com'}  |  ${company.phone || '+91 80 4920 8800'}  |  ${company.website || 'https://xyperis.com'}`,
    margin + 5,
    y + 17.5
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('OFFICIAL ESTIMATE', pageWidth - margin - 5, y + 8, { align: 'right' });

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(226, 232, 240);
  doc.text(`Quote Ref: ${quotation.quotationNumber}`, pageWidth - margin - 5, y + 13, { align: 'right' });
  doc.text(`Valid Until: ${quotation.validUntil}`, pageWidth - margin - 5, y + 17.5, { align: 'right' });

  y += 25;

  // 2. Client & Quote Details Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.rect(margin, y, contentWidth, 20, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`PREPARED FOR: ${quotation.clientName}`, margin + 4, y + 5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Client Contact / Email: ${quotation.clientEmail || 'N/A'}   |   State: ${quotation.clientState}`, margin + 4, y + 10);
  doc.text(
    `Quote Date: ${quotation.date}   |   Valid Till: ${quotation.validUntil}   |   Tax Mode: ${
      quotation.isGstQuote ? 'GST Included (18%)' : 'Non-GST Estimate'
    }`,
    margin + 4,
    y + 15
  );

  y += 23.5;

  // 3. Items table
  const colWidths = [10, 84, 16, 24, 22, 30]; // 186mm
  const headers = ['#', 'Service Deliverable & Scope', 'Qty', 'Unit Price', 'GST Rate', 'Amount (INR)'];

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(51, 65, 85);

  let curX = margin;
  headers.forEach((h, idx) => {
    const isRight = idx >= 2;
    if (isRight) {
      doc.text(h, curX + colWidths[idx] - 2, y + 4.5, { align: 'right' });
    } else {
      doc.text(h, curX + 2, y + 4.5);
    }
    curX += colWidths[idx];
  });

  y += 7;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(30, 41, 59);

  quotation.items.forEach((item, index) => {
    const rawTotal = item.quantity * item.unitPrice;
    const descLines = doc.splitTextToSize(item.description, colWidths[1] - 4);
    const rowHeight = Math.max(5.5, descLines.length * 3.5 + 1);

    if (y + rowHeight > pageHeight - 65) {
      doc.addPage();
      y = margin;
    }

    let cellX = margin;
    doc.text(String(index + 1), cellX + 2, y + 3.8);
    cellX += colWidths[0];

    doc.text(descLines, cellX + 2, y + 3.8);
    cellX += colWidths[1];

    doc.text(`${item.quantity} ${item.unit || ''}`, cellX + colWidths[2] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[2];

    doc.text(`₹${Number(item.unitPrice).toLocaleString('en-IN')}`, cellX + colWidths[3] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[3];

    doc.text(quotation.isGstQuote ? `${item.taxRate}%` : '0%', cellX + colWidths[4] - 2, y + 3.8, {
      align: 'right',
    });
    cellX += colWidths[4];

    doc.text(`₹${rawTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, cellX + colWidths[5] - 2, y + 3.8, {
      align: 'right',
    });

    y += rowHeight;
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y, pageWidth - margin, y);
    y += 1;
  });

  y += 3;

  // 4. Totals Summary Box
  const sumBoxX = pageWidth - margin - 75;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Subtotal:', sumBoxX, y);
  doc.text(`₹${quotation.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, pageWidth - margin - 2, y, {
    align: 'right',
  });
  y += 4.5;

  if (quotation.isGstQuote && quotation.totalTax > 0) {
    doc.text('Estimated GST (18%):', sumBoxX, y);
    doc.text(`₹${quotation.totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, pageWidth - margin - 2, y, {
      align: 'right',
    });
    y += 4.5;
  }

  doc.setFillColor(15, 23, 42);
  doc.rect(sumBoxX - 2, y - 1, 77, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('ESTIMATED TOTAL:', sumBoxX + 2, y + 4.2);
  doc.text(`₹${quotation.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, pageWidth - margin - 3, y + 4.2, {
    align: 'right',
  });

  y += 12;

  // 5. Authority Signatures Section for Xyperis Tech
  // Vertical order: Client Signature -> Company Seal -> Dynamic Authorities (2 columns)
  y = drawAuthoritySignaturesBox(doc, {
    y,
    margin,
    pageWidth,
    pageHeight,
    contentWidth,
    clientTitle: 'CLIENT SIGN-OFF & ACCEPTANCE',
    clientSubtitle: 'To approve this estimate, please sign below and return or confirm via email to xyperistech@gmail.com',
    sealSubtitle: 'Official Proposal Seal',
    company,
  });

  // 7. Footer Notice
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.2);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Official Quotation issued by ${company.name || 'Xyperis Pvt. Ltd.'}. Valid for 30 calendar days from issue date.`,
    pageWidth / 2,
    pageHeight - 4.5,
    { align: 'center' }
  );

  doc.save(`${quotation.quotationNumber}.pdf`);
}
