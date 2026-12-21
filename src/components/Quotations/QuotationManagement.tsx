import React, { useState } from 'react';
import {
  FileCheck2,
  Plus,
  Search,
  Download,
  Printer,
  Eye,
  Trash2,
  Edit2,
  ArrowRight,
  Columns2,
  X,
  FileText,
  CheckCircle,
} from 'lucide-react';
import { Quotation, Client, CompanyProfile, LineItem, Invoice, ServicePackage } from '../../types';
import { PackagePicker } from '../Packages/PackagePicker';
import { COMMON_IT_SAC_CODES, INDIAN_STATES } from '../../data/indianStates';
import {
  calculateLineItem,
  calculateInvoiceTotals,
  formatINR,
} from '../../services/gstCalculator';
import { downloadQuotationPdf, getCompanyAuthorities } from '../../services/pdfGenerator';
import { SearchableClientSelect } from '../Clients/SearchableClientSelect';

interface QuotationManagementProps {
  quotations: Quotation[];
  clients: Client[];
  company: CompanyProfile;
  packages?: ServicePackage[];
  onSaveQuotation: (quote: Quotation) => void;
  onDeleteQuotation: (quoteId: string) => void;
  onSaveClient?: (client: Client) => void;
  onConvertQuoteToInvoice: (quote: Quotation) => void;
  initialCreateClient?: Client | null;
  onClearInitialClient?: () => void;
  initialCreatePackage?: ServicePackage | null;
  onClearInitialPackage?: () => void;
}

