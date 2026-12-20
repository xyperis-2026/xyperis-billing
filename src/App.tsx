/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { Header } from './components/Header';
import { AuthGate, AuthModal } from './components/Auth/AuthModal';

const loadDashboard = () => import('./components/Dashboard').then((m) => ({ default: m.Dashboard }));
const Dashboard = lazy(loadDashboard);
const ClientManagement = lazy(() =>
  import('./components/Clients/ClientManagement').then((m) => ({ default: m.ClientManagement }))
);
const InvoiceManagement = lazy(() =>
  import('./components/Invoices/InvoiceManagement').then((m) => ({ default: m.InvoiceManagement }))
);
const QuotationManagement = lazy(() =>
  import('./components/Quotations/QuotationManagement').then((m) => ({ default: m.QuotationManagement }))
);
const GstCompliance = lazy(() =>
  import('./components/GstCompliance/GstCompliance').then((m) => ({ default: m.GstCompliance }))
);
const CompanyProfilePage = lazy(() =>
  import('./components/CompanyProfile/CompanyProfilePage').then((m) => ({ default: m.CompanyProfilePage }))
);
const ArchitectureViewer = lazy(() =>
  import('./components/Architecture/ArchitectureViewer').then((m) => ({ default: m.ArchitectureViewer }))
);
const PackageManagement = lazy(() =>
  import('./components/Packages/PackageManagement').then((m) => ({ default: m.PackageManagement }))
);

import { CompanyProfile, Client, Invoice, Quotation, User, ServicePackage } from './types';
import { StorageService } from './services/storage';
import { downloadFile } from './services/gstExport';
import { logoutSession, setUnauthorizedHandler, subscribeToAuthState } from './services/authClient';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = 'Something went wrong while loading this view.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error;
      }
    } catch {
      if (error.message) message = error.message;
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3 shadow-sm">
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              Unable to complete request
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 rounded-lg"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const TabLoadingFallback = () => (
  <div className="w-full py-16 flex flex-col items-center justify-center gap-2.5 text-slate-400">
    <div className="w-6 h-6 border-2 border-slate-300 dark:border-slate-700 border-t-blue-600 rounded-full animate-spin" />
    <span className="text-xs font-medium">Loading view...</span>
  </div>
);

