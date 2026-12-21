import type { jsPDF as JsPDFInstance } from 'jspdf';
import { Invoice, Quotation, CompanyProfile, CompanyAuthority, PaymentRecord } from '../types';
import {
  calculateLineItem,
  generateHsnSummary,
  formatINRForPdf,
  getInvoicePaidAmount,
  getInvoiceBalanceDue,
  convertNumberToIndianWords,
  resolveSupplyType,
} from './gstCalculator';

const NAVY: [number, number, number] = [11, 31, 58]; // #0B1F3A
const NAVY_SOFT: [number, number, number] = [243, 246, 250];
const GOLD: [number, number, number] = [201, 162, 75]; // #C9A24B
const SLATE_TEXT: [number, number, number] = [51, 65, 85];
const MUTED_TEXT: [number, number, number] = [100, 116, 139];
const BORDER_COLOR: [number, number, number] = [220, 226, 235];

function sanitizeFilename(name: string): string {
  return (name || 'Document').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/-+/g, '-');
}

function detectImageFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (/^data:image\/jpe?g/i.test(dataUrl)) return 'JPEG';
  if (/^data:image\/webp/i.test(dataUrl)) return 'WEBP';
  return 'PNG';
}

/**
 * Returns configured authorized signatories strictly from the user's company profile.
 * Never injects hardcoded stranger names.
 */
export function getCompanyAuthorities(company: CompanyProfile): CompanyAuthority[] {
  if (Array.isArray(company.authorities) && company.authorities.length > 0) {
    const cleaned = company.authorities
      .filter((a) => (a.name || '').trim() || (a.position || '').trim())
      .map((auth, idx) => ({
        id: auth.id || `auth_${idx + 1}`,
        name: auth.name?.trim() || 'Authorised Signatory',
        position: auth.position?.trim() || '',
        din: auth.din?.trim() || '',
      }));
    if (cleaned.length > 0) return cleaned;
  }
  return [
    {
      id: 'auth_default',
      name: 'Authorised Signatory',
      position: company.name?.trim() || '',
      din: '',
    },
  ];
}

/**
 * Adds company logo safely onto the header if uploaded as a data URL.
 */
function tryAddLogo(doc: JsPDFInstance, logoUrl: string | undefined, x: number, y: number, size: number): boolean {
  if (!logoUrl || !logoUrl.startsWith('data:image/')) return false;
  if (/^data:image\/svg/i.test(logoUrl)) return false; // jsPDF raster addImage does not render raw SVG safely
  try {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, size, size, 1.5, 1.5, 'F');
    doc.addImage(logoUrl, detectImageFormat(logoUrl), x + 1, y + 1, size - 2, size - 2);
    return true;
  } catch (err) {
    console.warn('Could not embed logo into PDF:', err);
    return false;
  }
}

/**
 * Draws Page X of Y footer across every page in the PDF.
 */
function applyPageFooters(doc: JsPDFInstance, footerText: string, margin: number): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...GOLD);
    doc.setLineWidth(0.3);
    doc.line(margin, pageHeight - 10, pageWidth - margin, pageHeight - 10);

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.2);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(footerText, margin, pageHeight - 5.8);

    doc.setFont('helvetica', 'normal');
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 5.8, { align: 'right' });
  }
}