export const QuotationManagement: React.FC<QuotationManagementProps> = ({
  quotations,
  clients,
  company,
  packages = [],
  onSaveQuotation,
  onDeleteQuotation,
  onSaveClient,
  onConvertQuoteToInvoice,
  initialCreateClient,
  onClearInitialClient,
  initialCreatePackage,
  onClearInitialPackage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted'>('all');
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [splitViewMode, setSplitViewMode] = useState(true);
  const [mobileEditorTab, setMobileEditorTab] = useState<'form' | 'preview'>('form');
  const [previewQuote, setPreviewQuote] = useState<Quotation | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<Quotation>>({
    quotationNumber: `${company.quotationPrefix || 'QT'}-${String(quotations.length + 1).padStart(3, '0')}`,
    date: new Date().toISOString().split('T')[0],
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    clientId: '',
    clientName: '',
    clientEmail: '',
    clientState: company.state,
    isGstQuote: Boolean(company.gstin),
    status: 'sent',
    items: [
      {
        id: `qitem_${Date.now()}`,
        description: '',
        hsnSac: '998314',
        quantity: 1,
        unit: 'project',
        unitPrice: 0,
        discountPercent: 0,
        taxRate: company.gstin ? 18 : 0,
      },
    ],
    notes: 'Quote is valid for 30 calendar days from issue date.',
    termsAndConditions: company.defaultTerms,
  });

  React.useEffect(() => {
    if (initialCreateClient) {
      handleOpenNewQuote(initialCreateClient);
      if (onClearInitialClient) onClearInitialClient();
    }
  }, [initialCreateClient]);

  React.useEffect(() => {
    if (initialCreatePackage) {
      handleOpenNewQuote(undefined, initialCreatePackage);
      if (onClearInitialPackage) onClearInitialPackage();
    }
  }, [initialCreatePackage]);

  const handleOpenNewQuote = (prefillClient?: Client, prefillPackage?: ServicePackage) => {
    const targetClient = prefillClient;
    const isGst = prefillPackage ? prefillPackage.isGstApplicable : Boolean(company.gstin);
    const initialItems: LineItem[] = prefillPackage
      ? prefillPackage.items.map((item, idx) => ({
          ...item,
          id: `qitem_${Date.now()}_${idx}`,
          taxRate: isGst ? item.taxRate : 0,
        }))
      : [
          {
            id: `qitem_${Date.now()}`,
            description: '',
            hsnSac: '998314',
            quantity: 1,
            unit: 'project',
            unitPrice: 0,
            discountPercent: 0,
            taxRate: isGst ? 18 : 0,
          },
        ];

    setFormData({
      id: `quote_${Date.now()}`,
      quotationNumber: `${company.quotationPrefix || 'QT'}-${String(quotations.length + 1).padStart(3, '0')}`,
      date: new Date().toISOString().split('T')[0],
      validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      clientId: targetClient ? targetClient.id : '',
      clientName: targetClient ? targetClient.companyName : '',
      clientEmail: targetClient ? targetClient.email : '',
      clientState: targetClient ? targetClient.state : company.state,
      isGstQuote: isGst,
      status: 'sent',
      items: initialItems,
      notes: prefillPackage?.notes
        ? `Package: ${prefillPackage.name} (${prefillPackage.code}). ${prefillPackage.notes}`
        : '',
      termsAndConditions: prefillPackage?.termsAndConditions || company.defaultTerms,
      createdAt: new Date().toISOString(),
    });
    setFormError(null);
    setMobileEditorTab('form');
    setIsEditorOpen(true);
  };

  const handleApplyPackage = (pkg: ServicePackage, mode: 'replace' | 'append') => {
    const newItems: LineItem[] = pkg.items.map((item, idx) => ({
      ...item,
      id: `qitem_${Date.now()}_${idx}`,
      taxRate: mode === 'replace' ? (pkg.isGstApplicable ? item.taxRate : 0) : (formData.isGstQuote ? item.taxRate : 0),
    }));

    setFormData((prev) => {
      if (mode === 'replace') {
        return {
          ...prev,
          isGstQuote: pkg.isGstApplicable,
          items: newItems,
          notes: pkg.notes ? `Package: ${pkg.name} (${pkg.code}). ${pkg.notes}` : prev.notes,
          termsAndConditions: pkg.termsAndConditions || prev.termsAndConditions,
        };
      }
      return {
        ...prev,
        items: [...(prev.items || []), ...newItems],
      };
    });
  };

  const handleEditQuote = (q: Quotation) => {
    setFormData({ ...q });
    setFormError(null);
    setMobileEditorTab('form');
    setIsEditorOpen(true);
  };

  const handleClientSelect = (clientOrId: Client | string) => {
    const client = typeof clientOrId === 'string' ? clients.find((c) => c.id === clientOrId) : clientOrId;
    if (!client) return;
    setFormData((prev) => ({
      ...prev,
      clientId: client.id,
      clientName: client.companyName,
      clientEmail: client.email,
      clientState: client.state,
    }));
  };

  const handleAddItem = () => {
    const newItem: LineItem = {
      id: `qitem_${Date.now()}`,
      description: '',
      hsnSac: '998314',
      quantity: 1,
      unit: 'hrs',
      unitPrice: 0,
      discountPercent: 0,
      taxRate: formData.isGstQuote ? 18 : 0,
    };
    setFormData((prev) => ({
      ...prev,
      items: [...(prev.items || []), newItem],
    }));
  };

  const handleUpdateItem = (index: number, field: keyof LineItem, val: any) => {
    const updated = [...(formData.items || [])];
    updated[index] = { ...updated[index], [field]: val };
    setFormData((prev) => ({ ...prev, items: updated }));
  };

  const handleRemoveItem = (index: number) => {
    const updated = (formData.items || []).filter((_, i) => i !== index);
    setFormData((prev) => ({ ...prev, items: updated }));
  };

  // Live Totals
  const targetClient = clients.find((c) => c.id === formData.clientId);
  const clientStateCode = targetClient ? targetClient.stateCode : company.stateCode;
  const totals = calculateInvoiceTotals(
    formData.items || [],
    Boolean(formData.isGstQuote),
    company.stateCode,
    clientStateCode
  );

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.quotationNumber?.trim() || !formData.clientName?.trim()) {
      setFormError('Please enter a quotation number and select or enter a client.');
      return;
    }
    setFormError(null);

    const quoteToSave: Quotation = {
      id: formData.id || `quote_${Date.now()}`,
      quotationNumber: formData.quotationNumber || 'QT-001',
      date: formData.date || new Date().toISOString().split('T')[0],
      validUntil: formData.validUntil || new Date().toISOString().split('T')[0],
      clientId: formData.clientId || 'guest',
      clientName: formData.clientName || '',
      clientEmail: formData.clientEmail || '',
      clientState: formData.clientState || company.state,
      isGstQuote: Boolean(formData.isGstQuote),
      items: formData.items || [],
      subtotal: totals.subtotal,
      taxableAmount: totals.taxableAmount,
      totalTax: totals.totalTax,
      grandTotal: totals.grandTotal,
      status: (formData.status as any) || 'sent',
      notes: formData.notes || '',
      termsAndConditions: formData.termsAndConditions || company.defaultTerms,
      createdAt: formData.createdAt || new Date().toISOString(),
    };

    onSaveQuotation(quoteToSave);
    setIsEditorOpen(false);
  };

  const filteredQuotes = quotations.filter((q) => {
    const matchSearch =
      q.quotationNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.clientName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === 'all' ? true : q.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Quotations & Estimates Generator
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create professional IT project proposals with live side-by-side preview and 1-click invoice conversion.
          </p>
        </div>

        <button
          onClick={() => handleOpenNewQuote()}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Quotation</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search quotation number, client..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg w-full sm:w-auto overflow-x-auto scrollbar-none">
          {(['all', 'sent', 'accepted', 'converted', 'draft'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Quotations Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Quote #</th>
                <th className="py-3 px-4">Date / Valid Until</th>
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Tax Mode</th>
                <th className="py-3 px-4 text-right">Estimated Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredQuotes.map((q) => (
                <tr
                  key={q.id}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-3.5 px-4 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap">
                    {q.quotationNumber}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                    <p className="font-medium text-slate-800 dark:text-slate-200">{q.date}</p>
                    <p className="text-[10px] text-slate-400">Valid till {q.validUntil}</p>
                  </td>
                  <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                    <p className="font-medium truncate max-w-[200px]">{q.clientName}</p>
                    <p className="text-[10px] text-slate-400 truncate">{q.clientEmail}</p>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {q.isGstQuote ? (
                      <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                        With GST (18%)
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500 font-medium">Without GST</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatINR(q.grandTotal)}
                  </td>
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                        q.status === 'converted'
                          ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-400 border border-purple-200/60 dark:border-purple-800/40'
                          : q.status === 'accepted'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40'
                          : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/40'
                      }`}
                    >
                      {q.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-1">
                      {q.status !== 'converted' && (
                        <button
                          onClick={() => onConvertQuoteToInvoice(q)}
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors flex items-center gap-1 shadow-xs"
                          title="Convert Proposal to Active Invoice"
                        >
                          <FileText className="w-3 h-3" />
                          <span>To Invoice</span>
                        </button>
                      )}
                      <button
                        onClick={() => setPreviewQuote(q)}
                        className="p-1.5 text-slate-500 hover:text-blue-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="View Full Proposal Preview"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => downloadQuotationPdf(q, company)}
                        className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Download PDF"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleEditQuote(q)}
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Edit Quotation"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      {pendingDeleteId === q.id ? (
                        <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-md px-1.5 py-0.5">
                          <button
                            onClick={() => {
                              onDeleteQuotation(q.id);
                              setPendingDeleteId(null);
                            }}
                            className="text-[10px] font-semibold text-rose-700 dark:text-rose-300 hover:underline px-1"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setPendingDeleteId(null)}
                            className="text-[10px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 px-1"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setPendingDeleteId(q.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Delete Quotation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}

              {filteredQuotes.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 italic">
                    No quotations found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT QUOTATION MODAL WITH SPLIT LIVE PREVIEW */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-h-[96vh] flex flex-col shadow-2xl overflow-hidden transition-all duration-300 ${
              splitViewMode ? 'max-w-7xl' : 'max-w-4xl'
            }`}
          >
            {/* Modal Header */}
            <div className="p-3 sm:p-3.5 px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                  QT
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {formData.id && quotations.some((q) => q.id === formData.id)
                      ? `Edit: ${formData.quotationNumber}`
                      : 'Generate Official Quotation'}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    Professional client proposal with real-time paper preview
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {/* Mobile View Switcher (Visible on < lg screens) */}
                <div className="flex lg:hidden items-center p-0.5 bg-slate-200 dark:bg-slate-800 rounded-lg text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setMobileEditorTab('form')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      mobileEditorTab === 'form'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Form
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileEditorTab('preview')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      mobileEditorTab === 'preview'
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Preview
                  </button>
                </div>

                {/* Desktop Split Screen Toggle */}
                <button
                  type="button"
                  onClick={() => setSplitViewMode(!splitViewMode)}
                  className={`hidden lg:flex px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors items-center gap-1.5 ${
                    splitViewMode
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>{splitViewMode ? 'Split Preview: Active' : 'Enable Split Preview'}</span>
                </button>

                <button
                  onClick={() => setIsEditorOpen(false)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Split Screen Container */}
            <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
              {/* Left Pane: Form */}
              <form
                onSubmit={handleSaveSubmit}
                className={`overflow-y-auto p-4 sm:p-5 space-y-4 text-xs ${
                  splitViewMode ? 'w-full lg:w-1/2 border-r border-slate-200 dark:border-slate-800' : 'w-full'
                } ${mobileEditorTab === 'preview' ? 'hidden lg:block' : 'block'}`}
              >
                {formError && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 px-3 py-2 rounded-lg text-[11px] font-medium">
                    {formError}
                  </div>
                )}

                {/* GST Toggle */}
                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      GST Calculation
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Enable configurable GST rates per item or present a non-tax estimate.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`text-xs ${!formData.isGstQuote ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400'}`}>
                      Without GST
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, isGstQuote: !formData.isGstQuote })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        formData.isGstQuote ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          formData.isGstQuote ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <span className={`text-xs ${formData.isGstQuote ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-400'}`}>
                      With GST
                    </span>
                  </div>
                </div>

                {/* Meta Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Quotation Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.quotationNumber || ''}
                      onChange={(e) => setFormData({ ...formData, quotationNumber: e.target.value })}
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Quote Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.date || ''}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Valid Until
                    </label>
                    <input
                      type="date"
                      value={formData.validUntil || ''}
                      onChange={(e) => setFormData({ ...formData, validUntil: e.target.value })}
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Client Select & Dynamic Onboarding */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 items-start">
                  <div>
                    <SearchableClientSelect
                      clients={clients}
                      selectedClientId={formData.clientId}
                      onSelectClient={handleClientSelect}
                      onSaveClient={onSaveClient || (() => {})}
                      label="Client Account"
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Client Legal Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.clientName || ''}
                      onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Client Email
                    </label>
                    <input
                      type="email"
                      value={formData.clientEmail || ''}
                      onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                    />
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Service Deliverables & Scope
                    </h4>
                    <div className="flex items-center gap-2">
                      <PackagePicker
                        packages={packages}
                        onSelectPackage={handleApplyPackage}
                      />
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-md hover:bg-blue-100 flex items-center gap-1"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Deliverable</span>
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-3 w-8">#</th>
                          <th className="py-2 px-3 min-w-[180px]">Service Scope Description</th>
                          <th className="py-2 px-3 w-16">Qty</th>
                          <th className="py-2 px-3 w-20">Unit</th>
                          <th className="py-2 px-3 w-24">Price (₹)</th>
                          {formData.isGstQuote && <th className="py-2 px-3 w-16">Tax%</th>}
                          <th className="py-2 px-3 text-right w-24">Total</th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {formData.items?.map((item, index) => {
                          const rawTotal = item.quantity * item.unitPrice;
                          return (
                            <tr key={item.id}>
                              <td className="py-2 px-3 font-mono text-slate-400">{index + 1}</td>
                              <td className="py-2 px-3">
                                <input
                                  type="text"
                                  required
                                  value={item.description}
                                  onChange={(e) => handleUpdateItem(index, 'description', e.target.value)}
                                  placeholder="Service scope..."
                                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min="1"
                                  value={item.quantity}
                                  onChange={(e) => handleUpdateItem(index, 'quantity', Number(e.target.value))}
                                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                                />
                              </td>
                              <td className="py-2 px-3">
                                <select
                                  value={item.unit || 'project'}
                                  onChange={(e) => handleUpdateItem(index, 'unit', e.target.value)}
                                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                                >
                                  <option value="hrs">hrs</option>
                                  <option value="sprint">sprint</option>
                                  <option value="mo">mo</option>
                                  <option value="project">project</option>
                                  <option value="units">units</option>
                                </select>
                              </td>
                              <td className="py-2 px-3">
                                <input
                                  type="number"
                                  min="0"
                                  value={item.unitPrice}
                                  onChange={(e) => handleUpdateItem(index, 'unitPrice', Number(e.target.value))}
                                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                                />
                              </td>
                              {formData.isGstQuote && (
                                <td className="py-2 px-3">
                                  <select
                                    value={item.taxRate}
                                    onChange={(e) => handleUpdateItem(index, 'taxRate', Number(e.target.value))}
                                    className="w-full px-1 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-[11px]"
                                  >
                                    <option value="0">0%</option>
                                    <option value="5">5%</option>
                                    <option value="12">12%</option>
                                    <option value="18">18%</option>
                                    <option value="28">28%</option>
                                  </select>
                                </td>
                              )}
                              <td className="py-2 px-3 text-right font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                                {formatINR(rawTotal)}
                              </td>
                              <td className="py-2 px-2 text-center">
                                {formData.items && formData.items.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveItem(index)}
                                    className="text-slate-400 hover:text-rose-500 p-1"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500">Estimated Total: </span>
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                      {formatINR(totals.grandTotal)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsEditorOpen(false)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors"
                    >
                      Save Quotation
                    </button>
                  </div>
                </div>
              </form>

              {/* Right Pane: Live Quotation Paper Preview */}
              {splitViewMode && (
                <div
                  className={`w-full lg:w-1/2 bg-slate-100 dark:bg-slate-950 p-3 sm:p-6 overflow-y-auto flex justify-center ${
                    mobileEditorTab === 'form' ? 'hidden lg:flex' : 'flex'
                  }`}
                >
                  <div className="bg-white text-slate-900 w-full max-w-[560px] p-4 sm:p-6 rounded-lg shadow-sm border border-slate-200/80 space-y-4 text-[11px] select-text">
                    <div className="flex flex-col min-[420px]:flex-row justify-between items-start gap-2 border-b border-slate-200 pb-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 tracking-tight break-words">
                          {company.name}
                        </h4>
                        <p className="text-[10px] text-slate-500 break-words">{company.email} | {company.phone}</p>
                      </div>

                      <div className="min-[420px]:text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 bg-slate-900 text-white text-[9px] font-bold rounded">
                          OFFICIAL ESTIMATE
                        </span>
                        <p className="font-mono font-bold text-slate-900 mt-1">
                          {formData.quotationNumber || 'QT-001'}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono">Date: {formData.date}</p>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded border border-slate-100 text-[10px]">
                      <span className="font-bold text-slate-700 uppercase tracking-wider text-[9px]">
                        Prepared For
                      </span>
                      <p className="font-semibold text-slate-900 mt-0.5 break-words">{formData.clientName || 'Client Name'}</p>
                      <p className="text-slate-600 break-all">{formData.clientEmail || 'client@company.com'}</p>
                      <p className="text-slate-500 font-mono mt-0.5">Valid Until: {formData.validUntil}</p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[10px] border border-slate-200 min-w-[360px]">
                        <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="p-1.5 w-6">#</th>
                            <th className="p-1.5">Deliverable</th>
                            <th className="p-1.5 w-12 text-right">Qty</th>
                            <th className="p-1.5 w-16 text-right">Rate</th>
                            <th className="p-1.5 w-16 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {formData.items?.map((it, idx) => (
                            <tr key={it.id}>
                              <td className="p-1.5 font-mono text-slate-400">{idx + 1}</td>
                              <td className="p-1.5 font-medium text-slate-800">{it.description || 'Deliverable'}</td>
                              <td className="p-1.5 font-mono text-right whitespace-nowrap">{it.quantity} {it.unit}</td>
                              <td className="p-1.5 font-mono text-right whitespace-nowrap">{formatINR(it.unitPrice)}</td>
                              <td className="p-1.5 font-mono font-medium text-right whitespace-nowrap">{formatINR(it.quantity * it.unitPrice)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-col min-[420px]:flex-row justify-between items-stretch min-[420px]:items-start gap-3 pt-1 font-mono text-[10px]">
                      <div className="text-[9px] text-slate-500 font-sans">
                        <p>Subject to mutual contract agreement.</p>
                      </div>
                      <div className="w-full min-[420px]:w-44 space-y-1 text-right shrink-0">
                        <div className="flex justify-between text-slate-600">
                          <span>Subtotal:</span>
                          <span>{formatINR(totals.subtotal)}</span>
                        </div>
                        {formData.isGstQuote && (
                          <div className="flex justify-between text-slate-600">
                            <span>GST (18%):</span>
                            <span>{formatINR(totals.totalTax)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-xs font-bold text-slate-900 border-t border-slate-300 pt-1">
                          <span>Estimated:</span>
                          <span className="text-blue-600">{formatINR(totals.grandTotal)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Authority Signatures: Client Signature -> Company Seal -> Configured Signatories (2 columns) */}
                    <div className="border border-slate-200 rounded overflow-hidden bg-white">
                      <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-[9px]">
                        <p className="font-bold text-slate-900 uppercase tracking-wide">Proposal Signoff & Client Acceptance</p>
                        <p className="text-slate-500 mt-0.5 break-words">
                          {company.email
                            ? `To approve this estimate, please sign below or confirm via email to ${company.email}`
                            : 'To approve this estimate, please sign below and return a signed copy.'}
                        </p>
                        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 mt-2.5 text-slate-600 font-mono">
                          <div className="flex items-end gap-1.5 flex-1 min-w-[140px]">
                            <span className="shrink-0">Client Signature:</span>
                            <span className="flex-1 border-b border-slate-400 mb-0.5" />
                          </div>
                          <div className="flex items-end gap-1.5 min-w-[100px]">
                            <span className="shrink-0">Date:</span>
                            <span className="w-20 border-b border-slate-400 mb-0.5" />
                          </div>
                        </div>
                      </div>

                      <div className="p-2.5 flex justify-center border-b border-slate-200">
                        <div className="border-2 border-dashed border-slate-400 rounded px-4 py-1.5 text-center bg-slate-50">
                          <p className="text-[8px] font-bold text-slate-600">[ Company Seal / Stamp ]</p>
                          <p className="text-[9.5px] font-bold text-slate-900 mt-0.5 uppercase">{company.name || 'Company'}</p>
                          <p className="text-[7px] text-slate-400">Official Proposal Seal</p>
                        </div>
                      </div>

                      <div className="p-2.5 grid grid-cols-2 gap-3 sm:gap-4 items-start">
                        {getCompanyAuthorities(company).map((auth, idx) => {
                          const isRight = idx % 2 === 1;
                          return (
                            <div
                              key={auth.id}
                              className={`min-w-0 ${isRight ? 'text-right' : 'text-left'} space-y-0.5 ${idx >= 2 ? 'pt-2 border-t border-slate-100' : ''}`}
                            >
                              <p className="font-bold text-[9px] text-slate-900 break-words">For {company.name || 'Company'}</p>
                              <div className={`h-6 flex items-end ${isRight ? 'justify-end' : ''}`}>
                                <div className="w-full max-w-[112px] border-b border-slate-300 border-dashed" />
                              </div>
                              <p className="font-bold text-[9px] text-slate-900 break-words">
                                {auth.name}{auth.position ? ` (${auth.position})` : ''}
                              </p>
                              {auth.din && (
                                <p className="text-[7.5px] font-mono text-slate-600 break-all">DIN: {auth.din}</p>
                              )}
                              <p className="text-[8px] text-slate-500">Authorised Signatory</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <p className="text-[8.5px] text-slate-400 text-center italic">
                      Official Quotation issued by {company.name || 'Company'}. Valid for 30 calendar days from issue date.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULL PRINT & PROPOSAL PREVIEW MODAL */}
      {previewQuote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[95dvh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-3 sm:p-3.5 px-3.5 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/80">
              <div className="flex items-center gap-2 min-w-0">
                <FileCheck2 className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {previewQuote.quotationNumber} · Proposal & PDF Preview
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={() => downloadQuotationPdf(previewQuote, company)}
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download PDF</span>
                  <span className="sm:hidden">PDF</span>
                </button>
                <button
                  onClick={() => window.print()}
                  className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg flex items-center gap-1.5 hover:bg-slate-50"
                  title="Print"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Print</span>
                </button>
                <button
                  onClick={() => setPreviewQuote(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Document Sheet */}
            <div className="p-3 sm:p-6 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center">
              <div className="bg-white text-slate-900 w-full max-w-3xl p-4 sm:p-8 rounded-xl shadow-xs border border-slate-200 space-y-5 sm:space-y-6 print-page">
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 border-b border-slate-200 pb-4 sm:pb-5">
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 break-words">
                      {(company.name || 'Company').toUpperCase()}
                    </h2>
                    {company.tagline?.trim() && (
                      <p className="text-xs text-slate-500 mt-0.5">{company.tagline}</p>
                    )}
                    <p className="text-xs text-slate-600 mt-1">
                      {[company.addressLine1, company.city, company.state, company.pincode].filter(Boolean).join(', ')}
                    </p>
                    {(company.gstin || company.pan) && (
                      <p className="text-xs text-slate-600 font-mono mt-0.5 break-all">
                        {[company.gstin ? `GSTIN: ${company.gstin}` : '', company.pan ? `PAN: ${company.pan}` : ''].filter(Boolean).join(' | ')}
                      </p>
                    )}
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span className="inline-block px-3 py-1 bg-slate-900 text-white text-xs font-bold rounded">
                      OFFICIAL ESTIMATE
                    </span>
                    <p className="font-mono font-bold text-sm text-slate-900 mt-1.5">
                      {previewQuote.quotationNumber}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">Date: {previewQuote.date}</p>
                    <p className="text-xs text-slate-500 font-mono">Valid Till: {previewQuote.validUntil}</p>
                  </div>
                </div>

                {/* Prepared For Box */}
                <div className="bg-slate-50 p-3.5 sm:p-4 rounded-lg border border-slate-200 text-xs">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Prepared For Client
                  </span>
                  <p className="font-bold text-sm text-slate-900 mt-1 break-words">{previewQuote.clientName}</p>
                  <p className="text-slate-600 mt-0.5 break-words">Email: {previewQuote.clientEmail || '-'} · State: {previewQuote.clientState}</p>
                  <p className="text-slate-500 mt-0.5">
                    Proposal Status: <strong className="uppercase">{previewQuote.status}</strong> · Tax Mode: {previewQuote.isGstQuote ? 'GST Applicable' : 'Non-GST'}
                  </p>
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-slate-200 rounded overflow-hidden min-w-[460px]">
                    <thead className="bg-slate-100 font-semibold text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="p-2 w-8">#</th>
                        <th className="p-2">Scope / Deliverable</th>
                        <th className="p-2 w-14 text-right">Qty</th>
                        <th className="p-2 w-24 text-right">Unit Price</th>
                        {previewQuote.isGstQuote && <th className="p-2 w-16 text-right">GST Rate</th>}
                        <th className="p-2 w-28 text-right">Amount (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewQuote.items.map((it, idx) => (
                        <tr key={it.id}>
                          <td className="p-2 font-mono text-slate-400">{idx + 1}</td>
                          <td className="p-2 text-slate-800">{it.description}</td>
                          <td className="p-2 font-mono text-right whitespace-nowrap">{it.quantity} {it.unit}</td>
                          <td className="p-2 font-mono text-right whitespace-nowrap">{formatINR(it.unitPrice)}</td>
                          {previewQuote.isGstQuote && (
                            <td className="p-2 font-mono text-right">{it.taxRate}%</td>
                          )}
                          <td className="p-2 font-mono font-medium text-right whitespace-nowrap">
                            {formatINR(it.quantity * it.unitPrice)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-start gap-4 text-xs pt-2">
                  <div className="max-w-xs space-y-1">
                    <p className="font-bold text-slate-700">Commercial Notes:</p>
                    <p className="text-slate-600 text-xs">{previewQuote.notes || 'Proposal is valid for 30 calendar days from issue date.'}</p>
                  </div>
                  <div className="w-full sm:w-64 space-y-1.5 text-right font-mono text-xs shrink-0">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Subtotal:</span>
                      <span>{formatINR(previewQuote.subtotal)}</span>
                    </div>
                    {previewQuote.isGstQuote && previewQuote.totalTax > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Estimated GST:</span>
                        <span>{formatINR(previewQuote.totalTax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-300 pt-1">
                      <span>Estimated Total:</span>
                      <span className="text-blue-600">{formatINR(previewQuote.grandTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Authority Signatures */}
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  <div className="p-3.5 bg-slate-50 border-b border-slate-200 text-xs">
                    <p className="font-bold text-slate-900 uppercase tracking-wide">Proposal Acceptance & Client Sign-Off</p>
                    <p className="text-slate-600 mt-1 break-words">
                      {company.email
                        ? `To accept this quotation, please sign below or confirm via email to ${company.email}`
                        : 'To accept this quotation, please sign below and return a signed copy.'}
                    </p>
                    <div className="flex flex-wrap items-end gap-x-6 gap-y-2 mt-4 text-slate-500 font-mono text-[11px]">
                      <div className="flex items-end gap-2 flex-1 min-w-[170px]">
                        <span className="shrink-0">Client Signature:</span>
                        <span className="flex-1 border-b border-slate-400 mb-0.5" />
                      </div>
                      <div className="flex items-end gap-2 min-w-[120px]">
                        <span className="shrink-0">Date:</span>
                        <span className="w-24 border-b border-slate-400 mb-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 flex justify-center border-b border-slate-200">
                    <div className="border-2 border-dashed border-slate-400 rounded-lg px-6 py-2.5 text-center bg-slate-50">
                      <p className="text-[10px] font-bold text-slate-600">[ Company Seal / Stamp ]</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5 uppercase">{company.name || 'Company'}</p>
                      <p className="text-[9px] text-slate-400">Official Proposal Seal</p>
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 grid grid-cols-2 gap-3 sm:gap-6 items-start">
                    {getCompanyAuthorities(company).map((auth, idx) => {
                      const isRight = idx % 2 === 1;
                      return (
                        <div
                          key={auth.id}
                          className={`min-w-0 ${isRight ? 'text-right' : 'text-left'} space-y-1 ${idx >= 2 ? 'pt-3 border-t border-slate-100' : ''}`}
                        >
                          <p className="font-bold text-[11px] sm:text-xs text-slate-900 break-words">For {company.name || 'Company'}</p>
                          <div className={`h-9 flex items-end ${isRight ? 'justify-end' : ''}`}>
                            <div className="w-44 max-w-full border-b border-slate-400 border-dashed" />
                          </div>
                          <p className="font-bold text-[11px] sm:text-xs text-slate-900 break-words">
                            {auth.name}{auth.position ? ` (${auth.position})` : ''}
                          </p>
                          {auth.din && (
                            <p className="text-[10px] font-mono text-slate-600 break-all">DIN: {auth.din}</p>
                          )}
                          <p className="text-[10px] text-slate-500">Authorised Signatory</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 text-center italic pt-1 border-t border-slate-100">
                  Official Quotation issued by {company.name || 'Company'}. Valid for 30 calendar days from issue date.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
