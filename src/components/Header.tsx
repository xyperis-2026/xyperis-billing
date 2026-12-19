import React, { useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  ChevronDown,
  Plus,
  Shield,
  Building,
  LogOut,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { User, CompanyProfile } from '../types';

interface HeaderProps {
  currentTab: string;
  onNewInvoice: () => void;
  onNewQuote: () => void;
  onNewClient: () => void;
  onNewPackage?: () => void;
  currentUser: User;
  onSwitchUser: () => void;
  onSignOut?: () => void;
  onNavigateTab: (tab: any) => void;
  company: CompanyProfile;
  onOpenMobileSidebar?: () => void;
}

const TAB_BREADCRUMBS: Record<string, { crumb: string; desc: string }> = {
  dashboard: { crumb: 'Overview', desc: 'B2B Revenue Analytics & GST Outward Liability' },
  clients: { crumb: 'Clients (CRM)', desc: 'Directory, State Codes & Project Histories' },
  packages: { crumb: 'Packages', desc: 'Document-Imported Service Packages & Rate Cards' },
  quotations: { crumb: 'Quotations', desc: 'Estimates & Commercial Proposals' },
  invoices: { crumb: 'Invoices', desc: 'Tax Invoices with Dynamic GST Split & UPI QR' },
  gst: { crumb: 'GST Compliance', desc: 'GSTR-1 & GSTR-3B Official Filing Formats' },
  company: { crumb: 'Settings', desc: 'Company Identity, Bank Account & Terms' },
  architecture: { crumb: 'System Architecture', desc: 'PostgreSQL DDL & Drizzle Schema Explorer' },
};

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onNewInvoice,
  onNewQuote,
  onNewClient,
  onNewPackage,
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

  const meta = TAB_BREADCRUMBS[currentTab] || { crumb: 'Dashboard', desc: 'Enterprise IT Billing' };

  const notifications = [
    {
      id: 1,
      type: 'warning',
      title: 'Payment Overdue Alert',
      message: 'INV-2026-003 (QuantEdge Analytics) is past due date.',
      time: '2 hours ago',
    },
    {
      id: 2,
      type: 'success',
      title: 'Settlement Confirmed',
      message: '₹4,13,000 received via NEFT from ZetaFin Payments.',
      time: 'Yesterday',
    },
    {
      id: 3,
      type: 'info',
      title: 'GSTR-1 Return Due',
      message: 'Monthly outward filing cycle ends on the 11th.',
      time: '2 days ago',
    },
  ];

  return (
    <header className="h-16 px-3 sm:px-6 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-4 shrink-0 transition-colors z-20">
      {/* Zone 1: Mobile Hamburger & Breadcrumbs & Page Context */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        {onOpenMobileSidebar && (
          <button
            onClick={onOpenMobileSidebar}
            className="lg:hidden p-2 -ml-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Open Menu"
            aria-label="Open Navigation Drawer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="hidden sm:inline font-medium text-slate-900 dark:text-slate-100 truncate max-w-[160px] md:max-w-[200px]">{company.name}</span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600">/</span>
          <span className="text-slate-700 dark:text-slate-200 font-semibold truncate">{meta.crumb}</span>
        </div>
      </div>

      {/* Zone 2: Global Search Input */}
      <div className="hidden md:flex items-center relative w-72 lg:w-96">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={globalSearch}
          onChange={(e) => setGlobalSearch(e.target.value)}
          placeholder="Search invoices, clients, GSTIN, SAC codes..."
          className="w-full pl-9 pr-8 py-1.5 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900 transition-all"
        />
        <kbd className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 bg-slate-200/60 dark:bg-slate-700/60 px-1.5 py-0.5 rounded">
          ⌘K
        </kbd>
      </div>

      {/* Zone 3: Actions & Notifications & Profile Dropdown */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Create Button with Dropdown */}
        <div className="relative">
          <button
            onClick={() => setCreateMenuOpen(!createMenuOpen)}
            className="flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden min-[380px]:inline">Create</span>
            <ChevronDown className="w-3 h-3 opacity-80" />
          </button>

          {createMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setCreateMenuOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-40">
                <button
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewInvoice();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  New Tax Invoice
                </button>
                <button
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewQuote();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  New Quotation
                </button>
                <button
                  onClick={() => {
                    setCreateMenuOpen(false);
                    onNewClient();
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 font-medium transition-colors"
                >
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  New Client Profile
                </button>
                {onNewPackage && (
                  <button
                    onClick={() => {
                      setCreateMenuOpen(false);
                      onNewPackage();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2.5 font-medium transition-colors"
                  >
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    Import Package Doc
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Notifications Icon & Popover */}
        <div className="relative">
          <button
            onClick={() => setNotificationOpen(!notificationOpen)}
            className="p-2 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-blue-600 ring-2 ring-white dark:ring-slate-900" />
          </button>

          {notificationOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setNotificationOpen(false)}
              />
              <div className="fixed inset-x-3 top-16 sm:inset-x-auto sm:top-auto sm:absolute sm:right-0 sm:mt-2 sm:w-80 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden z-40">
                <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Notifications
                  </span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium cursor-pointer hover:underline">
                    Mark all read
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-start gap-2.5">
                        {n.type === 'warning' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        ) : n.type === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                            {n.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {n.message}
                          </p>
                          <span className="text-[10px] text-slate-400 font-mono mt-1 block">
                            {n.time}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* User Profile Avatar Dropdown */}
        <div className="relative">
          <button
            onClick={() => setProfileOpen(!profileOpen)}
            className="flex items-center gap-2 p-1 pl-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-slate-900 dark:bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs">
              {currentUser.name.charAt(0)}
            </div>
            <div className="hidden lg:block text-left">
              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-tight">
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
              <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-slate-200 dark:border-slate-800 py-1.5 z-40 text-xs">
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono truncate">{currentUser.email}</p>
                </div>

                <div className="py-1">
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      onSwitchUser();
                    }}
                    className="w-full text-left px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-medium"
                  >
                    <Shield className="w-3.5 h-3.5 text-blue-600" />
                    <span>
                      {currentUser.role === 'super_admin'
                        ? 'Account & Team Access'
                        : 'Account & Password'}
                    </span>
                  </button>
                  {currentUser.role === 'super_admin' && (
                    <button
                      onClick={() => {
                        setProfileOpen(false);
                        onNavigateTab('company');
                      }}
                      className="w-full text-left px-3.5 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 font-medium"
                    >
                      <Building className="w-3.5 h-3.5 text-slate-500" />
                      <span>Company & Banking Profile</span>
                    </button>
                  )}
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                  <button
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
