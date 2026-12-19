import React, { useState } from 'react';
import {
  ReceiptText,
  Download,
  Calendar,
  CheckCircle,
  FileSpreadsheet,
  FileCode,
  FileText,
  AlertCircle,
  ShieldCheck,
  Building,
  TrendingUp,
} from 'lucide-react';
import { Invoice, CompanyProfile } from '../../types';
import {
  generateGstr1Json,
  generateGstr1Csv,
  generateGstr3bCsv,
  downloadFile,
} from '../../services/gstExport';
import { calculateLineItem, generateHsnSummary, formatINR } from '../../services/gstCalculator';

interface GstComplianceProps {
  invoices: Invoice[];
  company: CompanyProfile;
}

export const GstCompliance: React.FC<GstComplianceProps> = ({ invoices, company }) => {
  const [selectedMonth, setSelectedMonth] = useState<number>(2); // Feb
  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [activeReturnTab, setActiveReturnTab] = useState<'gstr1' | 'gstr3b' | 'hsn'>('gstr1');

  const MONTHS = [
    { num: 1, name: 'January' },
    { num: 2, name: 'February' },
    { num: 3, name: 'March' },
    { num: 4, name: 'April' },
    { num: 5, name: 'May' },
    { num: 6, name: 'June' },
    { num: 7, name: 'July' },
    { num: 8, name: 'August' },
    { num: 9, name: 'September' },
    { num: 10, name: 'October' },
    { num: 11, name: 'November' },
    { num: 12, name: 'December' },
  ];

  // Filter invoices for selected period
  const periodInvoices = invoices.filter((inv) => {
    const d = new Date(inv.date);
    return d.getMonth() + 1 === selectedMonth && d.getFullYear() === selectedYear;
  });

  const periodGstInvoices = periodInvoices.filter((i) => i.isGstInvoice);
  const periodNonGstInvoices = periodInvoices.filter((i) => !i.isGstInvoice);

  // Split into B2B and B2C
  const b2bInvoices = periodGstInvoices.filter(
    (inv) => Boolean(inv.clientGstin && inv.clientGstin.trim().length >= 15)
  );
  const b2cInvoices = periodGstInvoices.filter(
    (inv) => !inv.clientGstin || inv.clientGstin.trim().length < 15
  );

  // Totals for GSTR-1
  let b2bTaxable = 0;
  let b2bIgst = 0;
  let b2bCgst = 0;
  let b2bSgst = 0;
  let b2bGrandTotal = 0;

  b2bInvoices.forEach((inv) => {
    b2bTaxable += inv.taxableAmount;
    b2bIgst += inv.igstTotal;
    b2bCgst += inv.cgstTotal;
    b2bSgst += inv.sgstTotal;
    b2bGrandTotal += inv.grandTotal;
  });

  let b2cTaxable = 0;
  let b2cIgst = 0;
  let b2cCgst = 0;
  let b2cSgst = 0;
  let b2cGrandTotal = 0;

  b2cInvoices.forEach((inv) => {
    b2cTaxable += inv.taxableAmount;
    b2cIgst += inv.igstTotal;
    b2cCgst += inv.cgstTotal;
    b2cSgst += inv.sgstTotal;
    b2cGrandTotal += inv.grandTotal;
  });

  // HSN summary across period GST invoices
  const allPeriodItems = periodGstInvoices.flatMap((inv) => inv.items);
  const hsnSummaryRows = generateHsnSummary(
    allPeriodItems,
    true,
    company.stateCode,
    company.stateCode // baseline aggregation
  );

  // GSTR-3B Outward Table 3.1
  const totalTaxable = b2bTaxable + b2cTaxable;
  const totalIgst = b2bIgst + b2cIgst;
  const totalCgst = b2bCgst + b2cCgst;
  const totalSgst = b2bSgst + b2cSgst;
  const totalNonGst = periodNonGstInvoices.reduce((s, i) => s + i.taxableAmount, 0);

  // Export handlers
  const handleDownloadJson = () => {
    const jsonStr = generateGstr1Json(invoices, company, selectedMonth, selectedYear);
    const filename = `GSTR1_${company.gstin || '29AAACN1234F1Z8'}_${String(selectedMonth).padStart(2, '0')}${selectedYear}.json`;
    downloadFile(jsonStr, filename, 'application/json');
  };

  const handleDownloadCsv = () => {
    const csvStr = generateGstr1Csv(periodInvoices, company);
    const filename = `GSTR1_Outward_${String(selectedMonth).padStart(2, '0')}${selectedYear}.csv`;
    downloadFile(csvStr, filename, 'text/csv');
  };

  const handleDownloadGstr3bCsv = () => {
    const csvStr = generateGstr3bCsv(periodInvoices, company);
    const filename = `GSTR3B_Summary_${String(selectedMonth).padStart(2, '0')}${selectedYear}.csv`;
    downloadFile(csvStr, filename, 'text/csv');
  };

  const handleDownloadSummaryPdf = async () => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('GST COMPLIANCE SUMMARY REPORT', 14, 20);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Entity: ${company.name}`, 14, 28);
    doc.text(`GSTIN: ${company.gstin} | State: ${company.state} (Code: ${company.stateCode})`, 14, 34);
    doc.text(
      `Filing Period: ${MONTHS.find((m) => m.num === selectedMonth)?.name} ${selectedYear}`,
      14,
      40
    );

    // Section 1
    doc.setFont('helvetica', 'bold');
    doc.text('1. GSTR-1 OUTWARD SUPPLIES SUMMARY', 14, 52);
    doc.setFont('helvetica', 'normal');
    doc.text(`Total Invoices in Period: ${periodInvoices.length}`, 14, 58);
    doc.text(`B2B Invoices (Table 4A): ${b2bInvoices.length}  |  Taxable: ${formatINR(b2bTaxable)}`, 14, 64);
    doc.text(`B2C Small (Table 7): ${b2cInvoices.length}  |  Taxable: ${formatINR(b2cTaxable)}`, 14, 70);
    doc.text(`Non-GST Invoices (Table 8): ${periodNonGstInvoices.length}  |  Value: ${formatINR(totalNonGst)}`, 14, 76);

    // Section 2
    doc.setFont('helvetica', 'bold');
    doc.text('2. GSTR-3B TAX LIABILITY COMPUTATION (Table 3.1)', 14, 90);
    doc.setFont('helvetica', 'normal');
    doc.text(`Gross Taxable Turnover: ${formatINR(totalTaxable)}`, 14, 96);
    doc.text(`Integrated Tax (IGST): ${formatINR(totalIgst)}`, 14, 102);
    doc.text(`Central Tax (CGST): ${formatINR(totalCgst)}`, 14, 108);
    doc.text(`State Tax (SGST): ${formatINR(totalSgst)}`, 14, 114);
    doc.text(`Total Tax Payable: ${formatINR(totalIgst + totalCgst + totalSgst)}`, 14, 120);

    doc.save(`GST_Filing_Report_${selectedMonth}_${selectedYear}.pdf`);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            GST Compliance & Government Filing Hub
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Compile B2B Table 4, B2C Table 7, SAC Table 12, and generate official GST Portal JSON & Excel files.
          </p>
        </div>

        {/* Period Selector */}
        <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-1.5 shadow-xs self-start sm:self-auto">
          <Calendar className="w-4 h-4 text-slate-400 ml-1.5" />
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className="text-xs bg-transparent border-none text-slate-800 dark:text-slate-200 font-medium focus:outline-none cursor-pointer"
          >
            {MONTHS.map((m) => (
              <option key={m.num} value={m.num}>
                {m.name}
              </option>
            ))}
          </select>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="text-xs bg-transparent border-none text-slate-800 dark:text-slate-200 font-medium focus:outline-none cursor-pointer"
          >
            <option value={2025}>2025</option>
            <option value={2026}>2026</option>
            <option value={2027}>2027</option>
          </select>
        </div>
      </div>

      {/* Export Action Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>Filing Period: {MONTHS.find((m) => m.num === selectedMonth)?.name} {selectedYear}</span>
            <span className="text-slate-400">·</span>
            <span className="font-mono text-slate-500">{periodInvoices.length} invoices found</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Download files ready for upload to GST Offline Tool or direct accountant review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleDownloadJson}
            className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs flex items-center gap-1.5 transition-colors"
            title="Download JSON for GST Offline Tool"
          >
            <FileCode className="w-3.5 h-3.5" />
            <span>Download GSTR-1 JSON</span>
          </button>
          <button
            onClick={handleDownloadCsv}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
            title="Download GSTR-1 CSV"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>GSTR-1 Excel/CSV</span>
          </button>
          <button
            onClick={handleDownloadGstr3bCsv}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
            title="Download GSTR-3B Summary CSV"
          >
            <ReceiptText className="w-3.5 h-3.5 text-blue-600" />
            <span>GSTR-3B CSV</span>
          </button>
          <button
            onClick={handleDownloadSummaryPdf}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
            title="Generate Audit PDF"
          >
            <FileText className="w-3.5 h-3.5 text-rose-600" />
            <span>Filing PDF</span>
          </button>
        </div>
      </div>

      {/* Tax Liability Glance KPI Cards */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Total Taxable Turnover</span>
          <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums break-words">
            {formatINR(totalTaxable)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Excludes non-GST & pure reimbursements</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Integrated GST (IGST)</span>
          <p className="text-lg sm:text-xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums break-words">
            {formatINR(totalIgst)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Inter-state outward supplies</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">CGST + SGST (Intra-State)</span>
          <p className="text-lg sm:text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums break-words">
            {formatINR(totalCgst + totalSgst)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1 break-words">
            CGST: {formatINR(totalCgst)} · SGST: {formatINR(totalSgst)}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <span className="text-xs text-slate-500 dark:text-slate-400">Net Tax Liability</span>
          <p className="text-lg sm:text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums break-words">
            {formatINR(totalIgst + totalCgst + totalSgst)}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">Total output GST payable before ITC offset</p>
        </div>
      </div>

      {/* Segmented Tab Switcher */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto whitespace-nowrap scrollbar-none">
        <button
          onClick={() => setActiveReturnTab('gstr1')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            activeReturnTab === 'gstr1'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          GSTR-1 Outward Supplies ({periodGstInvoices.length})
        </button>
        <button
          onClick={() => setActiveReturnTab('gstr3b')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            activeReturnTab === 'gstr3b'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          GSTR-3B Monthly Return Form
        </button>
        <button
          onClick={() => setActiveReturnTab('hsn')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
            activeReturnTab === 'hsn'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Table 12: HSN/SAC Summary
        </button>
      </div>

      {/* TAB 1: GSTR-1 OUTWARD SUPPLIES */}
      {activeReturnTab === 'gstr1' && (
        <div className="space-y-6">
          {/* Section 4A: B2B Invoices */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Table 4A, 4B: Taxable Supplies to Registered Persons (B2B)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Clients with valid 15-character GSTIN
                </p>
              </div>
              <span className="text-xs font-mono font-medium text-blue-600 dark:text-blue-400">
                {b2bInvoices.length} Invoices · Total: {formatINR(b2bGrandTotal)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2 px-3">GSTIN of Recipient</th>
                    <th className="py-2 px-3">Client Name</th>
                    <th className="py-2 px-3">Invoice #</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">POS</th>
                    <th className="py-2 px-3 text-right">Taxable Value</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                    <th className="py-2 px-3 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {b2bInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-white">
                        {inv.clientGstin}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">{inv.clientName}</td>
                      <td className="py-2.5 px-3 font-mono">{inv.invoiceNumber}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-500">{inv.date}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{inv.clientStateCode}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(inv.taxableAmount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{formatINR(inv.igstTotal)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{formatINR(inv.cgstTotal)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">{formatINR(inv.sgstTotal)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(inv.grandTotal)}
                      </td>
                    </tr>
                  ))}

                  {b2bInvoices.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-6 text-center text-slate-400 italic">
                        No registered B2B invoices in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 7: B2C Invoices */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Table 7: Taxable Supplies to Unregistered Persons (B2C)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Consumer and unregistered startup clients
                </p>
              </div>
              <span className="text-xs font-mono font-medium text-blue-600 dark:text-blue-400">
                {b2cInvoices.length} Invoices · Total: {formatINR(b2cGrandTotal)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Place of Supply (State)</th>
                    <th className="py-2 px-3">Applicable Rate</th>
                    <th className="py-2 px-3 text-right">Taxable Value</th>
                    <th className="py-2 px-3 text-right">Tax Amount</th>
                    <th className="py-2 px-3 text-right">Total Invoice Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {b2cInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 px-3 font-mono">{inv.supplyType.toUpperCase()}</td>
                      <td className="py-2.5 px-3 text-slate-800 dark:text-slate-200">
                        {inv.placeOfSupply}
                      </td>
                      <td className="py-2.5 px-3 font-mono">18%</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(inv.taxableAmount)}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{formatINR(inv.totalTax)}</td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatINR(inv.grandTotal)}
                      </td>
                    </tr>
                  ))}
                  {b2cInvoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400 italic">
                        No B2C supplies in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GSTR-3B RETURN FORM */}
      {activeReturnTab === 'gstr3b' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Form GSTR-3B: Monthly Summary Return
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Self-assessed tax return filed monthly under Section 39 of the CGST Act.
            </p>
          </div>

          {/* Table 3.1 Outward supplies */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 font-semibold text-xs text-slate-900 dark:text-white">
              3.1 Details of Outward Supplies and inward supplies liable to reverse charge
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-2 px-3">Nature of Supplies</th>
                  <th className="py-2 px-3 text-right">Total Taxable Value (₹)</th>
                  <th className="py-2 px-3 text-right">Integrated Tax IGST (₹)</th>
                  <th className="py-2 px-3 text-right">Central Tax CGST (₹)</th>
                  <th className="py-2 px-3 text-right">State/UT Tax SGST (₹)</th>
                  <th className="py-2 px-3 text-right">Cess (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                <tr>
                  <td className="py-2.5 px-3 font-sans text-slate-800 dark:text-slate-200">
                    (a) Outward taxable supplies (other than zero rated, nil rated and exempted)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalTaxable)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalIgst)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalCgst)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalSgst)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-sans text-slate-800 dark:text-slate-200">
                    (b) Outward taxable supplies (zero rated - Software export)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                </tr>
                <tr>
                  <td className="py-2.5 px-3 font-sans text-slate-800 dark:text-slate-200">
                    (e) Non-GST outward supplies (Prototyping / Pure service)
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalNonGst)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                </tr>
                <tr className="bg-slate-50 dark:bg-slate-800/40 font-bold">
                  <td className="py-2.5 px-3 font-sans text-slate-900 dark:text-white">Total Outward Turnover</td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(totalTaxable + totalNonGst)}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-indigo-600 dark:text-indigo-400">
                    {formatINR(totalIgst)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatINR(totalCgst)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatINR(totalSgst)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">₹0.00</td>
                </tr>
              </tbody>
            </table>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 p-4 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">Due Date for GSTR-3B</p>
              <p className="text-slate-500">20th of subsequent calendar month</p>
            </div>
            <button
              onClick={handleDownloadGstr3bCsv}
              className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Form CSV</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: HSN/SAC SUMMARY (TABLE 12) */}
      {activeReturnTab === 'hsn' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Table 12: HSN/SAC-wise Summary of Outward Supplies
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Mandatory reporting of service accounting codes under GST rules
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-2.5 px-3">SAC Code</th>
                  <th className="py-2.5 px-3">Description</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">CGST</th>
                  <th className="py-2.5 px-3 text-right">SGST</th>
                  <th className="py-2.5 px-3 text-right">IGST</th>
                  <th className="py-2.5 px-3 text-right">Total Tax (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                {hsnSummaryRows.map((row) => (
                  <tr key={row.hsnSac} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">{row.hsnSac}</td>
                    <td className="py-2.5 px-3 font-sans text-slate-700 dark:text-slate-300">
                      Information Technology Services
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(row.taxableValue)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(row.cgstAmount)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(row.sgstAmount)}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(row.igstAmount)}</td>
                    <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(row.totalTax)}
                    </td>
                  </tr>
                ))}
                {hsnSummaryRows.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-400 italic font-sans">
                      No SAC items found for this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
