import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileText,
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
  setActiveTab: (tab: ActiveTab) => void;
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
  setActiveTab,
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

  const allNavItems = [
    {
      id: 'dashboard' as ActiveTab,
      label: 'Dashboard',
      icon: LayoutDashboard,
      roles: ['super_admin', 'finance_manager', 'sales_executive'],
    },
    {
      id: 'clients' as ActiveTab,
      label: 'Clients (CRM)',
      icon: Users,
      badge: activeClientsCount > 0 ? `${activeClientsCount}` : undefined,
      roles: ['super_admin', 'finance_manager', 'sales_executive'],
    },
    {
      id: 'packages' as ActiveTab,
      label: 'Packages',
      icon: Package,
      badge: packagesCount > 0 ? `${packagesCount}` : undefined,
      roles: ['super_admin', 'finance_manager', 'sales_executive'],
    },
    {
      id: 'quotations' as ActiveTab,
      label: 'Quotations',
      icon: FileCheck2,
      roles: ['super_admin', 'finance_manager', 'sales_executive'],
    },
    {
      id: 'invoices' as ActiveTab,
      label: 'Invoices',
      icon: FileText,
      badge: pendingInvoicesCount > 0 ? `${pendingInvoicesCount}` : undefined,
      badgeVariant: 'warning',
      roles: ['super_admin', 'finance_manager'],
    },
    {
      id: 'gst' as ActiveTab,
      label: 'GST Reports',
      icon: ReceiptText,
      roles: ['super_admin', 'finance_manager'],
    },
    {
      id: 'company' as ActiveTab,
      label: 'Settings & Profile',
      icon: Building2,
      roles: ['super_admin'],
    },
    {
      id: 'architecture' as ActiveTab,
      label: 'System Schemas',
      icon: Database,
      roles: ['super_admin'],
    },
  ];

  const navItems = allNavItems.filter((item) => item.roles.includes(currentUser.role));

  const handleNavClick = (id: ActiveTab) => {
    setActiveTab(id);
    onCloseMobile();
  };

  const sidebarContent = (isMobileView: boolean) => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-300">
      {/* Brand Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white text-base shadow-sm shrink-0">
            {company.name ? company.name.charAt(0) : 'X'}
          </div>
          {(!collapsed || isMobileView) && (
            <div className="min-w-0">
              <h1 className="text-xs font-bold tracking-tight text-white truncate">
                {company.name || 'Xyperis Billing Software'}
              </h1>
              <p className="text-[11px] text-slate-400 font-mono truncate">
                GST: {company.gstin || '29AAACX1234F1Z8'}
              </p>
            </div>
          )}
        </div>

        {isMobileView ? (
          <button
            onClick={onCloseMobile}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
            title="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden lg:block text-slate-400 hover:text-white p-1 rounded-md hover:bg-slate-800 transition-colors"
            title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* Navigation List */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {(!collapsed || isMobileView) && (
          <div className="px-3 pt-2 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
            Platform Menu
          </div>
        )}

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isIconOnly = collapsed && !isMobileView;

          return (
            <button
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              title={isIconOnly ? item.label : undefined}
              className={`w-full flex items-center ${
                isIconOnly ? 'justify-center px-0' : 'justify-between px-3'
              } py-2.5 rounded-lg text-xs font-medium transition-all duration-150 text-left ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs font-semibold'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 transition-colors ${
                    isActive ? 'text-white' : 'text-slate-400'
                  }`}
                />
                {(!collapsed || isMobileView) && <span className="truncate">{item.label}</span>}
              </div>

              {(!collapsed || isMobileView) && item.badge && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                    item.badgeVariant === 'warning'
                      ? isActive
                        ? 'bg-blue-700 text-amber-200'
                        : 'bg-amber-950/80 text-amber-300 border border-amber-800/50'
                      : isActive
                      ? 'bg-blue-700 text-blue-100'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer Profile & Utilities */}
      <div className="p-3 border-t border-slate-800/80 space-y-2 shrink-0">
        <div className="flex items-center justify-between px-1.5 py-1">
          <button
            onClick={toggleTheme}
            className="flex items-center gap-2 text-xs text-slate-400 hover:text-slate-200 transition-colors"
            title="Toggle Light / Dark mode"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
            {(!collapsed || isMobileView) && <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>
          {(!collapsed || isMobileView) && (
            <span className="text-[10px] text-slate-400 font-mono">v2.4.0</span>
          )}
        </div>

        {/* User Card */}
        <div
          className={`bg-slate-800/60 border border-slate-700/40 rounded-lg p-2 flex items-center ${
            collapsed && !isMobileView ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-xs font-bold text-blue-300 shrink-0">
              {currentUser.name.charAt(0)}
            </div>
            {(!collapsed || isMobileView) && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-200 truncate">{currentUser.name}</p>
                <p className="text-[10px] text-slate-400 capitalize truncate">
                  {currentUser.role.replace('_', ' ')}
                </p>
              </div>
            )}
          </div>
          {(!collapsed || isMobileView) && (
            <button
              onClick={() => {
                onLogout();
                onCloseMobile();
              }}
              title="Sign out"
              className="text-slate-400 hover:text-rose-400 p-1 rounded transition-colors"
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
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
        />
      )}

      {/* Mobile Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform transition-transform duration-300 ease-in-out lg:hidden shadow-2xl ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent(true)}
      </aside>

      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-800/80 transition-all duration-300 select-none z-30 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>
    </>
  );
};
