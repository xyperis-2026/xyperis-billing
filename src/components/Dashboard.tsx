import React from 'react';
import {
  FileText,
  TrendingUp,
  Clock,
  Wallet,
  Users,
  ArrowUpRight,
  Plus,
  ArrowRight,
  Building2,
} from 'lucide-react';
import { Invoice, Client, Quotation, CompanyProfile, User } from '../types';
import {
  deriveInvoiceStatus,
  formatINR,
  getIndianFinancialYear,
  getInvoiceBalanceDue,
  getInvoicePaidAmount,
} from '../services/gstCalculator';
import type { ActiveTab } from './Sidebar';

interface DashboardProps {
  invoices: Invoice[];
  clients: Client[];
  quotations: Quotation[];
  company: CompanyProfile;
  currentUser: User;
  onNavigate: (tab: ActiveTab) => void;
  onNewInvoice: () => void;
  onNewQuote: () => void;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
  },
  unpaid: {
    label: 'Unpaid',
    className: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/40',
  },
  partially_paid: {
    label: 'Partially Paid',
    className: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/40',
  },
  paid: {
    label: 'Paid',
    className: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/40',
  },
  overdue: {
    label: 'Overdue',
    className: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/40',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 line-through',
  },
};

export const Dashboard: React.FC<DashboardProps> = ({
  invoices,
  clients,
  quotations,
  company,
  currentUser,
  onNavigate,
  onNewInvoice,
  onNewQuote,
}) => {
  const fy = getIndianFinancialYear();
  const activeInvoices = invoices.filter((inv) => deriveInvoiceStatus(inv) !== 'cancelled');

  let totalInvoiced = 0;
  let totalReceived = 0;
  let pendingPayments = 0;
  let totalGst = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  activeInvoices.forEach((inv) => {
    const st = deriveInvoiceStatus(inv);
    if (st !== 'draft') {
      totalInvoiced += Number(inv.grandTotal) || 0;
      totalReceived += getInvoicePaidAmount(inv);
      pendingPayments += getInvoiceBalanceDue(inv);
      if (inv.isGstInvoice && inv.taxMode !== 'none') {
        totalGst += Number(inv.totalTax) || 0;
        totalCgst += Number(inv.cgstTotal) || 0;
        totalSgst += Number(inv.sgstTotal) || 0;
        totalIgst += Number(inv.igstTotal) || 0;
      }
    }
  });

  const paidCount = activeInvoices.filter((i) => deriveInvoiceStatus(i) === 'paid').length;
  const openCount = activeInvoices.filter((i) => {
    const st = deriveInvoiceStatus(i);
    return st === 'unpaid' || st === 'partially_paid' || st === 'overdue';
  }).length;
  const recentInvoices = invoices.slice(0, 6);
  const needsCompanySetup = !company.name?.trim();

  return (
    <div className="space-y-6">
      {/* Corporate Navy & Gold Welcome Banner */}
      <div className="bg-navy-900 border border-navy-800 rounded-2xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm relative overflow-hidden">
        <div className="h-[3px] bg-gradient-to-r from-gold-500 via-gold-400 to-transparent absolute top-0 left-0 right-0" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gold-400 font-medium">
            <span>FY {fy}</span>
            <span className="text-navy-600">·</span>
            <span className="text-slate-300">
              {company.tagline?.trim() || 'Innovate. Integrate. Ascend.'}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white mt-1.5 tracking-tight">
            {company.name?.trim() || `Welcome, ${currentUser.name}`}
          </h1>
          <p className="text-xs text-slate-300 mt-1">
            {company.name?.trim()
              ? `Signed in as ${currentUser.name} · Accurate live totals from your saved invoices and payment receipts.`
              : 'Complete your company profile to brand every invoice, quotation, and payment receipt.'}
          </p>
        </div>

        <div className="flex flex-col min-[400px]:flex-row flex-wrap items-stretch min-[400px]:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewInvoice}
            className="px-4 py-2 text-xs font-semibold text-navy-950 bg-gold-500 hover:bg-gold-400 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Invoice</span>
          </button>
          <button
            type="button"
            onClick={onNewQuote}
            className="px-3.5 py-2 text-xs font-medium text-white bg-navy-800 hover:bg-navy-700 border border-navy-700 rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Quotation</span>
          </button>
        </div>
      </div>

      {/* Onboarding Banner for New Users without Company Name */}
      {needsCompanySetup && (
        <div className="bg-gold-50 dark:bg-navy-900 border border-gold-500/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-gold-500/20 text-gold-600 dark:text-gold-400 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs font-bold text-navy-900 dark:text-white">
                Set up your company profile & authorised signatory
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                Add your legal company name, logo, bank details, UPI ID, and signatory name so every PDF is ready for real clients.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('company')}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg whitespace-nowrap self-start sm:self-auto"
          >
            Open Company Settings
          </button>
        </div>
      )}

      {/* 4 Core KPI Cards — Real Saved Data Only */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Invoices Generated</span>
            <div className="w-7 h-7 rounded-lg bg-navy-900/5 dark:bg-navy-800 text-navy-900 dark:text-gold-400 flex items-center justify-center shrink-0">
              <FileText className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold text-navy-900 dark:text-white font-mono tabular-nums">
              {invoices.length}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            {paidCount} paid · {openCount} open
          </p>
        </div>

        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Invoiced Amount</span>
            <div className="w-7 h-7 rounded-lg bg-gold-50 dark:bg-gold-500/15 text-gold-600 dark:text-gold-400 flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-navy-900 dark:text-white font-mono tabular-nums tracking-tight break-words">
              {formatINR(totalInvoiced)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Excludes drafts & cancelled
          </p>
        </div>

        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Amount Received</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums tracking-tight break-words">
              {formatINR(totalReceived)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            From recorded payment receipts
          </p>
        </div>

        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Payments</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-amber-700 dark:text-amber-400 font-mono tabular-nums tracking-tight break-words">
              {formatINR(pendingPayments)}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            Across {clients.length} saved {clients.length === 1 ? 'client' : 'clients'}
          </p>
        </div>
      </div>

      {/* Middle Row: Tax Breakdown, Quotations, Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">Tax Summary</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">CGST, SGST & IGST totals</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('gst')}
              className="text-xs font-semibold text-navy-800 dark:text-gold-400 hover:underline flex items-center gap-1"
            >
              <span>GST Reports</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="bg-slate-50 dark:bg-navy-800/60 rounded-xl p-4 space-y-3 border border-slate-100 dark:border-navy-700">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 dark:text-slate-300">Total Output Tax</span>
              <span className="font-bold text-navy-900 dark:text-white font-mono tabular-nums">
                {formatINR(totalGst)}
              </span>
            </div>
            <div className="h-px bg-slate-200 dark:bg-navy-700" />
            <div className="grid grid-cols-3 gap-2 text-center pt-1">
              <div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">CGST</p>
                <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums mt-0.5 break-all">
                  {formatINR(totalCgst)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">SGST</p>
                <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums mt-0.5 break-all">
                  {formatINR(totalSgst)}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">IGST</p>
                <p className="text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100 tabular-nums mt-0.5 break-all">
                  {formatINR(totalIgst)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-navy-900 dark:text-white">Quotations</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Recent estimates</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('quotations')}
              className="text-xs font-semibold text-navy-800 dark:text-gold-400 hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          {quotations.length === 0 ? (
            <div className="py-6 text-center border border-dashed border-slate-200 dark:border-navy-700 rounded-lg text-xs text-slate-400">
              No quotations created yet.
            </div>
          ) : (
            <div className="space-y-2">
              {quotations.slice(0, 3).map((q) => (
                <div
                  key={q.id}
                  className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 dark:border-navy-800 hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors"
                >
                  <div className="min-w-0 pr-2">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {q.clientName}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {q.quotationNumber}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-mono font-bold text-navy-900 dark:text-white tabular-nums">
                      {formatINR(q.grandTotal)}
                    </p>
                    <span className="text-[10px] text-slate-500 capitalize">{q.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl p-5 space-y-3 shadow-xs">
          <div>
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">Quick Actions</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Jump straight to billing tasks</p>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              onClick={onNewInvoice}
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-navy-700 text-left hover:border-gold-500/60 hover:bg-gold-50/40 dark:hover:bg-navy-800 transition-colors flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-navy-900 dark:text-white">Create Tax Invoice</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Live preview, GST split & PDF download</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-gold-600 dark:text-gold-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-navy-700 text-left hover:border-gold-500/60 hover:bg-gold-50/40 dark:hover:bg-navy-800 transition-colors flex items-center justify-between"
            >
              <div className="flex items-center gap-2.5">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                <div>
                  <p className="text-xs font-semibold text-navy-900 dark:text-white">Manage Clients</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{clients.length} saved accounts</p>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('company')}
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-navy-700 text-left hover:border-gold-500/60 hover:bg-gold-50/40 dark:hover:bg-navy-800 transition-colors flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-navy-900 dark:text-white">Company & Signatory Settings</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Logo, bank, UPI ID & authority names</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Recently Generated Invoices */}
      <div className="bg-white dark:bg-navy-900 border border-slate-200/80 dark:border-navy-800 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 px-5 border-b border-slate-200/80 dark:border-navy-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/60 dark:bg-navy-800/40">
          <div>
            <h2 className="text-sm font-bold text-navy-900 dark:text-white">
              Recently Generated Invoices
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest saved invoices and real payment statuses
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('invoices')}
            className="text-xs font-semibold text-navy-800 dark:text-gold-400 hover:underline self-start sm:self-auto"
          >
            View Invoice History
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-navy-800/60 border-b border-slate-200/80 dark:border-navy-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Date / Due</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800 text-xs">
              {recentInvoices.map((inv) => {
                const st = deriveInvoiceStatus(inv);
                const badge = STATUS_BADGE[st] || STATUS_BADGE.unpaid;
                const bal = getInvoiceBalanceDue(inv);
                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-navy-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-semibold text-navy-900 dark:text-white whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                      <p className="font-semibold truncate max-w-[220px]">{inv.clientName}</p>
                      {inv.projectName && (
                        <p className="text-[11px] text-slate-500 truncate max-w-[220px]">
                          {inv.projectName}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                      <p className="text-slate-800 dark:text-slate-200">{inv.date}</p>
                      <p className="text-[10px] text-slate-400">Due {inv.dueDate}</p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-navy-900 dark:text-white whitespace-nowrap">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatINR(bal)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${badge.className}`}>
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}

              {recentInvoices.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center">
                    <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-navy-700 mb-2" />
                    <p className="text-sm font-semibold text-navy-900 dark:text-white">
                      No invoices yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                      Create your first invoice to start tracking billing and payment receipts.
                    </p>
                    <button
                      type="button"
                      onClick={onNewInvoice}
                      className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create First Invoice</span>
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
