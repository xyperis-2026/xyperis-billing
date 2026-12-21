import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  FilePlus2,
  FileCheck2,
  Users,
  Building2,
  ReceiptText,
  Database,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  LogOut,
  X,
  Package,
} from 'lucide-react';
import { User, CompanyProfile } from '../types';

export type ActiveTab =
  | 'dashboard'
  | 'packages'
  | 'invoices'
  | 'quotations'
  | 'clients'
  | 'gst'
  | 'company'
  | 'architecture';

interface SidebarProps {
  activeTab: ActiveTab;
  invoiceViewMode?: 'list' | 'create';
  setActiveTab: (tab: ActiveTab) => void;
  onOpenCreateInvoice: () => void;
  onOpenInvoiceHistory: () => void;
  currentUser: User;
  company: CompanyProfile;
  isDark: boolean;
  toggleTheme: () => void;
  onLogout: () => void;
  pendingInvoicesCount: number;
  activeClientsCount: number;
  packagesCount?: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  invoiceViewMode = 'list',
  setActiveTab,
  onOpenCreateInvoice,
  onOpenInvoiceHistory,
  currentUser,
  company,
  isDark,
  toggleTheme,
  onLogout,
  pendingInvoicesCount,
  activeClientsCount,
  packagesCount = 0,
  mobileOpen,
  onCloseMobile,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const brandName = company.name?.trim() || 'XYPERIS INVOICE';
  const brandTagline = company.tagline?.trim() || 'Innovate. Integrate. Ascend.';

  interface NavItem {
    key: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    isActive: boolean;
    onClick: () => void;
    badge?: string;
    badgeVariant?: 'warning' | 'default';
  }

