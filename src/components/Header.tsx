import React, { useMemo, useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  Plus,
  Shield,
  Building,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { User, CompanyProfile, Invoice } from '../types';
import { deriveInvoiceStatus, formatINR, getInvoiceBalanceDue } from '../services/gstCalculator';
import type { ActiveTab } from './Sidebar';

interface HeaderProps {
  currentTab: string;
  invoiceViewMode?: 'list' | 'create';
  invoices: Invoice[];
  onNewInvoice: () => void;
  onNewQuote: () => void;
  onNewClient: () => void;
  onNewPackage?: () => void;
  onGlobalSearch: (query: string) => void;
  currentUser: User;
  onSwitchUser: () => void;
  onSignOut?: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  company: CompanyProfile;
  onOpenMobileSidebar?: () => void;
}

const TAB_BREADCRUMBS: Record<string, string> = {
  dashboard: 'Dashboard',
  clients: 'Client Details',
  packages: 'Service Packages',
  quotations: 'Quotations',
  invoices: 'Invoice History',
  gst: 'GST Reports',
  company: 'Company Settings',
  architecture: 'System Schemas',
};

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  invoiceViewMode = 'list',
  invoices,
  onNewInvoice,
  onNewQuote,
  onNewClient,
  onNewPackage,
  onGlobalSearch,
  currentUser,
  onSwitchUser,
  onSignOut,
  onNavigateTab,
  company,
  onOpenMobileSidebar,
}) => {
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const pageLabel =
    currentTab === 'invoices' && invoiceViewMode === 'create'
      ? 'Create Invoice'
      : TAB_BREADCRUMBS[currentTab] || 'Dashboard';

  // Real notifications derived strictly from saved invoices (zero mock alerts)
  const notifications = useMemo(() => {
    const items: Array<{
      id: string;
      type: 'warning' | 'info' | 'success';
      title: string;
      message: string;
      meta: string;
    }> = [];

    invoices.forEach((inv) => {
      const st = deriveInvoiceStatus(inv);
      const balance = getInvoiceBalanceDue(inv);
      if (st === 'overdue' && balance > 0) {
        items.push({
          id: `ov_${inv.id}`,
          type: 'warning',
          title: `Overdue: ${inv.invoiceNumber}`,
          message: `${inv.clientName} — Balance due ${formatINR(balance)}`,
          meta: `Due ${inv.dueDate}`,
        });
      } else if (st === 'partially_paid' && balance > 0) {
        items.push({
          id: `pp_${inv.id}`,
          type: 'info',
          title: `Partial Payment: ${inv.invoiceNumber}`,
          message: `${inv.clientName} — Remaining ${formatINR(balance)}`,
          meta: `Due ${inv.dueDate}`,
        });
      }
    });

    return items.slice(0, 6);
  }, [invoices]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGlobalSearch(globalSearch.trim());
  };

  return (
    <header className="h-16 px-3 sm:px-6 bg-white dark:bg-navy-950 border-b border-slate-200/80 dark:border-navy-800 flex items-center justify-between gap-2 sm:gap-4 shrink-0 transition-colors z-20 no-print">
      {/* Zone 1: Mobile Hamburger & Breadcrumbs */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileSidebar && (
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:text-navy-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
            title="Open Menu"
            aria-label="Open Navigation Drawer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="hidden sm:inline font-semibold text-navy-900 dark:text-slate-100 truncate max-w-[200px]">
            {company.name?.trim() || 'XYPERIS INVOICE'}
          </span>
          <span className="hidden sm:inline text-gold-500">/</span>
          <span className="text-navy-900 dark:text-gold-300 font-semibold truncate">{pageLabel}</span>
        </div>
      </div>

      {/* Zone 2: Global Search Input */}
      <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative w-72 lg:w-96">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          placeholder="Search invoice #, client, project, GSTIN..."
          className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-gold-500 focus:border-gold-500 transition-all"
        />
      </form>

      {/* Zone 3: Quick Create, Real Notifications & Profile */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setCreateMenuOpen(!createMenuOpen)}
            className="flex items-center gap-1 sm:gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-600 dark:text-navy-950 rounded-lg shadow-xs transition-colors whitespace-nowrap border border-navy-800 dark:border-gold-400"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden min-[380px]:inline">Create Invoice</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>

          {createMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setCreateMenuOpen(false)} />
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-navy-900 rounded-xl shadow-xl border border-slate-200 dark:border-navy-700 py-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewInvoice();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-navy-900 dark:bg-gold-400" />
                  New Invoice
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewQuote();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  New Quotation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewClient();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-gold-500" />
                  Add Client
                </button>
                {onNewPackage && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreateMenuOpen(false);
                      onNewPackage();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2.5 font-medium transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                    Service Packages
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setNotificationOpen(!notificationOpen)}
            className="p-2 text-slate-500 hover:text-navy-900 dark:text-slate-300 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors relative"
            title="Payment Alerts"
          >
            <Bell className="w-4 h-4" />
            {notifications.length > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-gold-500 ring-2 ring-white dark:ring-navy-950" />
            )}
          </button>

          {notificationOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setNotificationOpen(false)} />
              <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 bg-white dark:bg-navy-900 rounded-xl shadow-xl border border-slate-200 dark:border-navy-700 overflow-hidden z-40">
                <div className="p-3 border-b border-slate-100 dark:border-navy-800 flex items-center justify-between bg-slate-50 dark:bg-navy-800/60">
                  <span className="text-xs font-semibold text-navy-900 dark:text-white">
                    Payment Alerts ({notifications.length})
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-navy-800 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="p-5 text-center text-xs text-slate-400">
                      <CheckCircle2 className="w-5 h-5 mx-auto text-emerald-500 mb-1.5" />
                      All caught up — no overdue or partial invoices.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotificationOpen(false);
                          onNavigateTab('invoices');
                        }}
                        className="w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-navy-800/60 transition-colors"
                      >
                        <div className="flex items-start gap-2.5">
                          {n.type === 'warning' ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-gold-600 dark:text-gold-400 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {n.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {n.message}
                            </p>
                            <span className="text-[10px] text-slate-400 font-mono mt-1 block">
                              {n.meta}
                            </span>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Profile Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 p-1 pl-2 rounded-lg hover:bg-slate-100 dark:hover:bg-navy-800 transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-navy-900 dark:bg-gold-500 text-gold-400 dark:text-navy-950 flex items-center justify-center font-bold text-xs shadow-xs">
              {(currentUser.name || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="hidden lg:block text-left">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-tight">
                {currentUser.name}
              </p>
              <p className="text-[10px] text-slate-400 capitalize leading-tight">
                {currentUser.role.replace('_', ' ')}
              </p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
              <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-navy-900 rounded-xl shadow-xl border border-slate-200 dark:border-navy-700 py-1.5 z-40 text-xs">
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-navy-800">
                  <p className="font-semibold text-navy-900 dark:text-white truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">{currentUser.email}</p>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onNavigateTab('company');
                    }}
                    className="w-full text-left px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 font-medium"
                  >
                    <Building className="w-3.5 h-3.5 text-gold-600 dark:text-gold-400" />
                    <span>Company Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      onSwitchUser();
                    }}
                    className="w-full text-left px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800 flex items-center gap-2 font-medium"
                  >
                    <Shield className="w-3.5 h-3.5 text-navy-700 dark:text-slate-300" />
                    <span>
                      {currentUser.role === 'super_admin'
                        ? 'Account & Team Access'
                        : 'Account & Password'}
                    </span>
                  </button>
                </div>

                <div className="border-t border-slate-100 dark:border-navy-800 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      if (onSignOut) {
                        onSignOut();
                      } else {
                        onSwitchUser();
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 font-medium"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