const ALLOWED_TABS_BY_ROLE: Record<User['role'], ActiveTab[]> = {
  super_admin: [
    'dashboard',
    'clients',
    'packages',
    'quotations',
    'invoices',
    'gst',
    'company',
    'architecture',
  ],
  finance_manager: ['dashboard', 'clients', 'packages', 'quotations', 'invoices', 'gst'],
  sales_executive: ['dashboard', 'clients', 'packages', 'quotations'],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // Core Data State
  const [company, setCompany] = useState<CompanyProfile>(() => StorageService.getCompanyProfile());
  const [clients, setClients] = useState<Client[]>(() => StorageService.getClients());
  const [invoices, setInvoices] = useState<Invoice[]>(() => StorageService.getInvoices());
  const [quotations, setQuotations] = useState<Quotation[]>(() => StorageService.getQuotations());
  const [packages, setPackages] = useState<ServicePackage[]>(() => StorageService.getPackages());
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Inter-module pre-fill state
  const [prefillClientForInvoice, setPrefillClientForInvoice] = useState<Client | null>(null);
  const [prefillClientForQuote, setPrefillClientForQuote] = useState<Client | null>(null);
  const [prefillPackageForInvoice, setPrefillPackageForInvoice] = useState<ServicePackage | null>(null);
  const [prefillPackageForQuote, setPrefillPackageForQuote] = useState<ServicePackage | null>(null);

  // Account & Team Authorization modal
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // Sync Firebase Auth state and clear stale local user cache
  useEffect(() => {
    try {
      localStorage.removeItem('xyperis_current_user');
    } catch {
      // ignore storage errors
    }
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      setIsAuthModalOpen(false);
    });
    const unsubscribe = subscribeToAuthState((user) => {
      setCurrentUser(user);
    });
    return () => {
      setUnauthorizedHandler(null);
      unsubscribe();
    };
  }, []);

  // Prefetch Dashboard chunk silently on idle so post-login render is instant
  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (win.requestIdleCallback) {
      const id = win.requestIdleCallback(() => void loadDashboard(), { timeout: 1500 });
      return () => win.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(() => void loadDashboard(), 200);
    return () => window.clearTimeout(timer);
  }, []);

  // Redirect user away from tabs not permitted for their role
  useEffect(() => {
    if (!currentUser) return;
    const allowed = ALLOWED_TABS_BY_ROLE[currentUser.role] || ['dashboard'];
    if (!allowed.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab]);

  const handleSignOut = async () => {
    await logoutSession();
    setIsAuthModalOpen(false);
    setActiveTab('dashboard');
    setCurrentUser(null);
  };

  // Synchronize Dark Theme class with <html>
  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  const toggleTheme = () => {
    setIsDark((prev) => !prev);
  };

  // State update helpers with localStorage persistence
  const handleSaveCompany = (updated: CompanyProfile) => {
    setCompany(updated);
    StorageService.saveCompanyProfile(updated);
  };

  const handleSaveClient = (updatedClient: Client) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === updatedClient.id);
      const next = exists
        ? prev.map((c) => (c.id === updatedClient.id ? updatedClient : c))
        : [updatedClient, ...prev];
      StorageService.saveClients(next);
      return next;
    });
  };

  const handleDeleteClient = (clientId: string) => {
    setClients((prev) => {
      const next = prev.filter((c) => c.id !== clientId);
      StorageService.saveClients(next);
      return next;
    });
  };

  const handleSaveInvoice = (updatedInvoice: Invoice) => {
    setInvoices((prev) => {
      const exists = prev.some((i) => i.id === updatedInvoice.id);
      const next = exists
        ? prev.map((i) => (i.id === updatedInvoice.id ? updatedInvoice : i))
        : [updatedInvoice, ...prev];
      StorageService.saveInvoices(next);
      return next;
    });
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    setInvoices((prev) => {
      const next = prev.filter((i) => i.id !== invoiceId);
      StorageService.saveInvoices(next);
      return next;
    });
  };

  const handleSaveQuotation = (updatedQuote: Quotation) => {
    setQuotations((prev) => {
      const exists = prev.some((q) => q.id === updatedQuote.id);
      const next = exists
        ? prev.map((q) => (q.id === updatedQuote.id ? updatedQuote : q))
        : [updatedQuote, ...prev];
      StorageService.saveQuotations(next);
      return next;
    });
  };

  const handleDeleteQuotation = (quoteId: string) => {
    setQuotations((prev) => {
      const next = prev.filter((q) => q.id !== quoteId);
      StorageService.saveQuotations(next);
      return next;
    });
  };

  const handleSavePackage = (updatedPackage: ServicePackage) => {
    setPackages((prev) => {
      const exists = prev.some((p) => p.id === updatedPackage.id);
      const next = exists
        ? prev.map((p) => (p.id === updatedPackage.id ? updatedPackage : p))
        : [updatedPackage, ...prev];
      StorageService.savePackages(next);
      return next;
    });
  };

  const handleSavePackagesBatch = (newPackages: ServicePackage[]) => {
    setPackages((prev) => {
      const next = [...newPackages, ...prev];
      StorageService.savePackages(next);
      return next;
    });
  };

  const handleDeletePackage = (packageId: string) => {
    setPackages((prev) => {
      const next = prev.filter((p) => p.id !== packageId);
      StorageService.savePackages(next);
      return next;
    });
  };

  // Convert Quote to Invoice
  const handleConvertQuoteToInvoice = (quote: Quotation) => {
    const client = clients.find((c) => c.id === quote.clientId);
    const clientStateCode = client ? client.stateCode : company.stateCode;
    const isIntra = clientStateCode.trim() === company.stateCode.trim();

    const newInvoice: Invoice = {
      id: `inv_${Date.now()}`,
      invoiceNumber: `${company.invoicePrefix || 'INV-2026-'}${String(invoices.length + 1).padStart(3, '0')}`,
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      clientId: quote.clientId,
      clientName: quote.clientName,
      clientGstin: client?.gstin || '',
      clientAddress: client?.billingAddress || '',
      clientCity: client?.city || '',
      clientState: client?.state || company.state,
      clientStateCode,
      placeOfSupply: `${clientStateCode}-${client?.state || company.state}`,
      isGstInvoice: quote.isGstQuote,
      supplyType: !quote.isGstQuote ? 'non-gst' : isIntra ? 'intra-state' : 'inter-state',
      reverseCharge: false,
      items: quote.items,
      subtotal: quote.subtotal,
      totalDiscount: 0,
      taxableAmount: quote.taxableAmount,
      cgstTotal: isIntra && quote.isGstQuote ? quote.totalTax / 2 : 0,
      sgstTotal: isIntra && quote.isGstQuote ? quote.totalTax / 2 : 0,
      igstTotal: !isIntra && quote.isGstQuote ? quote.totalTax : 0,
      totalTax: quote.totalTax,
      grandTotal: quote.grandTotal,
      amountInWords: '',
      status: 'pending',
      payments: [],
      notes: `Converted from Quotation ${quote.quotationNumber}. ${quote.notes || ''}`,
      termsAndConditions: quote.termsAndConditions || company.defaultTerms,
      createdAt: new Date().toISOString(),
    };

    // Update quote status to converted
    const updatedQuote: Quotation = {
      ...quote,
      status: 'converted',
      convertedInvoiceId: newInvoice.id,
    };
    handleSaveQuotation(updatedQuote);

    // Add invoice and redirect
    handleSaveInvoice(newInvoice);
    setActiveTab('invoices');
  };

  // Cross-module navigations
  const handleCreateInvoiceForClient = (client: Client) => {
    setPrefillClientForInvoice(client);
    setActiveTab('invoices');
  };

  const handleCreateQuoteForClient = (client: Client) => {
    setPrefillClientForQuote(client);
    setActiveTab('quotations');
  };

  const handleCreateQuoteFromPackage = (pkg: ServicePackage) => {
    setPrefillPackageForQuote(pkg);
    setActiveTab('quotations');
  };

  const handleCreateInvoiceFromPackage = (pkg: ServicePackage) => {
    setPrefillPackageForInvoice(pkg);
    setActiveTab('invoices');
  };

  // Database Backup & Reset
  const handleExportBackup = () => {
    const backupJson = StorageService.exportDatabaseBackup();
    downloadFile(backupJson, `Xyperis_Billing_Backup_${new Date().toISOString().split('T')[0]}.json`, 'application/json');
  };

  const handleImportBackup = (jsonStr: string) => {
    const ok = StorageService.importDatabaseBackup(jsonStr);
    if (ok) {
      setCompany(StorageService.getCompanyProfile());
      setClients(StorageService.getClients());
      setInvoices(StorageService.getInvoices());
      setQuotations(StorageService.getQuotations());
      setPackages(StorageService.getPackages());
    }
    return ok;
  };

  const handleResetDemoData = () => {
    StorageService.resetToDefault();
    setCompany(StorageService.getCompanyProfile());
    setClients(StorageService.getClients());
    setInvoices(StorageService.getInvoices());
    setQuotations(StorageService.getQuotations());
    setPackages(StorageService.getPackages());
  };

  // Pending count for sidebar badge
  const pendingInvoicesCount = useMemo(
    () => invoices.filter((i) => i.status === 'pending' || i.status === 'overdue').length,
    [invoices]
  );
  const activeClientsCount = useMemo(
    () => clients.filter((c) => c.status === 'active').length,
    [clients]
  );

  // Enforce login authorization gate when not authenticated
  if (!currentUser) {
    return (
      <AppErrorBoundary>
        <AuthGate
          companyName={company.name || 'Xyperis Pvt. Ltd.'}
          onAuthenticated={(usr) => {
            setCurrentUser(usr);
            setActiveTab('dashboard');
          }}
        />
      </AppErrorBoundary>
    );
  }

  const allowedTabs = ALLOWED_TABS_BY_ROLE[currentUser.role] || ['dashboard'];
  const canAccess = (tab: ActiveTab) => allowedTabs.includes(tab);

  return (
    <AppErrorBoundary>
    <div className="flex h-dvh w-full overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
      {/* Primary Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        company={company}
        isDark={isDark}
        toggleTheme={toggleTheme}
        onLogout={() => void handleSignOut()}
        pendingInvoicesCount={pendingInvoicesCount}
        activeClientsCount={activeClientsCount}
        packagesCount={packages.length}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header
          currentTab={activeTab}
          onNewInvoice={() => {
            setPrefillClientForInvoice(null);
            setPrefillPackageForInvoice(null);
            setActiveTab('invoices');
          }}
          onNewQuote={() => {
            setPrefillClientForQuote(null);
            setPrefillPackageForQuote(null);
            setActiveTab('quotations');
          }}
          onNewClient={() => setActiveTab('clients')}
          onNewPackage={() => setActiveTab('packages')}
          currentUser={currentUser}
          onSwitchUser={() => setIsAuthModalOpen(true)}
          onSignOut={() => void handleSignOut()}
          onNavigateTab={(tab) => setActiveTab(tab)}
          company={company}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-8">
          <div className="max-w-[1440px] mx-auto w-full min-w-0">
            <Suspense fallback={<TabLoadingFallback />}>
              {activeTab === 'dashboard' && (
                <Dashboard
                  invoices={invoices}
                  clients={clients}
                  quotations={quotations}
                  company={company}
                  currentUser={currentUser}
                  onNavigate={(tab) => setActiveTab(tab)}
                  onNewInvoice={() => setActiveTab('invoices')}
                  onNewQuote={() => setActiveTab('quotations')}
                />
              )}

              {activeTab === 'packages' && (
                <PackageManagement
                  packages={packages}
                  onSavePackage={handleSavePackage}
                  onSavePackagesBatch={handleSavePackagesBatch}
                  onDeletePackage={handleDeletePackage}
                  onCreateQuoteFromPackage={handleCreateQuoteFromPackage}
                  onCreateInvoiceFromPackage={handleCreateInvoiceFromPackage}
                />
              )}

              {activeTab === 'invoices' && canAccess('invoices') && (
                <InvoiceManagement
                  invoices={invoices}
                  clients={clients}
                  company={company}
                  packages={packages}
                  onSaveInvoice={handleSaveInvoice}
                  onDeleteInvoice={handleDeleteInvoice}
                  onSaveClient={handleSaveClient}
                  initialCreateClient={prefillClientForInvoice}
                  onClearInitialClient={() => setPrefillClientForInvoice(null)}
                  initialCreatePackage={prefillPackageForInvoice}
                  onClearInitialPackage={() => setPrefillPackageForInvoice(null)}
                />
              )}

              {activeTab === 'quotations' && canAccess('quotations') && (
                <QuotationManagement
                  quotations={quotations}
                  clients={clients}
                  company={company}
                  packages={packages}
                  onSaveQuotation={handleSaveQuotation}
                  onDeleteQuotation={handleDeleteQuotation}
                  onSaveClient={handleSaveClient}
                  onConvertQuoteToInvoice={handleConvertQuoteToInvoice}
                  initialCreateClient={prefillClientForQuote}
                  onClearInitialClient={() => setPrefillClientForQuote(null)}
                  initialCreatePackage={prefillPackageForQuote}
                  onClearInitialPackage={() => setPrefillPackageForQuote(null)}
                />
              )}

              {activeTab === 'clients' && canAccess('clients') && (
                <ClientManagement
                  clients={clients}
                  invoices={invoices}
                  quotations={quotations}
                  onSaveClient={handleSaveClient}
                  onDeleteClient={handleDeleteClient}
                  onCreateInvoiceForClient={handleCreateInvoiceForClient}
                  onCreateQuoteForClient={handleCreateQuoteForClient}
                />
              )}

              {activeTab === 'gst' && canAccess('gst') && (
                <GstCompliance
                  invoices={invoices}
                  company={company}
                />
              )}

              {activeTab === 'company' && canAccess('company') && (
                <CompanyProfilePage
                  company={company}
                  onSaveProfile={handleSaveCompany}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onResetDemoData={handleResetDemoData}
                />
              )}

              {activeTab === 'architecture' && canAccess('architecture') && (
                <ArchitectureViewer />
              )}
            </Suspense>
          </div>
        </main>
      </div>

      {/* Account & Team Authorization Modal */}
      {isAuthModalOpen && (
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          currentUser={currentUser}
          onSignOut={() => void handleSignOut()}
        />
      )}
    </div>
    </AppErrorBoundary>
  );
}