/**
 * Draws vertical Authority Signatures block:
 * Client Signature -> Company Seal -> Dynamic Authorities (2-column grid per row).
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

  const companyDisplay = company.name?.trim() || 'Company';
  const authorities = getCompanyAuthorities(company);
  const clientHeaderHeight = clientSubtitle ? 18 : 15;
  const sealSectionHeight = 19;

  const rows: CompanyAuthority[][] = [];
  for (let i = 0; i < authorities.length; i += 2) {
    rows.push(authorities.slice(i, i + 2));
  }

  const rowHeights = rows.map((row) => (row.some((a) => Boolean(a.din)) ? 25 : 22));
  const totalAuthHeight = rowHeights.reduce((sum, h) => sum + h, 0);
  const sigBoxHeight = clientHeaderHeight + sealSectionHeight + totalAuthHeight;

  if (y + sigBoxHeight > pageHeight - 16) {
    doc.addPage();
    y = margin;
  }

  doc.setDrawColor(...BORDER_COLOR);
  doc.setFillColor(255, 255, 255);
  doc.rect(margin, y, contentWidth, sigBoxHeight, 'FD');

  // Row 1: Client Signature
  doc.setFillColor(...NAVY_SOFT);
  doc.rect(margin, y, contentWidth, clientHeaderHeight, 'F');
  doc.setDrawColor(...BORDER_COLOR);
  doc.line(margin, y + clientHeaderHeight, pageWidth - margin, y + clientHeaderHeight);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...NAVY);
  doc.text(clientTitle, margin + 4, y + 4.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.3);
  doc.setTextColor(...SLATE_TEXT);
  if (clientSubtitle) {
    doc.text(clientSubtitle, margin + 4, y + 8.8);
    doc.text('Client Signature: _______________________________', margin + 4, y + 14.2);
    doc.text('Date: _____________________', pageWidth - margin - 4, y + 14.2, { align: 'right' });
  } else {
    doc.text('Client Signature: _______________________________', margin + 4, y + 11.5);
    doc.text('Date: _____________________', pageWidth - margin - 4, y + 11.5, { align: 'right' });
  }

  // Row 2: Company Seal
  const sealRowY = y + clientHeaderHeight;
  const sealBoxWidth = 60;
  const sealBoxHeight = 14.5;
  const sealBoxX = margin + (contentWidth - sealBoxWidth) / 2;

  doc.setDrawColor(...GOLD);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.rect(sealBoxX, sealRowY + 2.2, sealBoxWidth, sealBoxHeight, 'D');
  doc.setLineDashPattern([], 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('[ Company Seal / Stamp ]', sealBoxX + sealBoxWidth / 2, sealRowY + 6.6, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...NAVY);
  doc.text(companyDisplay.toUpperCase(), sealBoxX + sealBoxWidth / 2, sealRowY + 10.9, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.6);
  doc.setTextColor(...MUTED_TEXT);
  doc.text(sealSubtitle, sealBoxX + sealBoxWidth / 2, sealRowY + 14.4, { align: 'center' });

  // Row 3+: Dynamic Authorised Signatories (2 columns)
  let rowY = sealRowY + sealSectionHeight;
  doc.setDrawColor(...BORDER_COLOR);
  doc.line(margin, rowY, pageWidth - margin, rowY);

  const twoColWidth = contentWidth / 2;
  const leftX = margin + 4;
  const rightX = pageWidth - margin - 4;

  rows.forEach((row, rowIdx) => {
    const rHeight = rowHeights[rowIdx];

    if (rowIdx > 0) {
      doc.setDrawColor(...BORDER_COLOR);
      doc.line(margin, rowY, pageWidth - margin, rowY);
    }

    if (row.length === 2) {
      doc.setDrawColor(...BORDER_COLOR);
      doc.line(margin + twoColWidth, rowY + 2, margin + twoColWidth, rowY + rHeight - 2);
    }

    row.forEach((auth, colIdx) => {
      const isRight = colIdx === 1;
      const x = isRight ? rightX : leftX;
      const alignOpt = isRight ? ({ align: 'right' } as const) : undefined;
      const label = auth.position ? `${auth.name} (${auth.position})` : auth.name;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...NAVY);
      doc.text(`For ${companyDisplay}`, x, rowY + 4.8, alignOpt);

      doc.setDrawColor(148, 163, 184);
      if (isRight) {
        doc.line(rightX - 54, rowY + 12.6, rightX, rowY + 12.6);
      } else {
        doc.line(leftX, rowY + 12.6, leftX + 54, rowY + 12.6);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...NAVY);
      doc.text(label, x, rowY + 16.4, alignOpt);

      if (auth.din) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(...SLATE_TEXT);
        doc.text(`DIN: ${auth.din}`, x, rowY + 19.6, alignOpt);

        doc.setFontSize(5.9);
        doc.setTextColor(...MUTED_TEXT);
        doc.text('Authorised Signatory', x, rowY + 22.6, alignOpt);
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.1);
        doc.setTextColor(...MUTED_TEXT);
        doc.text('Authorised Signatory', x, rowY + 19.6, alignOpt);
      }
    });

    rowY += rHeight;
  });

  return y + sigBoxHeight + 4;
}

/**
 * Generates UPI payment payload string
 */
export function generateUpiString(
  upiId: string,
  companyName: string,
  amount: number,
  invoiceNo: string
): string {
  const cleanUpi = encodeURIComponent(upiId.trim());
  const cleanPn = encodeURIComponent((companyName || 'Payment').trim());
  const cleanTn = encodeURIComponent(`Payment for ${invoiceNo}`);
  return `upi://pay?pa=${cleanUpi}&pn=${cleanPn}&am=${Math.max(0, amount).toFixed(2)}&cu=INR&tn=${cleanTn}`;
}

