import React from 'react';
import { CompanyProfile, Invoice } from '../../types';
import {
  calculateLineItem,
  convertNumberToIndianWords,
  formatINR,
  generateHsnSummary,
  getInvoiceBalanceDue,
  getInvoicePaidAmount,
  resolveSupplyType,
} from '../../services/gstCalculator';
import { getCompanyAuthorities } from '../../services/pdfGenerator';

interface InvoicePreviewSheetProps {
  invoice: Partial<Invoice>;
  company: CompanyProfile;
  qrDataUrl?: string;
  compact?: boolean;
}

export const InvoicePreviewSheet: React.FC<InvoicePreviewSheetProps> = ({
  invoice,
  company,
  qrDataUrl,
  compact = false,
}) => {
  const companyDisplay = company.name?.trim() || 'Your Company Name';
  const items = invoice.items || [];
  const supplyType = resolveSupplyType(
    invoice.taxMode,
    Boolean(invoice.isGstInvoice),
    company.stateCode,
    invoice.clientStateCode || company.stateCode
  );
  const effectiveGst = supplyType !== 'non-gst';
  const grandTotal = Number(invoice.grandTotal) || 0;
  const amountPaid = getInvoicePaidAmount({ payments: invoice.payments || [] });
  const balanceDue = getInvoiceBalanceDue({ grandTotal, payments: invoice.payments || [] });
  const words = invoice.amountInWords || convertNumberToIndianWords(grandTotal);
  const hsnRows = effectiveGst
    ? generateHsnSummary(
        items,
        true,
        company.stateCode,
        invoice.clientStateCode || company.stateCode,
        invoice.taxMode
      )
    : [];
  const authorities = getCompanyAuthorities(company);

  const hasBank = Boolean(
    company.bankName || company.bankAccountNo || company.bankIfsc || company.upiId
  );

  return (
    <div
      className={`bg-white text-slate-900 w-full rounded-lg shadow-sm border border-slate-200 overflow-hidden select-text ${
        compact ? 'text-[10px]' : 'text-xs'
      }`}
    >
      {/* Navy & Gold Header Band */}
      <div className={`bg-navy-900 text-white ${compact ? 'p-3.5' : 'p-5 sm:p-6'} border-b-[3px] border-gold-500`}>
        <div className="flex flex-col sm:flex-row justify-between items-start gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {company.logoUrl ? (
              <img
                src={company.logoUrl}
                alt={companyDisplay}
                className={`${
                  compact ? 'w-11 h-11' : 'w-14 h-14'
                } rounded-lg object-contain bg-white p-1 border border-gold-500/40 shrink-0`}
              />
            ) : (
              <div
                className={`${
                  compact ? 'w-10 h-10 text-base' : 'w-12 h-12 text-lg'
                } rounded-lg bg-navy-800 border border-gold-500/50 text-gold-400 flex items-center justify-center font-bold shrink-0`}
              >
                {companyDisplay.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h2
                className={`${
                  compact ? 'text-sm' : 'text-lg sm:text-xl'
                } font-bold tracking-tight uppercase break-words leading-tight`}
              >
                {companyDisplay}
              </h2>
              {company.tagline?.trim() && (
                <p className={`${compact ? 'text-[9px]' : 'text-[11px]'} text-gold-400 italic mt-0.5`}>
                  {company.tagline}
                </p>
              )}
              <p className={`${compact ? 'text-[8.5px]' : 'text-[10.5px]'} text-slate-300 mt-1 break-words`}>
                {[company.email, company.phone, company.website].filter(Boolean).join('  |  ')}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <p className={`${compact ? 'text-sm' : 'text-lg'} font-bold tracking-wider uppercase`}>
              {effectiveGst ? 'TAX INVOICE' : 'INVOICE'}
            </p>
            <p className={`${compact ? 'text-[10px]' : 'text-xs'} font-mono font-bold text-gold-400 mt-0.5`}>
              {invoice.invoiceNumber || 'XP/FY/001'}
            </p>
            <p className={`${compact ? 'text-[8px]' : 'text-[10px]'} text-slate-300 mt-0.5`}>
              Original for Recipient
            </p>
          </div>
        </div>
      </div>

      <div className={`${compact ? 'p-3.5 space-y-3' : 'p-5 sm:p-6 space-y-5'}`}>
        {/* Meta Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-md p-2.5">
          <div>
            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Invoice Date</p>
            <p className="font-mono font-bold text-navy-900 mt-0.5">{invoice.date || '-'}</p>
          </div>
          <div>
            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Due Date</p>
            <p className="font-mono font-bold text-navy-900 mt-0.5">{invoice.dueDate || '-'}</p>
          </div>
          <div>
            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Project</p>
            <p className="font-semibold text-navy-900 mt-0.5 break-words">
              {invoice.projectName?.trim() || '-'}
            </p>
          </div>
          <div>
            <p className="text-[8px] font-bold text-slate-500 uppercase tracking-wider">Reference No.</p>
            <p className="font-mono font-semibold text-navy-900 mt-0.5 break-words">
              {invoice.referenceNumber?.trim() || '-'}
            </p>
          </div>
        </div>

        {/* Supplier & Bill To Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="bg-navy-900 text-white px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-wider">
              From (Supplier)
            </div>
            <div className="p-2.5 space-y-0.5 text-slate-700 leading-relaxed">
              <p className="font-bold text-navy-900">{companyDisplay}</p>
              {(company.addressLine1 || company.addressLine2) && (
                <p>{[company.addressLine1, company.addressLine2].filter(Boolean).join(', ')}</p>
              )}
              {(company.city || company.state || company.pincode) && (
                <p>
                  {[company.city, company.state].filter(Boolean).join(', ')}
                  {company.pincode ? ` - ${company.pincode}` : ''}
                  {company.country ? `, ${company.country}` : ''}
                </p>
              )}
              {company.gstin && <p className="font-mono text-navy-900">GSTIN: {company.gstin}</p>}
              {company.pan && <p className="font-mono text-slate-600">PAN: {company.pan}</p>}
            </div>
          </div>

          <div className="border border-slate-200 rounded-md overflow-hidden">
            <div className="bg-navy-900 text-white px-2.5 py-1 text-[8.5px] font-bold uppercase tracking-wider">
              Bill To (Client)
            </div>
            <div className="p-2.5 space-y-0.5 text-slate-700 leading-relaxed">
              <p className="font-bold text-navy-900">{invoice.clientName || 'Client Name'}</p>
              {invoice.clientContactPerson && <p>Attn: {invoice.clientContactPerson}</p>}
              {invoice.clientAddress && <p>{invoice.clientAddress}</p>}
              {(invoice.clientCity || invoice.clientState || invoice.clientPincode) && (
                <p>
                  {[invoice.clientCity, invoice.clientState].filter(Boolean).join(', ')}
                  {invoice.clientPincode ? ` - ${invoice.clientPincode}` : ''}
                  {invoice.clientCountry ? `, ${invoice.clientCountry}` : ''}
                </p>
              )}
              {(invoice.clientEmail || invoice.clientPhone) && (
                <p className="break-words">
                  {[invoice.clientEmail, invoice.clientPhone].filter(Boolean).join(' · ')}
                </p>
              )}
              {invoice.clientGstin && <p className="font-mono text-navy-900">GSTIN: {invoice.clientGstin}</p>}
              {invoice.placeOfSupply && (
                <p className="text-[9px] text-slate-500">POS: {invoice.placeOfSupply}</p>
              )}
            </div>
          </div>
        </div>

        {/* Item Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-md">
          <table className="w-full text-left border-collapse min-w-[440px]">
            <thead>
              <tr className="bg-navy-900 text-white text-[9px] font-bold uppercase tracking-wide">
                <th className="py-2 px-2 w-7">#</th>
                <th className="py-2 px-2">Service / Product Description</th>
                <th className="py-2 px-2 text-right w-16">Qty</th>
                <th className="py-2 px-2 text-right w-20">Price</th>
                <th className="py-2 px-2 text-right w-12">Disc%</th>
                <th className="py-2 px-2 text-right w-12">Tax%</th>
                <th className="py-2 px-2 text-right w-24">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it, idx) => {
                const calc = calculateLineItem(
                  it,
                  effectiveGst,
                  company.stateCode,
                  invoice.clientStateCode || company.stateCode,
                  invoice.taxMode
                );
                const mainTitle = it.name?.trim() || it.description?.trim() || 'Service Item';
                const subDesc = it.name?.trim() && it.description?.trim() ? it.description.trim() : '';
                return (
                  <tr key={it.id} className={idx % 2 === 1 ? 'bg-slate-50/70' : ''}>
                    <td className="py-2 px-2 font-mono text-slate-400 align-top">{idx + 1}</td>
                    <td className="py-2 px-2 align-top">
                      <p className="font-semibold text-navy-900">{mainTitle}</p>
                      {subDesc && <p className="text-[9px] text-slate-500 mt-0.5">{subDesc}</p>}
                      {it.hsnSac && <p className="text-[8.5px] text-slate-400 font-mono">SAC/HSN: {it.hsnSac}</p>}
                    </td>
                    <td className="py-2 px-2 text-right font-mono whitespace-nowrap align-top">
                      {it.quantity} {it.unit}
                    </td>
                    <td className="py-2 px-2 text-right font-mono whitespace-nowrap align-top">
                      {formatINR(Number(it.unitPrice) || 0)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono align-top">
                      {Number(it.discountPercent) || 0}%
                    </td>
                    <td className="py-2 px-2 text-right font-mono align-top">
                      {effectiveGst ? `${Number(it.taxRate) || 0}%` : '0%'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono font-bold text-navy-900 whitespace-nowrap align-top">
                      {formatINR(calc.totalAmount)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Split: Payment/Bank/QR + Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div className="space-y-2.5">
            {(hasBank || invoice.paymentMethod) && (
              <div className="bg-slate-50 border border-slate-200 rounded-md p-2.5 flex items-center gap-3">
                {qrDataUrl && company.upiId && (
                  <img
                    src={qrDataUrl}
                    alt="UPI QR"
                    className={`${compact ? 'w-14 h-14' : 'w-20 h-20'} border border-slate-200 rounded bg-white p-1 shrink-0`}
                  />
                )}
                <div className="min-w-0 space-y-0.5 text-[9.5px] text-slate-700">
                  <p className="font-bold text-navy-900 uppercase tracking-wider text-[8.5px]">
                    Payment & Bank Details
                  </p>
                  {company.bankName && <p>Bank: <span className="font-medium">{company.bankName}</span></p>}
                  {company.bankAccountNo && (
                    <p className="font-mono break-all">A/C: {company.bankAccountNo}</p>
                  )}
                  {company.bankIfsc && <p className="font-mono">IFSC: {company.bankIfsc}</p>}
                  {company.bankBranch && <p>Branch: {company.bankBranch}</p>}
                  {company.upiId && <p className="font-mono text-navy-900 break-all">UPI: {company.upiId}</p>}
                  {invoice.paymentMethod && <p>Method: {invoice.paymentMethod}</p>}
                </div>
              </div>
            )}

            {hsnRows.length > 0 && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="bg-slate-100 px-2 py-1 text-[8px] font-bold text-navy-900 uppercase">
                  HSN / SAC Summary
                </div>
                <table className="w-full text-[8.5px] font-mono">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-1 px-2 text-left">SAC</th>
                      <th className="py-1 px-2 text-right">Taxable</th>
                      {supplyType === 'intra-state' ? (
                        <>
                          <th className="py-1 px-2 text-right">CGST</th>
                          <th className="py-1 px-2 text-right">SGST</th>
                        </>
                      ) : (
                        <th className="py-1 px-2 text-right">IGST</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {hsnRows.map((hr) => (
                      <tr key={hr.hsnSac}>
                        <td className="py-1 px-2">{hr.hsnSac}</td>
                        <td className="py-1 px-2 text-right">{hr.taxableValue.toLocaleString('en-IN')}</td>
                        {supplyType === 'intra-state' ? (
                          <>
                            <td className="py-1 px-2 text-right">{hr.cgstAmount.toLocaleString('en-IN')}</td>
                            <td className="py-1 px-2 text-right">{hr.sgstAmount.toLocaleString('en-IN')}</td>
                          </>
                        ) : (
                          <td className="py-1 px-2 text-right">{hr.igstAmount.toLocaleString('en-IN')}</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="space-y-1 font-mono text-[10.5px]">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(Number(invoice.subtotal) || 0)}</span>
              </div>
              {(Number(invoice.totalDiscount) || 0) > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>- {formatINR(Number(invoice.totalDiscount) || 0)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-700">
                <span>Taxable Amount</span>
                <span>{formatINR(Number(invoice.taxableAmount) || 0)}</span>
              </div>
              {effectiveGst && (Number(invoice.cgstTotal) || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>CGST</span>
                  <span>{formatINR(Number(invoice.cgstTotal) || 0)}</span>
                </div>
              )}
              {effectiveGst && (Number(invoice.sgstTotal) || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>SGST</span>
                  <span>{formatINR(Number(invoice.sgstTotal) || 0)}</span>
                </div>
              )}
              {effectiveGst && (Number(invoice.igstTotal) || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>IGST</span>
                  <span>{formatINR(Number(invoice.igstTotal) || 0)}</span>
                </div>
              )}
              {(Number(invoice.additionalCharges) || 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>{invoice.additionalChargesLabel || 'Additional Charges'}</span>
                  <span>{formatINR(Number(invoice.additionalCharges) || 0)}</span>
                </div>
              )}

              <div className="flex justify-between items-center bg-navy-900 text-white px-3 py-2 rounded font-bold text-xs mt-1.5">
                <span>GRAND TOTAL</span>
                <span className="text-gold-400">{formatINR(grandTotal)}</span>
              </div>

              {(amountPaid > 0 || balanceDue !== grandTotal) && (
                <>
                  <div className="flex justify-between text-emerald-700 font-semibold pt-1">
                    <span>Amount Received</span>
                    <span>{formatINR(amountPaid)}</span>
                  </div>
                  <div className="flex justify-between text-rose-700 font-bold">
                    <span>Balance Due</span>
                    <span>{formatINR(balanceDue)}</span>
                  </div>
                </>
              )}
            </div>

            <div className="bg-gold-50 border border-gold-500/30 rounded p-2">
              <p className="text-[8px] font-bold uppercase tracking-wider text-gold-600">Amount in Words</p>
              <p className="text-[9.5px] font-medium text-navy-900 italic mt-0.5">{words}</p>
            </div>
          </div>
        </div>

        {/* Notes & Terms */}
        {(invoice.notes?.trim() || invoice.termsAndConditions?.trim()) && (
          <div className="grid grid-cols-1 gap-2 pt-2 border-t border-slate-200 text-[9.5px]">
            {invoice.notes?.trim() && (
              <div>
                <p className="font-bold text-navy-900 uppercase tracking-wider text-[8.5px]">Notes</p>
                <p className="text-slate-600 whitespace-pre-line mt-0.5">{invoice.notes}</p>
              </div>
            )}
            {invoice.termsAndConditions?.trim() && (
              <div>
                <p className="font-bold text-navy-900 uppercase tracking-wider text-[8.5px]">Terms & Conditions</p>
                <p className="text-slate-500 whitespace-pre-line mt-0.5">{invoice.termsAndConditions}</p>
              </div>
            )}
          </div>
        )}

        {/* Authority Signatures: Client Signature -> Company Seal -> 2-Column Authorities */}
        <div className="border border-slate-200 rounded-md overflow-hidden bg-white">
          <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-[9px]">
            <p className="font-bold text-navy-900 uppercase tracking-wide">
              Client Signature & Acknowledgement
            </p>
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2 mt-3 text-slate-600 font-mono">
              <div className="flex items-end gap-1.5 flex-1 min-w-[140px]">
                <span className="shrink-0">Signature:</span>
                <span className="flex-1 border-b border-slate-400 mb-0.5" />
              </div>
              <div className="flex items-end gap-1.5 min-w-[100px]">
                <span className="shrink-0">Date:</span>
                <span className="w-20 border-b border-slate-400 mb-0.5" />
              </div>
            </div>
          </div>

          <div className="p-2.5 flex justify-center border-b border-slate-200">
            <div className="border border-dashed border-gold-500 rounded px-5 py-1.5 text-center bg-gold-50/40">
              <p className="text-[8px] font-bold text-slate-500">[ Company Seal / Stamp ]</p>
              <p className="text-[9.5px] font-bold text-navy-900 mt-0.5 uppercase">{companyDisplay}</p>
            </div>
          </div>

          <div className="p-3 grid grid-cols-2 gap-4 items-start">
            {authorities.map((auth, idx) => {
              const isRight = idx % 2 === 1;
              return (
                <div
                  key={auth.id}
                  className={`min-w-0 ${isRight ? 'text-right' : 'text-left'} space-y-0.5 ${
                    idx >= 2 ? 'pt-2 border-t border-slate-100' : ''
                  }`}
                >
                  <p className="font-bold text-[9px] text-navy-900 break-words">
                    For {companyDisplay}
                  </p>
                  <div className={`h-7 flex items-end ${isRight ? 'justify-end' : ''}`}>
                    <div className="w-full max-w-[120px] border-b border-slate-400 border-dashed" />
                  </div>
                  <p className="font-bold text-[9px] text-navy-900 break-words">
                    {auth.name}{auth.position ? ` (${auth.position})` : ''}
                  </p>
                  {auth.din && (
                    <p className="text-[8px] font-mono text-slate-600">DIN: {auth.din}</p>
                  )}
                  <p className="text-[8px] text-slate-500">Authorised Signatory</p>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-[8.5px] text-slate-400 text-center italic pt-1 border-t border-gold-500/40">
          Computer-generated invoice issued by {companyDisplay}
          {company.tagline ? ` · ${company.tagline}` : ''}
        </p>
      </div>
    </div>
  );
};
