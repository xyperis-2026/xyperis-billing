import React from 'react';
import {
  TrendingUp,
  Clock,
  FileCheck,
  Users,
  AlertCircle,
  Receipt,
  ArrowUpRight,
  Plus,
  ArrowRight,
  CheckCircle2,
  FileText,
  DollarSign,
  ShieldCheck,
} from 'lucide-react';
import { Invoice, Client, Quotation, CompanyProfile, User } from '../types';
import { formatINR } from '../services/gstCalculator';

interface DashboardProps {
  invoices: Invoice[];
  clients: Client[];
  quotations: Quotation[];
  company: CompanyProfile;
  currentUser: User;
  onNavigate: (tab: any) => void;
  onNewInvoice: () => void;
  onNewQuote: () => void;
}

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
  // Metrics calculation
  let totalRevenue = 0; // paid
  let pendingAmount = 0; // pending
  let overdueAmount = 0; // overdue
  let totalGstCollected = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  invoices.forEach((inv) => {
    const paidSoFar = inv.payments.reduce((sum, p) => sum + p.amount, 0);
    totalRevenue += paidSoFar;

    const remaining = Math.max(0, inv.grandTotal - paidSoFar);
    if (inv.status === 'pending') {
      pendingAmount += remaining;
    } else if (inv.status === 'overdue') {
      overdueAmount += remaining;
    }

    if (inv.isGstInvoice) {
      totalGstCollected += inv.totalTax;
      totalCgst += inv.cgstTotal;
      totalSgst += inv.sgstTotal;
      totalIgst += inv.igstTotal;
    }
  });

  const activeClientsCount = clients.filter((c) => c.status === 'active').length;
  const pendingInvoices = invoices.filter((i) => i.status === 'pending' || i.status === 'overdue');

  return (
    <div className="space-y-6">
      {/* Executive Welcome Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-5 shadow-xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Financial Cycle 2025–26</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span>Q4 Active</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            <span className="font-mono text-slate-600 dark:text-slate-400">POS: {company.stateCode}-{company.state}</span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-1.5 tracking-tight">
            Welcome back, {currentUser.name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Realized billing, client accounts, and GST compliance overview for <strong className="text-slate-700 dark:text-slate-300 font-medium">{company.name}</strong>.
          </p>
        </div>

        <div className="flex flex-col min-[400px]:flex-row flex-wrap items-stretch min-[400px]:items-center gap-2 sm:gap-2.5 shrink-0">
          <button
            onClick={onNewInvoice}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Generate Tax Invoice</span>
          </button>
          <button
            onClick={onNewQuote}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Quotation</span>
          </button>
        </div>
      </div>

      {/* KPI Cards (Stripe / Linear clean metric presentation) */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {/* Metric 1: Realized Revenue */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Total Realized Revenue</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight break-words">
              {formatINR(totalRevenue)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Settled across {invoices.filter((i) => i.status === 'paid').length} invoices</span>
          </div>
        </div>

        {/* Metric 2: Pending Receivables */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Pending Receivables</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-amber-600 dark:text-amber-400 font-mono tabular-nums tracking-tight break-words">
              {formatINR(pendingAmount)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Within approved credit terms</span>
          </div>
        </div>

        {/* Metric 3: Overdue Amount */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Overdue Collections</span>
            <div className="w-7 h-7 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono tabular-nums tracking-tight break-words">
              {formatINR(overdueAmount)}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Requires client accounts follow-up</span>
          </div>
        </div>

        {/* Metric 4: Active Clients */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5 shadow-xs min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
            <span>Active Enterprise Clients</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="mt-3">
            <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums tracking-tight">
              {activeClientsCount}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{clients.length} registered accounts in CRM</span>
          </div>
        </div>
      </div>

      {/* Middle Grid: GST Outward Tax Snapshot & Quotations Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* GST Liability Widget */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                GST Outward Tax Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                GSTR-1 & GSTR-3B output tax ledger
              </p>
            </div>
            <button
              onClick={() => onNavigate('gst')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>Filing Hub</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 space-y-3 border border-slate-100 dark:border-slate-700/60">
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-600 dark:text-slate-400">Gross Output Tax Collected</span>
              <span className="font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                {formatINR(totalGstCollected)}
              </span>
            </div>
            <div className="h-px bg-slate-200 dark:bg-slate-700" />
            <div className="grid grid-cols-1 min-[380px]:grid-cols-3 gap-2 text-left min-[380px]:text-center pt-1">
              <div className="flex justify-between min-[380px]:block">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">CGST (9%)</p>
                <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5 break-words">
                  {formatINR(totalCgst)}
                </p>
              </div>
              <div className="flex justify-between min-[380px]:block">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">SGST (9%)</p>
                <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5 break-words">
                  {formatINR(totalSgst)}
                </p>
              </div>
              <div className="flex justify-between min-[380px]:block">
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">IGST (18%)</p>
                <p className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums mt-0.5 break-words">
                  {formatINR(totalIgst)}
                </p>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0" />
            <span>Auto-split according to 2-digit Indian GST state codes.</span>
          </p>
        </div>

        {/* Quotations Pipeline */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Active Quotations Pipeline
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pending proposals & conversion
              </p>
            </div>
            <button
              onClick={() => onNavigate('quotations')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-2">
            {quotations.slice(0, 3).map((q) => (
              <div
                key={q.id}
                className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <div className="min-w-0 pr-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {q.clientName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {q.quotationNumber} · Valid {q.validUntil}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatINR(q.grandTotal)}
                  </p>
                  <span className="text-[10px] text-slate-500 capitalize">
                    {q.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Operations Strip */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              IT Enterprise Quick Actions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              One-click billing & export routines
            </p>
          </div>

          <div className="space-y-2">
            <button
              onClick={() => onNavigate('invoices')}
              className="w-full p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">With / Without GST Invoicing</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Split-screen live PDF preview editor</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              onClick={() => onNavigate('gst')}
              className="w-full p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Export Official GSTR-1 JSON</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">GST Portal offline tool upload ready</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              onClick={() => onNavigate('company')}
              className="w-full p-2.5 rounded-lg border border-slate-100 dark:border-slate-800 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between"
            >
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">Bank & UPI Payment QR</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Embeds directly on all invoices</p>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent Invoices Table (Generous padding, subtle borders, hover effects) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="p-4 px-4 sm:px-5 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/50 dark:bg-slate-800/40">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Billing & Settlements
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest invoices and client settlements ledger
            </p>
          </div>
          <button
            onClick={() => onNavigate('invoices')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline self-start sm:self-auto whitespace-nowrap"
          >
            Manage All Invoices
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Date / Due</th>
                <th className="py-3 px-4">Tax Type</th>
                <th className="py-3 px-4 text-right">Taxable</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {invoices.map((inv) => (
                <tr
                  key={inv.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <td className="py-3.5 px-4 font-mono font-medium text-slate-900 dark:text-white">
                    {inv.invoiceNumber}
                  </td>
                  <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                    <p className="font-semibold">{inv.clientName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {inv.clientGstin ? `GSTIN: ${inv.clientGstin}` : 'Unregistered Recipient'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-[11px]">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{inv.date}</p>
                    <p className="text-[10px] text-slate-400">Due {inv.dueDate}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    {inv.isGstInvoice ? (
                      <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                        GST ({inv.supplyType === 'intra-state' ? 'Intra' : 'Inter'})
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500">Non-GST</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatINR(inv.taxableAmount)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatINR(inv.grandTotal)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                        inv.status === 'paid'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40'
                          : inv.status === 'overdue'
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/40'
                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