/**
 * Generates and downloads an A4 corporate Tax Invoice PDF matching the live preview.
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

  const companyDisplay = company.name?.trim() || 'Company Profile';
  const supplyType = resolveSupplyType(
    invoice.taxMode,
    invoice.isGstInvoice,
    company.stateCode,
    invoice.clientStateCode
  );
  const effectiveGst = supplyType !== 'non-gst';
  const amountPaid = getInvoicePaidAmount(invoice);
  const balanceDue = getInvoiceBalanceDue(invoice);

  // 1. Corporate Navy & Gold Header Band
  const headerH = 26;
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentWidth, headerH, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(margin, y + headerH, contentWidth, 1.4, 'F');

  const hasLogo = tryAddLogo(doc, company.logoUrl, margin + 4, y + 4, 18);
  const textX = hasLogo ? margin + 25.5 : margin + 5;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(companyDisplay.toUpperCase(), textX, y + 9.2);

  if (company.tagline?.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...GOLD);
    doc.text(company.tagline.trim(), textX, y + 14);
  }

  const contactParts = [company.email, company.phone, company.website].filter(Boolean);
  if (contactParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(220, 228, 240);
    doc.text(contactParts.join('  |  '), textX, y + (company.tagline?.trim() ? 19.2 : 15.5));
  }

  // Right title block
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(effectiveGst ? 'TAX INVOICE' : 'INVOICE', pageWidth - margin - 5, y + 9.2, { align: 'right' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...GOLD);
  doc.text(invoice.invoiceNumber, pageWidth - margin - 5, y + 14.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(220, 228, 240);
  doc.text('Original for Recipient', pageWidth - margin - 5, y + 19.2, { align: 'right' });

  y += headerH + 4.5;

  // 2. Meta Strip (Invoice Date, Due Date, Project, Reference)
  const metaH = 12;
  doc.setFillColor(...NAVY_SOFT);
  doc.setDrawColor(...BORDER_COLOR);
  doc.rect(margin, y, contentWidth, metaH, 'FD');

  const metaCols = [
    { label: 'INVOICE DATE', value: invoice.date || '-' },
    { label: 'DUE DATE', value: invoice.dueDate || '-' },
    { label: 'PROJECT', value: invoice.projectName?.trim() || '-' },
    { label: 'REFERENCE NO.', value: invoice.referenceNumber?.trim() || '-' },
  ];
  const metaW = contentWidth / metaCols.length;
  metaCols.forEach((m, idx) => {
    const mx = margin + idx * metaW + 3;
    if (idx > 0) {
      doc.setDrawColor(...BORDER_COLOR);
      doc.line(margin + idx * metaW, y + 2, margin + idx * metaW, y + metaH - 2);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(m.label, mx, y + 4.4);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(...NAVY);
    doc.text(doc.splitTextToSize(m.value, metaW - 6)[0] || '-', mx, y + 9);
  });

  y += metaH + 3.5;

  // 3. Two-Column Supplier & Bill-To Cards
  const cardWidth = (contentWidth - 4) / 2;
  const supplierLines: string[] = [companyDisplay];
  const addr1 = [company.addressLine1, company.addressLine2].filter(Boolean).join(', ');
  if (addr1) supplierLines.push(addr1);
  const loc = [company.city, company.state].filter(Boolean).join(', ');
  const locPin = [loc, company.pincode ? `- ${company.pincode}` : '', company.country && company.country !== 'India' ? company.country : '']
    .filter(Boolean)
    .join(' ');
  if (locPin) supplierLines.push(locPin);
  if (company.gstin) supplierLines.push(`GSTIN: ${company.gstin}`);
  if (company.pan) supplierLines.push(`PAN: ${company.pan}`);
  if (company.stateCode) supplierLines.push(`State: ${company.state || ''} (Code: ${company.stateCode})`);

  const billLines: string[] = [invoice.clientName || 'Client'];
  if (invoice.clientContactPerson) billLines.push(`Attn: ${invoice.clientContactPerson}`);
  if (invoice.clientAddress) billLines.push(invoice.clientAddress);
  const cLoc = [invoice.clientCity, invoice.clientState].filter(Boolean).join(', ');
  const cLocPin = [cLoc, invoice.clientPincode ? `- ${invoice.clientPincode}` : '', invoice.clientCountry ? `(${invoice.clientCountry})` : '']
    .filter(Boolean)
    .join(' ');
  if (cLocPin) billLines.push(cLocPin);
  const cContact = [invoice.clientEmail, invoice.clientPhone].filter(Boolean).join(' | ');
  if (cContact) billLines.push(cContact);
  if (invoice.clientGstin) billLines.push(`GSTIN: ${invoice.clientGstin}`);
  if (invoice.placeOfSupply) billLines.push(`Place of Supply: ${invoice.placeOfSupply}`);

  const wrappedSupplier = supplierLines.flatMap((line) => doc.splitTextToSize(line, cardWidth - 7));
  const wrappedBill = billLines.flatMap((line) => doc.splitTextToSize(line, cardWidth - 7));
  const cardHeight = Math.max(25, Math.max(wrappedSupplier.length, wrappedBill.length) * 3.6 + 9.5);

  // Left: From
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_COLOR);
  doc.rect(margin, y, cardWidth, cardHeight, 'FD');
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, cardWidth, 5.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(255, 255, 255);
  doc.text('FROM (SUPPLIER)', margin + 3.5, y + 3.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(...SLATE_TEXT);
  wrappedSupplier.forEach((ln, i) => {
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
    doc.setTextColor(...(i === 0 ? NAVY : SLATE_TEXT));
    doc.text(ln, margin + 3.5, y + 9 + i * 3.5);
  });

  // Right: Bill To
  const rightCardX = margin + cardWidth + 4;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_COLOR);
  doc.rect(rightCardX, y, cardWidth, cardHeight, 'FD');
  doc.setFillColor(...NAVY);
  doc.rect(rightCardX, y, cardWidth, 5.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(255, 255, 255);
  doc.text('BILL TO (CLIENT)', rightCardX + 3.5, y + 3.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  wrappedBill.forEach((ln, i) => {
    doc.setFont('helvetica', i === 0 ? 'bold' : 'normal');
    doc.setTextColor(...(i === 0 ? NAVY : SLATE_TEXT));
    doc.text(ln, rightCardX + 3.5, y + 9 + i * 3.5);
  });

  y += cardHeight + 4;

  // 4. Items Table (with automatic header repeat across pages)
  const colWidths = [8, 72, 16, 22, 14, 14, 14, 26]; // = 186mm
  const headers = ['#', 'Service / Product & Description', 'Qty', 'Unit Price', 'Disc%', 'Tax%', 'SAC', 'Amount'];

  const drawItemsHeader = () => {
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, contentWidth, 6.8, 'F');
    doc.setFontSize(6.7);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    let cx = margin;
    headers.forEach((h, idx) => {
      const isRight = idx >= 2 && idx !== 6;
      if (isRight) {
        doc.text(h, cx + colWidths[idx] - 2, y + 4.6, { align: 'right' });
      } else {
        doc.text(h, cx + 2, y + 4.6);
      }
      cx += colWidths[idx];
    });
    y += 7;
  };

  drawItemsHeader();

  invoice.items.forEach((item, index) => {
    const calc = calculateLineItem(
      item,
      effectiveGst,
      company.stateCode,
      invoice.clientStateCode,
      invoice.taxMode
    );

    const titleText = item.name?.trim() || item.description?.trim() || 'Service Item';
    const subText = item.name?.trim() && item.description?.trim() ? item.description.trim() : '';
    const titleLines = doc.splitTextToSize(titleText, colWidths[1] - 4);
    const subLines = subText ? doc.splitTextToSize(subText, colWidths[1] - 4) : [];
    const totalLines = titleLines.length + subLines.length;
    const rowHeight = Math.max(7.2, totalLines * 3.4 + 2.6);

    if (y + rowHeight > pageHeight - 28) {
      doc.addPage();
      y = margin;
      drawItemsHeader();
    }

    if (index % 2 === 1) {
      doc.setFillColor(250, 251, 253);
      doc.rect(margin, y, contentWidth, rowHeight, 'F');
    }

    let cellX = margin;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(String(index + 1), cellX + 2, y + 4.2);
    cellX += colWidths[0];

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(titleLines, cellX + 2, y + 4.2);
    if (subLines.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(...MUTED_TEXT);
      doc.text(subLines, cellX + 2, y + 4.2 + titleLines.length * 3.4);
    }
    cellX += colWidths[1];

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.7);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(`${item.quantity} ${item.unit || ''}`.trim(), cellX + colWidths[2] - 2, y + 4.2, { align: 'right' });
    cellX += colWidths[2];

    doc.text(formatINRForPdf(Number(item.unitPrice) || 0), cellX + colWidths[3] - 2, y + 4.2, { align: 'right' });
    cellX += colWidths[3];

    doc.text(`${Number(item.discountPercent) || 0}%`, cellX + colWidths[4] - 2, y + 4.2, { align: 'right' });
    cellX += colWidths[4];

    doc.text(effectiveGst ? `${Number(item.taxRate) || 0}%` : '0%', cellX + colWidths[5] - 2, y + 4.2, { align: 'right' });
    cellX += colWidths[5];

    doc.text(item.hsnSac || '-', cellX + 2, y + 4.2);
    cellX += colWidths[6];

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(formatINRForPdf(calc.totalAmount), cellX + colWidths[7] - 2, y + 4.2, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(...BORDER_COLOR);
    doc.line(margin, y, pageWidth - margin, y);
  });

  y += 4;

  // 5. Two-Column Summary Section: Payment/Bank/QR (Left) | Totals (Right)
  const leftColWidth = 96;
  const rightColWidth = contentWidth - leftColWidth - 4;
  const rightColX = margin + leftColWidth + 4;

  if (y + 56 > pageHeight - 18) {
    doc.addPage();
    y = margin;
  }
  const midStartY = y;
  let leftY = y;

  const hasBank = Boolean(company.bankName || company.bankAccountNo || company.bankIfsc || company.upiId);
  if (hasBank || invoice.paymentMethod) {
    const qrSize = 20;
    const bankBoxH = company.upiId ? 27 : 22;
    doc.setDrawColor(...BORDER_COLOR);
    doc.setFillColor(...NAVY_SOFT);
    doc.rect(margin, leftY, leftColWidth, bankBoxH, 'FD');

    let bankTextX = margin + 3.5;
    if (company.upiId) {
      try {
        const upiUri = generateUpiString(
          company.upiId,
          companyDisplay,
          balanceDue > 0 ? balanceDue : invoice.grandTotal,
          invoice.invoiceNumber
        );
        const QRCode = (await import('qrcode')).default;
        const qrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 110 });
        doc.addImage(qrDataUrl, 'PNG', margin + 2.5, leftY + 3.2, qrSize, qrSize);
        bankTextX = margin + qrSize + 5.5;
      } catch (err) {
        console.warn('QR generation error:', err);
      }
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    doc.setTextColor(...NAVY);
    doc.text('PAYMENT & BANK DETAILS', bankTextX, leftY + 5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(...SLATE_TEXT);
    let lineY = leftY + 9;
    if (company.bankName) {
      doc.text(`Bank: ${company.bankName}`, bankTextX, lineY);
      lineY += 3.6;
    }
    if (company.bankAccountNo) {
      doc.text(`A/C: ${company.bankAccountNo}`, bankTextX, lineY);
      lineY += 3.6;
    }
    if (company.bankIfsc) {
      doc.text(`IFSC: ${company.bankIfsc}`, bankTextX, lineY);
      lineY += 3.6;
    }
    if (company.upiId) {
      doc.text(`UPI: ${company.upiId}`, bankTextX, lineY);
      lineY += 3.6;
    }
    if (invoice.paymentMethod && lineY < leftY + bankBoxH - 1) {
      doc.text(`Method: ${invoice.paymentMethod}`, bankTextX, lineY);
    }

    leftY += bankBoxH + 3;
  }

  // HSN/SAC Breakdown if GST invoice
  if (effectiveGst) {
    const hsnRows = generateHsnSummary(
      invoice.items,
      true,
      company.stateCode,
      invoice.clientStateCode,
      invoice.taxMode
    );
    if (hsnRows.length > 0) {
      doc.setFillColor(...NAVY_SOFT);
      doc.rect(margin, leftY, leftColWidth, 4.8, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...NAVY);
      doc.text('HSN / SAC TAX SUMMARY', margin + 2, leftY + 3.4);
      leftY += 6.2;

      doc.setFontSize(5.9);
      doc.text('SAC', margin + 2, leftY);
      doc.text('Taxable', margin + 32, leftY, { align: 'right' });
      if (supplyType === 'intra-state') {
        doc.text('CGST', margin + 54, leftY, { align: 'right' });
        doc.text('SGST', margin + 74, leftY, { align: 'right' });
      } else {
        doc.text('IGST', margin + 72, leftY, { align: 'right' });
      }
      doc.text('Total Tax', margin + leftColWidth - 2, leftY, { align: 'right' });
      leftY += 3.2;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_TEXT);
      hsnRows.forEach((hr) => {
        doc.text(hr.hsnSac, margin + 2, leftY);
        doc.text(hr.taxableValue.toLocaleString('en-IN'), margin + 32, leftY, { align: 'right' });
        if (supplyType === 'intra-state') {
          doc.text(hr.cgstAmount.toLocaleString('en-IN'), margin + 54, leftY, { align: 'right' });
          doc.text(hr.sgstAmount.toLocaleString('en-IN'), margin + 74, leftY, { align: 'right' });
        } else {
          doc.text(hr.igstAmount.toLocaleString('en-IN'), margin + 72, leftY, { align: 'right' });
        }
        doc.text(hr.totalTax.toLocaleString('en-IN'), margin + leftColWidth - 2, leftY, { align: 'right' });
        leftY += 3.2;
      });
    }
  }

  // Right: Totals Breakdown
  let rightY = midStartY;
  const addSummaryRow = (label: string, value: string, bold = false, accent?: [number, number, number]) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(...(accent || (bold ? NAVY : SLATE_TEXT)));
    doc.text(label, rightColX + 2, rightY);
    doc.text(value, pageWidth - margin - 2, rightY, { align: 'right' });
    rightY += 4.3;
  };

  addSummaryRow('Subtotal:', formatINRForPdf(invoice.subtotal));
  if (invoice.totalDiscount > 0) {
    addSummaryRow('Discount:', `- ${formatINRForPdf(invoice.totalDiscount)}`);
  }
  addSummaryRow('Taxable Amount:', formatINRForPdf(invoice.taxableAmount));

  if (effectiveGst) {
    if (invoice.cgstTotal > 0) addSummaryRow('CGST:', formatINRForPdf(invoice.cgstTotal));
    if (invoice.sgstTotal > 0) addSummaryRow('SGST:', formatINRForPdf(invoice.sgstTotal));
    if (invoice.igstTotal > 0) addSummaryRow('IGST:', formatINRForPdf(invoice.igstTotal));
  }
  if (invoice.additionalCharges && invoice.additionalCharges > 0) {
    addSummaryRow(
      invoice.additionalChargesLabel?.trim() || 'Additional Charges:',
      formatINRForPdf(invoice.additionalCharges)
    );
  }

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.4);
  doc.line(rightColX, rightY - 0.8, pageWidth - margin, rightY - 0.8);
  rightY += 1.6;

  // Grand Total Highlight Band
  doc.setFillColor(...NAVY);
  doc.rect(rightColX, rightY - 1, rightColWidth, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(255, 255, 255);
  doc.text('GRAND TOTAL:', rightColX + 3, rightY + 4.3);
  doc.setTextColor(...GOLD);
  doc.text(formatINRForPdf(invoice.grandTotal), pageWidth - margin - 3, rightY + 4.3, { align: 'right' });
  rightY += 10;

  if (amountPaid > 0 || balanceDue !== invoice.grandTotal) {
    addSummaryRow('Amount Received:', formatINRForPdf(amountPaid), true, [16, 125, 85]);
    addSummaryRow('Balance Due:', formatINRForPdf(balanceDue), true, balanceDue > 0 ? [185, 28, 28] : [16, 125, 85]);
  }

  // Amount in words
  const wordsStr = invoice.amountInWords || convertNumberToIndianWords(invoice.grandTotal);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('AMOUNT IN WORDS', rightColX + 2, rightY + 1);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.6);
  doc.setTextColor(...NAVY);
  const wordsLines = doc.splitTextToSize(wordsStr, rightColWidth - 4);
  doc.text(wordsLines, rightColX + 2, rightY + 4.5);
  rightY += wordsLines.length * 3.4 + 4;

  y = Math.max(leftY, rightY) + 3;

  // 6. Notes & Terms
  if (invoice.notes?.trim() || invoice.termsAndConditions?.trim()) {
    const noteLines = invoice.notes?.trim()
      ? doc.splitTextToSize(invoice.notes.trim(), contentWidth - 4)
      : [];
    const termsLines = invoice.termsAndConditions?.trim()
      ? doc.splitTextToSize(invoice.termsAndConditions.trim(), contentWidth - 4)
      : [];
    const estH =
      (noteLines.length ? noteLines.length * 3.1 + 5 : 0) +
      (termsLines.length ? termsLines.length * 3.1 + 5 : 0);

    if (y + estH > pageHeight - 20) {
      doc.addPage();
      y = margin;
    }

    if (noteLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...NAVY);
      doc.text('NOTES', margin, y);
      y += 3.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...SLATE_TEXT);
      doc.text(noteLines, margin, y);
      y += noteLines.length * 3.1 + 2.5;
    }

    if (termsLines.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...NAVY);
      doc.text('TERMS & CONDITIONS', margin, y);
      y += 3.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.1);
      doc.setTextColor(...MUTED_TEXT);
      doc.text(termsLines, margin, y);
      y += termsLines.length * 3.1 + 3;
    }
  }

  // 7. Authority Signatures (Client -> Seal -> Dynamic Authorities)
  drawAuthoritySignaturesBox(doc, {
    y,
    margin,
    pageWidth,
    pageHeight,
    contentWidth,
    clientTitle: 'CLIENT SIGNATURE & ACKNOWLEDGEMENT',
    sealSubtitle: 'Official Corporate Seal',
    company,
  });

  // 8. Footer on every page
  applyPageFooters(
    doc,
    `Computer-generated invoice issued by ${companyDisplay}${company.tagline ? ` · ${company.tagline}` : ''}`,
    margin
  );

  doc.save(`${sanitizeFilename(invoice.invoiceNumber)}.pdf`);
}

/**
 * Generates and downloads a corporate A4 Payment Receipt PDF.
 */
