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
import { StorageService, createDefaultCompanyProfileForUser } from './services/storage';
import { downloadFile } from './services/gstExport';
import {
  convertNumberToIndianWords,
  deriveInvoiceStatus,
  generateNextInvoiceNumber,
} from './services/gstCalculator';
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
        <div className="min-h-dvh w-full bg-slate-50 dark:bg-navy-950 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-2xl p-6 text-center space-y-3 shadow-sm">
            <h1 className="text-base font-bold text-navy-900 dark:text-white">
              Unable to complete request
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 rounded-lg"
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
    <div className="w-6 h-6 border-2 border-slate-300 dark:border-navy-700 border-t-gold-500 rounded-full animate-spin" />
    <span className="text-xs font-medium">Loading view...</span>
  </div>
);

// Every authenticated user can manage their own invoices, clients, quotations, packages, GST reports, and company settings.
// Only System Schemas (architecture) remains restricted to super_admin.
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
  finance_manager: ['dashboard', 'clients', 'packages', 'quotations', 'invoices', 'gst', 'company'],
  sales_executive: ['dashboard', 'clients', 'packages', 'quotations', 'invoices', 'gst', 'company'],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [invoiceViewMode, setInvoiceViewMode] = useState<'list' | 'create'>('list');
  const [invoiceSearchSeed, setInvoiceSearchSeed] = useState<string>('');
  const [isDark, setIsDark] = useState<boolean>(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  // Core Data State — strictly scoped per authenticated user, empty arrays by default
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [company, setCompany] = useState<CompanyProfile>(() => createDefaultCompanyProfileForUser(null));
  const [clients, setClients] = useState<Client[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);

  // Inter-module pre-fill state
  const [prefillClientForInvoice, setPrefillClientForInvoice] = useState<Client | null>(null);
  const [prefillClientForQuote, setPrefillClientForQuote] = useState<Client | null>(null);
  const [prefillPackageForInvoice, setPrefillPackageForInvoice] = useState<ServicePackage | null>(null);
  const [prefillPackageForQuote, setPrefillPackageForQuote] = useState<ServicePackage | null>(null);

  // Account & Team Authorization modal
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);

  // Sync Firebase Auth state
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

  // Load strictly user-scoped workspace records whenever user changes
  useEffect(() => {
    if (!currentUser) {
      setCompany(createDefaultCompanyProfileForUser(null));
      setClients([]);
      setInvoices([]);
      setQuotations([]);
      setPackages([]);
      return;
    }
    setCompany(StorageService.getCompanyProfile(currentUser));
    setClients(StorageService.getClients(currentUser.id));
    setInvoices(StorageService.getInvoices(currentUser.id));
    setQuotations(StorageService.getQuotations(currentUser.id));
    setPackages(StorageService.getPackages(currentUser.id));
  }, [currentUser?.id, currentUser?.email]);

  // Prefetch Dashboard chunk silently on idle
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

  // Redirect away only from truly restricted tabs (e.g. architecture for non-admins)
  useEffect(() => {
    if (!currentUser) return;
    const allowed = ALLOWED_TABS_BY_ROLE[currentUser.role] || ALLOWED_TABS_BY_ROLE.sales_executive;
    if (!allowed.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [currentUser, activeTab]);

  const handleSignOut = async () => {
    await logoutSession();
    setIsAuthModalOpen(false);
    setActiveTab('dashboard');
    setInvoiceViewMode('list');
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

  const toggleTheme = () => setIsDark((prev) => !prev);

  const userId = currentUser?.id;

  // User-scoped state persistence helpers
  const handleSaveCompany = (updated: CompanyProfile) => {
    setCompany(updated);
    StorageService.saveCompanyProfile(updated, userId);
  };

  const handleSaveClient = (updatedClient: Client) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === updatedClient.id);
      const next = exists
        ? prev.map((c) => (c.id === updatedClient.id ? updatedClient : c))
        : [updatedClient, ...prev];
      StorageService.saveClients(next, userId);
      return next;
    });
  };

  const handleDeleteClient = (clientId: string) => {
    setClients((prev) => {
      const next = prev.filter((c) => c.id !== clientId);
      StorageService.saveClients(next, userId);
      return next;
    });
  };

  const handleSaveInvoice = (updatedInvoice: Invoice) => {
    setInvoices((prev) => {
      const exists = prev.some((i) => i.id === updatedInvoice.id);
      const next = exists
        ? prev.map((i) => (i.id === updatedInvoice.id ? updatedInvoice : i))
        : [updatedInvoice, ...prev];
      StorageService.saveInvoices(next, userId);
      return next;
    });
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    setInvoices((prev) => {
      const next = prev.filter((i) => i.id !== invoiceId);
      StorageService.saveInvoices(next, userId);
      return next;
    });
  };

  const handleSaveQuotation = (updatedQuote: Quotation) => {
    setQuotations((prev) => {
      const exists = prev.some((q) => q.id === updatedQuote.id);
      const next = exists
        ? prev.map((q) => (q.id === updatedQuote.id ? updatedQuote : q))
        : [updatedQuote, ...prev];
      StorageService.saveQuotations(next, userId);
      return next;
    });
  };

  const handleDeleteQuotation = (quoteId: string) => {
    setQuotations((prev) => {
      const next = prev.filter((q) => q.id !== quoteId);
      StorageService.saveQuotations(next, userId);
      return next;
    });
  };

  const handleSavePackage = (updatedPackage: ServicePackage) => {
    setPackages((prev) => {
      const exists = prev.some((p) => p.id === updatedPackage.id);
      const next = exists
        ? prev.map((p) => (p.id === updatedPackage.id ? updatedPackage : p))
        : [updatedPackage, ...prev];
      StorageService.savePackages(next, userId);
      return next;
    });
  };

  const handleSavePackagesBatch = (newPackages: ServicePackage[]) => {
    setPackages((prev) => {
      const next = [...newPackages, ...prev];
      StorageService.savePackages(next, userId);
      return next;
    });
  };

  const handleDeletePackage = (packageId: string) => {
    setPackages((prev) => {
      const next = prev.filter((p) => p.id !== packageId);
      StorageService.savePackages(next, userId);
      return next;
    });
  };

  // Explicit navigation helpers to guarantee Create Invoice always opens the form directly
  const openCreateInvoiceView = () => {
    setPrefillClientForInvoice(null);
    setPrefillPackageForInvoice(null);
    setInvoiceViewMode('create');
    setActiveTab('invoices');
  };

  const openInvoiceHistoryView = () => {
    setInvoiceViewMode('list');
    setActiveTab('invoices');
  };

  const handleGlobalSearch = (query: string) => {
    setInvoiceSearchSeed(query);
    setInvoiceViewMode('list');
    setActiveTab('invoices');
  };

  // Convert Quote to Invoice with unique FY invoice number (XP/YYYY-YY/001)
  const handleConvertQuoteToInvoice = (quote: Quotation) => {
    const today = new Date().toISOString().split('T')[0];
    const client = clients.find((c) => c.id === quote.clientId);
    const clientStateCode = client ? client.stateCode : company.stateCode;
    const isIntra = (clientStateCode || '').trim() === (company.stateCode || '').trim();
    const invoiceNumber = generateNextInvoiceNumber(invoices, today, company.invoicePrefix);

    const newInvoice: Invoice = {
      id: `inv_${Date.now()}`,
      invoiceNumber,
      date: today,
      dueDate: new Date(Date.now() + (client?.paymentTermsDays || 15) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      clientId: quote.clientId,
      clientName: quote.clientName,
      clientContactPerson: client?.contactPerson || '',
      clientEmail: client?.email || quote.clientEmail || '',
      clientPhone: client?.phone || '',
      clientGstin: client?.gstin || '',
      clientAddress: client?.billingAddress || '',
      clientCity: client?.city || '',
      clientState: client?.state || quote.clientState || company.state,
      clientStateCode,
      clientPincode: client?.pincode || '',
      clientCountry: client?.country || 'India',
      placeOfSupply: `${clientStateCode}-${client?.state || company.state}`,
      isGstInvoice: quote.isGstQuote,
      taxMode: quote.isGstQuote ? (isIntra ? 'cgst_sgst' : 'igst') : 'none',
      supplyType: !quote.isGstQuote ? 'non-gst' : isIntra ? 'intra-state' : 'inter-state',
      reverseCharge: false,
      items: quote.items,
      subtotal: quote.subtotal,
      totalDiscount: 0,
      taxableAmount: quote.taxableAmount,
      cgstTotal: isIntra && quote.isGstQuote ? Math.round((quote.totalTax / 2) * 100) / 100 : 0,
      sgstTotal: isIntra && quote.isGstQuote ? Math.round((quote.totalTax / 2) * 100) / 100 : 0,
      igstTotal: !isIntra && quote.isGstQuote ? Math.round(quote.totalTax * 100) / 100 : 0,
      totalTax: quote.totalTax,
      grandTotal: quote.grandTotal,
      amountInWords: convertNumberToIndianWords(quote.grandTotal),
      status: 'unpaid',
      payments: [],
      notes: `Converted from Quotation ${quote.quotationNumber}. ${quote.notes || ''}`.trim(),
      termsAndConditions: quote.termsAndConditions || company.defaultTerms,
      createdAt: new Date().toISOString(),
    };

    const updatedQuote: Quotation = {
      ...quote,
      status: 'converted',
      convertedInvoiceId: newInvoice.id,
    };
    handleSaveQuotation(updatedQuote);
    handleSaveInvoice(newInvoice);
    setInvoiceViewMode('list');
    setActiveTab('invoices');
  };

  // Cross-module navigations
  const handleCreateInvoiceForClient = (client: Client) => {
    setPrefillClientForInvoice(client);
    setInvoiceViewMode('create');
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
    setInvoiceViewMode('create');
    setActiveTab('invoices');
  };

  // Database Backup & Workspace Clear
  const handleExportBackup = () => {
    const backupJson = StorageService.exportDatabaseBackup(currentUser);
    const slug = (company.name || 'Xyperis_Billing').replace(/[^a-zA-Z0-9]+/g, '_');
    downloadFile(backupJson, `${slug}_Backup_${new Date().toISOString().split('T')[0]}.json`, 'application/json');
  };

  const handleImportBackup = (jsonStr: string) => {
    const ok = StorageService.importDatabaseBackup(jsonStr, userId);
    if (ok && currentUser) {
      setCompany(StorageService.getCompanyProfile(currentUser));
      setClients(StorageService.getClients(currentUser.id));
      setInvoices(StorageService.getInvoices(currentUser.id));
      setQuotations(StorageService.getQuotations(currentUser.id));
      setPackages(StorageService.getPackages(currentUser.id));
    }
    return ok;
  };

  const handleClearWorkspaceData = () => {
    if (!currentUser) return;
    StorageService.clearWorkspaceData(currentUser.id);
    setClients([]);
    setInvoices([]);
    setQuotations([]);
    setPackages([]);
  };

  // Pending / unpaid / overdue count for sidebar badge
  const pendingInvoicesCount = useMemo(
    () =>
      invoices.filter((i) => {
        const st = deriveInvoiceStatus(i);
        return st === 'unpaid' || st === 'partially_paid' || st === 'overdue';
      }).length,
    [invoices]
  );
  const activeClientsCount = useMemo(
    () => clients.filter((c) => c.status === 'active').length,
    [clients]
  );

  if (!currentUser) {
    return (
      <AppErrorBoundary>
        <AuthGate
          companyName="XYPERIS TECH PRIVATE LIMITED"
          onAuthenticated={(usr) => {
            setCurrentUser(usr);
            setActiveTab('dashboard');
            setInvoiceViewMode('list');
          }}
        />
      </AppErrorBoundary>
    );
  }

  const allowedTabs = ALLOWED_TABS_BY_ROLE[currentUser.role] || ALLOWED_TABS_BY_ROLE.sales_executive;
  const canAccess = (tab: ActiveTab) => allowedTabs.includes(tab);

  return (
    <AppErrorBoundary>
      <div className="flex h-dvh w-full overflow-hidden bg-slate-50 dark:bg-navy-950 text-slate-900 dark:text-slate-100 antialiased font-sans transition-colors">
        <Sidebar
          activeTab={activeTab}
          invoiceViewMode={invoiceViewMode}
          setActiveTab={(tab) => {
            if (tab === 'invoices') setInvoiceViewMode('list');
            setActiveTab(tab);
          }}
          onOpenCreateInvoice={openCreateInvoiceView}
          onOpenInvoiceHistory={openInvoiceHistoryView}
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

        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <Header
            currentTab={activeTab}
            invoiceViewMode={invoiceViewMode}
            invoices={invoices}
            onNewInvoice={openCreateInvoiceView}
            onNewQuote={() => {
              setPrefillClientForQuote(null);
              setPrefillPackageForQuote(null);
              setActiveTab('quotations');
            }}
            onNewClient={() => setActiveTab('clients')}
            onNewPackage={() => setActiveTab('packages')}
            onGlobalSearch={handleGlobalSearch}
            currentUser={currentUser}
            onSwitchUser={() => setIsAuthModalOpen(true)}
            onSignOut={() => void handleSignOut()}
            onNavigateTab={(tab) => {
              if (tab === 'invoices') setInvoiceViewMode('list');
              setActiveTab(tab);
            }}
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
                    onNavigate={(tab) => {
                      if (tab === 'invoices') setInvoiceViewMode('list');
                      setActiveTab(tab);
                    }}
                    onNewInvoice={openCreateInvoiceView}
                    onNewQuote={() => setActiveTab('quotations')}
                  />
                )}

                {activeTab === 'packages' && canAccess('packages') && (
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
                    viewMode={invoiceViewMode}
                    onChangeViewMode={setInvoiceViewMode}
                    externalSearchQuery={invoiceSearchSeed}
                    onClearExternalSearch={() => setInvoiceSearchSeed('')}
                    onSaveInvoice={handleSaveInvoice}
                    onDeleteInvoice={handleDeleteInvoice}
                    onSaveClient={handleSaveClient}
                    onNavigateCompany={() => setActiveTab('company')}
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
                  <GstCompliance invoices={invoices} company={company} />
                )}

                {activeTab === 'company' && canAccess('company') && (
                  <CompanyProfilePage
                    company={company}
                    onSaveProfile={handleSaveCompany}
                    onExportBackup={handleExportBackup}
                    onImportBackup={handleImportBackup}
                    onClearWorkspaceData={handleClearWorkspaceData}
                  />
                )}

                {activeTab === 'architecture' && canAccess('architecture') && (
                  <ArchitectureViewer />
                )}
              </Suspense>
            </div>
          </main>
        </div>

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