  const primaryItems: NavItem[] = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      isActive: activeTab === 'dashboard',
      onClick: () => setActiveTab('dashboard'),
    },
    {
      key: 'create-invoice',
      label: 'Create Invoice',
      icon: FilePlus2,
      isActive: activeTab === 'invoices' && invoiceViewMode === 'create',
      onClick: onOpenCreateInvoice,
    },
    {
      key: 'invoices-history',
      label: 'Invoice History',
      icon: FileText,
      isActive: activeTab === 'invoices' && invoiceViewMode === 'list',
      onClick: onOpenInvoiceHistory,
      badge: pendingInvoicesCount > 0 ? `${pendingInvoicesCount}` : undefined,
      badgeVariant: 'warning',
    },
    {
      key: 'clients',
      label: 'Client Details',
      icon: Users,
      isActive: activeTab === 'clients',
      onClick: () => setActiveTab('clients'),
      badge: activeClientsCount > 0 ? `${activeClientsCount}` : undefined,
    },
    {
      key: 'company',
      label: 'Company Settings',
      icon: Building2,
      isActive: activeTab === 'company',
      onClick: () => setActiveTab('company'),
    },
  ];

  const secondaryItems: NavItem[] = [
    {
      key: 'quotations',
      label: 'Quotations',
      icon: FileCheck2,
      isActive: activeTab === 'quotations',
      onClick: () => setActiveTab('quotations'),
    },
    {
      key: 'packages',
      label: 'Service Packages',
      icon: Package,
      isActive: activeTab === 'packages',
      onClick: () => setActiveTab('packages'),
      badge: packagesCount > 0 ? `${packagesCount}` : undefined,
    },
    {
      key: 'gst',
      label: 'GST Reports',
      icon: ReceiptText,
      isActive: activeTab === 'gst',
      onClick: () => setActiveTab('gst'),
    },
  ];

  if (currentUser.role === 'super_admin') {
    secondaryItems.push({
      key: 'architecture',
      label: 'System Schemas',
      icon: Database,
      isActive: activeTab === 'architecture',
      onClick: () => setActiveTab('architecture'),
    });
  }

  const renderNavButton = (item: NavItem, isMobileView: boolean) => {
    const Icon = item.icon;
    const isIconOnly = collapsed && !isMobileView;

    return (
      <button
        key={item.key}
        type="button"
        onClick={() => {
          item.onClick();
          onCloseMobile();
        }}
        title={isIconOnly ? item.label : undefined}
        className={`w-full flex items-center ${
          isIconOnly ? 'justify-center px-0' : 'justify-between px-3'
        } py-2.5 rounded-lg text-xs font-medium transition-all duration-150 text-left relative ${
          item.isActive
            ? 'bg-gold-500/15 text-gold-300 border border-gold-500/35 font-semibold'
            : 'text-slate-200/85 hover:bg-navy-800 hover:text-white border border-transparent'
        }`}
      >
        {item.isActive && !isIconOnly && (
          <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-gold-500" />
        )}
        <div className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 transition-colors ${
              item.isActive ? 'text-gold-400' : 'text-slate-400'
            }`}
          />
          {(!collapsed || isMobileView) && <span className="truncate">{item.label}</span>}
        </div>

        {(!collapsed || isMobileView) && item.badge && (
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
              item.badgeVariant === 'warning'
                ? 'bg-gold-500/20 text-gold-300 border border-gold-500/30'
                : 'bg-navy-800 text-slate-300 border border-navy-700'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  const sidebarContent = (isMobileView: boolean) => (
    <div className="flex flex-col h-full bg-navy-900 text-slate-200">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-navy-700/70 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          {company.logoUrl ? (
            <img
              src={company.logoUrl}
              alt={brandName}
              className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 border border-gold-500/40 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-navy-800 border border-gold-500/50 flex items-center justify-center font-bold text-gold-400 text-sm shadow-sm shrink-0">
              {brandName.charAt(0).toUpperCase()}
            </div>
          )}
          {(!collapsed || isMobileView) && (
            <div className="min-w-0">
              <h1 className="text-[11px] font-bold tracking-wide text-white truncate uppercase">
                {brandName}
              </h1>
              <p className="text-[10px] text-gold-400/90 truncate">{brandTagline}</p>
            </div>
          )}
        </div>

        {isMobileView ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-navy-800 transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:block text-slate-300 hover:text-gold-400 p-1 rounded-md hover:bg-navy-800 transition-colors"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation List */}
      <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
        <div className="space-y-1">
          {(!collapsed || isMobileView) && (
            <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-widest text-gold-400/75 uppercase">
              Billing Suite
            </div>
          )}
          {primaryItems.map((item) => renderNavButton(item, isMobileView))}
        </div>

        <div className="space-y-1 pt-2 border-t border-navy-800">
          {(!collapsed || isMobileView) && (
            <div className="px-3 pt-1 pb-1 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
              More Tools
            </div>
          )}
          {secondaryItems.map((item) => renderNavButton(item, isMobileView))}
        </div>
      </nav>

      {/* Footer Profile & Utilities */}
      <div className="p-3 border-t border-navy-700/70 space-y-2 shrink-0 bg-navy-950/40">
        <div className="flex items-center justify-between px-1.5 py-1">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2 text-xs text-slate-300 hover:text-gold-400 transition-colors"
            title="Toggle Light / Dark mode"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-gold-400" /> : <Moon className="w-3.5 h-3.5" />}
            {(!collapsed || isMobileView) && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>
          {(!collapsed || isMobileView) && (
            <span className="text-[10px] text-slate-400 font-mono">
              {company.gstin ? `GST ${company.stateCode}` : 'Ready'}
            </span>
          )}
        </div>

        {/* User Card */}
        <div
          className={`bg-navy-800/80 border border-navy-700/80 rounded-lg p-2 flex items-center ${
            collapsed && !isMobileView ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-gold-500/20 border border-gold-500/40 flex items-center justify-center text-xs font-bold text-gold-300 shrink-0">
              {(currentUser.name || 'U').charAt(0).toUpperCase()}
            </div>
            {(!collapsed || isMobileView) && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">{currentUser.name}</p>
                <p className="text-[10px] text-slate-400 capitalize truncate">
                  {currentUser.role.replace('_', ' ')}
                </p>
              </div>
            )}
          </div>
          {(!collapsed || isMobileView) && (
            <button
              type="button"
              onClick={() => {
                onLogout();
                onCloseMobile();
              }}
              title="Sign out"
              className="text-slate-300 hover:text-rose-400 p-1 rounded transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-navy-950/70 backdrop-blur-xs lg:hidden transition-opacity no-print"
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform transition-transform duration-300 ease-in-out lg:hidden shadow-2xl no-print ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent(true)}
      </aside>

      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-navy-800 transition-all duration-300 select-none z-30 no-print ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>
    </>
  );
};