export async function downloadPaymentReceiptPdf(
  invoice: Invoice,
  payment: PaymentRecord,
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
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = margin;

  const companyDisplay = company.name?.trim() || 'Company Profile';
  const receiptNo = payment.receiptNumber || `RCP-${payment.id.slice(-6).toUpperCase()}`;

  // Calculate cumulative paid up to and including this payment
  const idx = invoice.payments.findIndex((p) => p.id === payment.id);
  const cumulativePaid =
    idx >= 0
      ? invoice.payments.slice(0, idx + 1).reduce((s, p) => s + (Number(p.amount) || 0), 0)
      : getInvoicePaidAmount(invoice);
  const remainingBalance = Math.max(0, Math.round((invoice.grandTotal - cumulativePaid) * 100) / 100);

  // Header
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentWidth, 26, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(margin, y + 26, contentWidth, 1.4, 'F');

  const hasLogo = tryAddLogo(doc, company.logoUrl, margin + 4, y + 4, 18);
  const textX = hasLogo ? margin + 25.5 : margin + 5;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(companyDisplay.toUpperCase(), textX, y + 10);
  if (company.tagline?.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(...GOLD);
    doc.text(company.tagline.trim(), textX, y + 14.8);
  }
  const contactParts = [company.email, company.phone].filter(Boolean);
  if (contactParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(220, 228, 240);
    doc.text(contactParts.join('  |  '), textX, y + 19.6);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('PAYMENT RECEIPT', pageWidth - margin - 5, y + 10, { align: 'right' });
  doc.setFontSize(8.2);
  doc.setTextColor(...GOLD);
  doc.text(receiptNo, pageWidth - margin - 5, y + 15.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(220, 228, 240);
  doc.text(`Date: ${payment.paymentDate}`, pageWidth - margin - 5, y + 20, { align: 'right' });

  y += 35;

  // Amount Received Highlight Banner
  doc.setFillColor(...NAVY_SOFT);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(margin, y, contentWidth, 24, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('AMOUNT RECEIVED WITH THANKS', margin + 6, y + 7.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(...NAVY);
  doc.text(formatINRForPdf(payment.amount), margin + 6, y + 16.5);

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(...SLATE_TEXT);
  const words = doc.splitTextToSize(convertNumberToIndianWords(payment.amount), contentWidth - 12);
  doc.text(words, margin + 6, y + 21.2);

  y += 32;

  // Details Grid
  const rows: Array<[string, string]> = [
    ['Receipt Number', receiptNo],
    ['Invoice Reference', invoice.invoiceNumber],
    ['Received From', invoice.clientName],
    ['Payment Date', payment.paymentDate],
    ['Payment Method', payment.paymentMode],
    ['Transaction / Ref No.', payment.referenceNo || '-'],
    ['Invoice Grand Total', formatINRForPdf(invoice.grandTotal)],
    ['Cumulative Amount Paid', formatINRForPdf(cumulativePaid)],
    ['Remaining Balance Due', formatINRForPdf(remainingBalance)],
  ];

  if (payment.notes?.trim()) {
    rows.push(['Notes', payment.notes.trim()]);
  }

  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.2);
  rows.forEach(([label, val], i) => {
    const rh = 9.5;
    if (i % 2 === 0) {
      doc.setFillColor(250, 251, 253);
      doc.rect(margin, y, contentWidth, rh, 'F');
    }
    doc.rect(margin, y, contentWidth, rh, 'D');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED_TEXT);
    doc.text(label, margin + 5, y + 6.2);

    doc.setFont('helvetica', i === 8 ? 'bold' : 'normal');
    const rowColor: [number, number, number] =
      i === 8 && remainingBalance === 0 ? [16, 125, 85] : NAVY;
    doc.setTextColor(rowColor[0], rowColor[1], rowColor[2]);
    doc.text(val, pageWidth - margin - 5, y + 6.2, { align: 'right' });
    y += rh;
  });

  y += 10;

  // Authorised Signatory Block
  const authorities = getCompanyAuthorities(company);
  const auth = authorities[0];
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...NAVY);
  doc.text(`For ${companyDisplay}`, pageWidth - margin, y, { align: 'right' });
  y += 14;
  doc.setDrawColor(148, 163, 184);
  doc.line(pageWidth - margin - 60, y, pageWidth - margin, y);
  y += 4.5;
  doc.text(auth.position ? `${auth.name} (${auth.position})` : auth.name, pageWidth - margin, y, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.6);
  doc.setTextColor(...MUTED_TEXT);
  doc.text('Authorised Signatory', pageWidth - margin, y + 3.8, { align: 'right' });

  applyPageFooters(
    doc,
    `Official Payment Receipt issued by ${companyDisplay} · Ref: ${invoice.invoiceNumber}`,
    margin
  );

  doc.save(`Receipt-${sanitizeFilename(receiptNo)}.pdf`);
}

/**
 * Generates and downloads a corporate A4 Quotation PDF strictly using user's company profile.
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

  const companyDisplay = company.name?.trim() || 'Company Profile';

  // Header Band
  const headerH = 25;
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentWidth, headerH, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(margin, y + headerH, contentWidth, 1.4, 'F');

  const hasLogo = tryAddLogo(doc, company.logoUrl, margin + 4, y + 3.5, 18);
  const textX = hasLogo ? margin + 25.5 : margin + 5;

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text(companyDisplay.toUpperCase(), textX, y + 9);

  if (company.tagline?.trim()) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.4);
    doc.setTextColor(...GOLD);
    doc.text(company.tagline.trim(), textX, y + 13.8);
  }

  const contactParts = [company.email, company.phone, company.website].filter(Boolean);
  if (contactParts.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(220, 228, 240);
    doc.text(contactParts.join('  |  '), textX, y + (company.tagline?.trim() ? 19 : 15));
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('QUOTATION', pageWidth - margin - 5, y + 9, { align: 'right' });

  doc.setFontSize(8);
  doc.setTextColor(...GOLD);
  doc.text(quotation.quotationNumber, pageWidth - margin - 5, y + 14.2, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(220, 228, 240);
  doc.text(`Valid Until: ${quotation.validUntil}`, pageWidth - margin - 5, y + 19, { align: 'right' });

  y += headerH + 5;

  // Client Box
  doc.setFillColor(...NAVY_SOFT);
  doc.setDrawColor(...BORDER_COLOR);
  doc.rect(margin, y, contentWidth, 20, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...NAVY);
  doc.text(`PREPARED FOR: ${quotation.clientName}`, margin + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(
    `Email: ${quotation.clientEmail || '-'}   |   State: ${quotation.clientState || '-'}`,
    margin + 4,
    y + 10.5
  );
  doc.text(
    `Quote Date: ${quotation.date}   |   Valid Till: ${quotation.validUntil}   |   Tax Mode: ${
      quotation.isGstQuote ? 'GST Applicable' : 'Non-GST Estimate'
    }`,
    margin + 4,
    y + 15.5
  );

  y += 24;

  // Items Table
  const colWidths = [10, 82, 16, 26, 20, 32]; // 186mm
  const headers = ['#', 'Service / Deliverable', 'Qty', 'Unit Price', 'GST Rate', 'Amount'];

  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentWidth, 6.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);

  let curX = margin;
  headers.forEach((h, idx) => {
    const isRight = idx >= 2;
    if (isRight) {
      doc.text(h, curX + colWidths[idx] - 2, y + 4.6, { align: 'right' });
    } else {
      doc.text(h, curX + 2, y + 4.6);
    }
    curX += colWidths[idx];
  });

  y += 7;

  quotation.items.forEach((item, index) => {
    const rawTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    const labelText = item.name?.trim() ? `${item.name.trim()} — ${item.description}` : item.description;
    const descLines = doc.splitTextToSize(labelText || 'Service', colWidths[1] - 4);
    const rowHeight = Math.max(6.2, descLines.length * 3.5 + 1.8);

    if (y + rowHeight > pageHeight - 55) {
      doc.addPage();
      y = margin;
    }

    let cellX = margin;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(String(index + 1), cellX + 2, y + 4);
    cellX += colWidths[0];

    doc.text(descLines, cellX + 2, y + 4);
    cellX += colWidths[1];

    doc.text(`${item.quantity} ${item.unit || ''}`.trim(), cellX + colWidths[2] - 2, y + 4, { align: 'right' });
    cellX += colWidths[2];

    doc.text(formatINRForPdf(Number(item.unitPrice) || 0), cellX + colWidths[3] - 2, y + 4, { align: 'right' });
    cellX += colWidths[3];

    doc.text(quotation.isGstQuote ? `${item.taxRate}%` : '0%', cellX + colWidths[4] - 2, y + 4, { align: 'right' });
    cellX += colWidths[4];

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(formatINRForPdf(rawTotal), cellX + colWidths[5] - 2, y + 4, { align: 'right' });

    y += rowHeight;
    doc.setDrawColor(...BORDER_COLOR);
    doc.line(margin, y, pageWidth - margin, y);
  });

  y += 4;

  // Totals
  const sumBoxX = pageWidth - margin - 78;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE_TEXT);
  doc.text('Subtotal:', sumBoxX, y);
  doc.text(formatINRForPdf(quotation.subtotal), pageWidth - margin - 2, y, { align: 'right' });
  y += 4.5;

  if (quotation.isGstQuote && quotation.totalTax > 0) {
    doc.text('Estimated Tax (GST):', sumBoxX, y);
    doc.text(formatINRForPdf(quotation.totalTax), pageWidth - margin - 2, y, { align: 'right' });
    y += 4.5;
  }

  doc.setFillColor(...NAVY);
  doc.rect(sumBoxX - 2, y - 1, 80, 7.8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(255, 255, 255);
  doc.text('ESTIMATED TOTAL:', sumBoxX + 2, y + 4.3);
  doc.setTextColor(...GOLD);
  doc.text(formatINRForPdf(quotation.grandTotal), pageWidth - margin - 3, y + 4.3, { align: 'right' });
  y += 12;

  // Authority Signatures strictly from company profile
  const acceptEmailNote = company.email
    ? `To approve this quotation, please sign below or confirm via email to ${company.email}`
    : 'To approve this quotation, please sign below and return a signed copy.';
  drawAuthoritySignaturesBox(doc, {
    y,
    margin,
    pageWidth,
    pageHeight,
    contentWidth,
    clientTitle: 'CLIENT SIGN-OFF & ACCEPTANCE',
    clientSubtitle: acceptEmailNote,
    sealSubtitle: 'Official Proposal Seal',
    company,
  });

  applyPageFooters(
    doc,
    `Official Quotation issued by ${companyDisplay}${company.tagline ? ` · ${company.tagline}` : ''}`,
    margin
  );

  doc.save(`${sanitizeFilename(quotation.quotationNumber)}.pdf`);
}
