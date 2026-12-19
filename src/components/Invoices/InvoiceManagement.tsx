import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  Search,
  Filter,
  Download,
  Printer,
  Eye,
  CreditCard,
  Trash2,
  Edit2,
  X,
  QrCode,
  Columns2,
  Maximize2,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Sparkles,
} from 'lucide-react';
import { Invoice, Client, CompanyProfile, LineItem, PaymentRecord, ServicePackage } from '../../types';
import { PackagePicker } from '../Packages/PackagePicker';
import { COMMON_IT_SAC_CODES, INDIAN_STATES } from '../../data/indianStates';
import {
  calculateLineItem,
  calculateInvoiceTotals,
  generateHsnSummary,
  formatINR,
} from '../../services/gstCalculator';
import { downloadInvoicePdf, generateUpiString, getCompanyAuthorities } from '../../services/pdfGenerator';
import { SearchableClientSelect } from '../Clients/SearchableClientSelect';

interface InvoiceManagementProps {
  invoices: Invoice[];
  clients: Client[];
  company: CompanyProfile;
  packages?: ServicePackage[];
  onSaveInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (invoiceId: string) => void;
  onSaveClient?: (client: Client) => void;
  initialCreateClient?: Client | null;
  onClearInitialClient?: () => void;
  initialCreatePackage?: ServicePackage | null;
  onClearInitialPackage?: () => void;
}

export const InvoiceManagement: React.FC<InvoiceManagementProps> = ({
  invoices,
  clients,
  company,
  packages = [],
  onSaveInvoice,
  onDeleteInvoice,
  onSaveClient,
  initialCreateClient,
  onClearInitialClient,
  initialCreatePackage,
  onClearInitialPackage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'overdue' | 'draft'>('all');
  const [isGstFilter, setIsGstFilter] = useState<'all' | 'gst' | 'non-gst'>('all');

  // Active view states
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [splitViewMode, setSplitViewMode] = useState(true); // Split-screen live preview
  const [mobileEditorTab, setMobileEditorTab] = useState<'form' | 'preview'>('form');
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [paymentModalInvoice, setPaymentModalInvoice] = useState<Invoice | null>(null);

  // Live QR Data URL for Split Preview
  const [livePreviewQr, setLivePreviewQr] = useState<string>('');
  const [fullPreviewQr, setFullPreviewQr] = useState<string>('');

  // Invoice Form State
  const [formData, setFormData] = useState<Partial<Invoice>>({
    invoiceNumber: `${company.invoicePrefix || 'INV-2026-'}${String(invoices.length + 1).padStart(3, '0')}`,
    date: new Date().toISOString().split('T')[0],
    dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    clientId: '',
    clientName: '',
    clientGstin: '',
    clientAddress: '',
    clientCity: '',
    clientState: company.state,
    clientStateCode: company.stateCode,
    placeOfSupply: `${company.stateCode}-${company.state}`,
    isGstInvoice: true,
    supplyType: 'intra-state',
    reverseCharge: false,
    status: 'pending',
    items: [
      {
        id: `item_${Date.now()}`,
        description: 'Cloud Infrastructure Architecture & DevOps Sprint',
        hsnSac: '998315',
        quantity: 1,
        unit: 'sprint',
        unitPrice: 140000,
        discountPercent: 0,
        taxRate: 18,
      },
    ],
    payments: [],
    notes: 'Thank you for your business. Verified against milestone delivery.',
    termsAndConditions: company.defaultTerms,
  });

  // Payment Form State
  const [paymentForm, setPaymentForm] = useState<Partial<PaymentRecord>>({
    amount: 0,
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMode: 'NEFT/RTGS',
    referenceNo: '',
    notes: '',
  });

  // Handle auto-opening editor if requested via props
  useEffect(() => {
    if (initialCreateClient) {
      handleOpenNewInvoice(initialCreateClient);
      if (onClearInitialClient) onClearInitialClient();
    }
  }, [initialCreateClient]);

  useEffect(() => {
    if (initialCreatePackage) {
      handleOpenNewInvoice(undefined, initialCreatePackage);
      if (onClearInitialPackage) onClearInitialPackage();
    }
  }, [initialCreatePackage]);

  // Live Totals calculation for Form and Live Preview
  const currentTotals = calculateInvoiceTotals(
    formData.items || [],
    Boolean(formData.isGstInvoice),
    company.stateCode,
    formData.clientStateCode || company.stateCode
  );

  // Update Live Preview QR Code whenever totals or company changes
  useEffect(() => {
    async function updateLiveQr() {
      try {
        const upi = generateUpiString(
          company.upiId || 'billing@bank',
          company.name,
          currentTotals.grandTotal,
          formData.invoiceNumber || 'INV-001'
        );
        const QRCode = (await import('qrcode')).default;
        const data = await QRCode.toDataURL(upi, { margin: 1, width: 100 });
        setLivePreviewQr(data);
      } catch (err) {
        console.warn('QR preview error:', err);
      }
    }
    if (isEditorOpen) {
      updateLiveQr();
    }
  }, [currentTotals.grandTotal, formData.invoiceNumber, company.upiId, company.name, isEditorOpen]);

  const handleOpenNewInvoice = (prefillClient?: Client, prefillPackage?: ServicePackage) => {
    const targetClient = prefillClient || clients[0];
    const isClientIntra = targetClient ? targetClient.stateCode === company.stateCode : true;
    const isGst = prefillPackage ? prefillPackage.isGstApplicable : true;

    const initialItems: LineItem[] = prefillPackage
      ? prefillPackage.items.map((item, idx) => ({
          ...item,
          id: `item_${Date.now()}_${idx}`,
          taxRate: isGst ? item.taxRate : 0,
        }))
      : [
          {
            id: `item_${Date.now()}`,
            description: 'Information Technology Consulting & Cloud Services',
            hsnSac: '998314',
            quantity: 1,
            unit: 'project',
            unitPrice: 150000,
            discountPercent: 0,
            taxRate: 18,
          },
        ];

    setFormData({
      id: `inv_${Date.now()}`,
      invoiceNumber: `${company.invoicePrefix || 'INV-2026-'}${String(invoices.length + 1).padStart(3, '0')}`,
      date: new Date().toISOString().split('T')[0],
      dueDate: new Date(Date.now() + (targetClient?.paymentTermsDays || 15) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      clientId: targetClient ? targetClient.id : '',
      clientName: targetClient ? targetClient.companyName : '',
      clientGstin: targetClient ? targetClient.gstin : '',
      clientAddress: targetClient ? targetClient.billingAddress : '',
      clientCity: targetClient ? targetClient.city : '',
      clientState: targetClient ? targetClient.state : company.state,
      clientStateCode: targetClient ? targetClient.stateCode : company.stateCode,
      placeOfSupply: targetClient
        ? `${targetClient.stateCode}-${targetClient.state}`
        : `${company.stateCode}-${company.state}`,
      isGstInvoice: isGst,
      supplyType: !isGst ? 'non-gst' : isClientIntra ? 'intra-state' : 'inter-state',
      reverseCharge: false,
      status: 'pending',
      items: initialItems,
      payments: [],
      notes: prefillPackage?.notes
        ? `Package: ${prefillPackage.name} (${prefillPackage.code}). ${prefillPackage.notes}`
        : 'Thank you for your business. Deliverables deployed on staging/prod.',
      termsAndConditions: prefillPackage?.termsAndConditions || company.defaultTerms,
      createdAt: new Date().toISOString(),
    });
    setMobileEditorTab('form');
    setIsEditorOpen(true);
  };

  const handleApplyPackage = (pkg: ServicePackage, mode: 'replace' | 'append') => {
    const newItems: LineItem[] = pkg.items.map((item, idx) => ({
      ...item,
      id: `item_${Date.now()}_${idx}`,
      taxRate: mode === 'replace' ? (pkg.isGstApplicable ? item.taxRate : 0) : (formData.isGstInvoice ? item.taxRate : 0),
    }));

    setFormData((prev) => {
      const targetStateCode = prev.clientStateCode || company.stateCode;
      const isIntra = targetStateCode.trim() === company.stateCode.trim();
      if (mode === 'replace') {
        return {
          ...prev,
          isGstInvoice: pkg.isGstApplicable,
          supplyType: !pkg.isGstApplicable ? 'non-gst' : isIntra ? 'intra-state' : 'inter-state',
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

  const handleEditInvoice = (inv: Invoice) => {
    setFormData({ ...inv });
    setMobileEditorTab('form');
    setIsEditorOpen(true);
  };

  const handleClientSelect = (client: Client) => {
    const isIntra = client.stateCode.trim() === company.stateCode.trim();

    setFormData((prev) => ({
      ...prev,
      clientId: client.id,
      clientName: client.companyName,
      clientGstin: client.gstin || '',
      clientAddress: client.billingAddress || '',
      clientCity: client.city || '',
      clientState: client.state || '',
      clientStateCode: client.stateCode || '',
      placeOfSupply: `${client.stateCode}-${client.state}`,
      supplyType: isIntra ? 'intra-state' : 'inter-state',
    }));
  };

  const handleClientSelectChange = (clientId: string) => {
    const found = clients.find((c) => c.id === clientId);
    if (!found) return;
    handleClientSelect(found);
  };

  const handleAddItem = () => {
    const newItem: LineItem = {
      id: `item_${Date.now()}`,
      description: '',
      hsnSac: '998314',
      quantity: 1,
      unit: 'hrs',
      unitPrice: 3500,
      discountPercent: 0,
      taxRate: formData.isGstInvoice ? 18 : 0,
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

  const handleSaveInvoiceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientName || !formData.invoiceNumber) {
      alert('Please fill invoice number and select client');
      return;
    }

    if (!formData.items || formData.items.length === 0) {
      alert('Invoice must have at least one line item');
      return;
    }

    const finalInvoice: Invoice = {
      id: formData.id || `inv_${Date.now()}`,
      invoiceNumber: formData.invoiceNumber || 'INV-001',
      date: formData.date || new Date().toISOString().split('T')[0],
      dueDate: formData.dueDate || new Date().toISOString().split('T')[0],
      clientId: formData.clientId || 'guest',
      clientName: formData.clientName || '',
      clientGstin: formData.clientGstin || '',
      clientAddress: formData.clientAddress || '',
      clientCity: formData.clientCity || '',
      clientState: formData.clientState || company.state,
      clientStateCode: formData.clientStateCode || company.stateCode,
      placeOfSupply: formData.placeOfSupply || `${company.stateCode}-${company.state}`,
      isGstInvoice: Boolean(formData.isGstInvoice),
      supplyType: currentTotals.supplyType,
      reverseCharge: Boolean(formData.reverseCharge),
      items: formData.items,
      subtotal: currentTotals.subtotal,
      totalDiscount: currentTotals.totalDiscount,
      taxableAmount: currentTotals.taxableAmount,
      cgstTotal: currentTotals.cgstTotal,
      sgstTotal: currentTotals.sgstTotal,
      igstTotal: currentTotals.igstTotal,
      totalTax: currentTotals.totalTax,
      grandTotal: currentTotals.grandTotal,
      amountInWords: currentTotals.amountInWords,
      status: (formData.status as any) || 'pending',
      payments: formData.payments || [],
      notes: formData.notes || '',
      termsAndConditions: formData.termsAndConditions || company.defaultTerms,
      createdAt: formData.createdAt || new Date().toISOString(),
    };

    onSaveInvoice(finalInvoice);
    setIsEditorOpen(false);
  };

  // Open Preview Modal
  const handleOpenPreview = async (inv: Invoice) => {
    setPreviewInvoice(inv);
    try {
      const upiUri = generateUpiString(
        company.upiId || 'billing@bank',
        company.name,
        inv.grandTotal,
        inv.invoiceNumber
      );
      const QRCode = (await import('qrcode')).default;
      const qrData = await QRCode.toDataURL(upiUri, { margin: 1, width: 140 });
      setFullPreviewQr(qrData);
    } catch (err) {
      console.warn('QR preview failed', err);
    }
  };

  // Record payment
  const handleOpenPaymentModal = (inv: Invoice) => {
    const totalPaid = inv.payments.reduce((s, p) => s + p.amount, 0);
    const balance = Math.max(0, inv.grandTotal - totalPaid);

    setPaymentModalInvoice(inv);
    setPaymentForm({
      id: `pay_${Date.now()}`,
      amount: balance,
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMode: 'NEFT/RTGS',
      referenceNo: '',
      notes: `Settlement for ${inv.invoiceNumber}`,
    });
  };

  const handleSavePayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;

    const newPayment: PaymentRecord = {
      id: `pay_${Date.now()}`,
      amount: Number(paymentForm.amount) || 0,
      paymentDate: paymentForm.paymentDate || new Date().toISOString().split('T')[0],
      paymentMode: (paymentForm.paymentMode as any) || 'NEFT/RTGS',
      referenceNo: paymentForm.referenceNo || 'TXN-001',
      notes: paymentForm.notes || '',
    };

    const updatedPayments = [...paymentModalInvoice.payments, newPayment];
    const totalPaid = updatedPayments.reduce((s, p) => s + p.amount, 0);

    const updatedInvoice: Invoice = {
      ...paymentModalInvoice,
      payments: updatedPayments,
      status: totalPaid >= paymentModalInvoice.grandTotal ? 'paid' : 'pending',
    };

    onSaveInvoice(updatedInvoice);
    setPaymentModalInvoice(null);
  };

  // Filtered invoices
  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inv.clientName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inv.clientGstin && inv.clientGstin.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesStatus = statusFilter === 'all' ? true : inv.status === statusFilter;
    const matchesGst =
      isGstFilter === 'all'
        ? true
        : isGstFilter === 'gst'
        ? inv.isGstInvoice
        : !inv.isGstInvoice;

    return matchesSearch && matchesStatus && matchesGst;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Fast Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Invoices & Billing Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Create professional B2B tax invoices with dynamic GST calculations, live PDF split preview, and UPI QR codes.
          </p>
        </div>

        <button
          onClick={() => handleOpenNewInvoice()}
          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Tax Invoice</span>
        </button>
      </div>

      {/* Filter Toolbar (Clean Stripe/Linear style) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row items-center justify-between gap-3 shadow-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search invoice number, client, GSTIN..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 text-slate-900 dark:text-white placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          {/* Tax Mode Segmented Control */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg max-w-full overflow-x-auto scrollbar-none">
            <button
              onClick={() => setIsGstFilter('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                isGstFilter === 'all'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Invoices
            </button>
            <button
              onClick={() => setIsGstFilter('gst')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                isGstFilter === 'gst'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              With GST
            </button>
            <button
              onClick={() => setIsGstFilter('non-gst')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                isGstFilter === 'non-gst'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Without GST
            </button>
          </div>

          {/* Status Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-lg max-w-full overflow-x-auto scrollbar-none">
            {(['all', 'paid', 'pending', 'overdue'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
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
      </div>

      {/* Invoices Data Grid */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Date / Due</th>
                <th className="py-3 px-4">Client & GSTIN</th>
                <th className="py-3 px-4">Tax Type</th>
                <th className="py-3 px-4 text-right">Taxable</th>
                <th className="py-3 px-4 text-right">Tax (GST)</th>
                <th className="py-3 px-4 text-right">Grand Total</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {filteredInvoices.map((inv) => {
                const totalPaid = inv.payments.reduce((s, p) => s + p.amount, 0);

                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-400 font-mono text-[11px] whitespace-nowrap">
                      <p className="font-medium text-slate-800 dark:text-slate-200">{inv.date}</p>
                      <p className="text-[10px] text-slate-400">Due {inv.dueDate}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-800 dark:text-slate-200">
                      <p className="font-medium truncate max-w-[200px]">{inv.clientName}</p>
                      <p className="text-[10px] text-slate-400 font-mono truncate">
                        {inv.clientGstin ? `GSTIN: ${inv.clientGstin}` : 'Unregistered Recipient'} · State {inv.clientStateCode || '29'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {inv.isGstInvoice ? (
                        <div className="flex flex-col">
                          <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                            {inv.supplyType === 'intra-state' ? 'Intra (9%+9%)' : 'Inter (18% IGST)'}
                          </span>
                          <span className="text-[10px] text-slate-400">POS: {inv.placeOfSupply}</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-500 font-medium">Non-GST</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatINR(inv.taxableAmount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatINR(inv.totalTax)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handleOpenPaymentModal(inv)}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold capitalize cursor-pointer transition-colors ${
                          inv.status === 'paid'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/40 hover:bg-emerald-100'
                            : inv.status === 'overdue'
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/40 hover:bg-rose-100'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/60 dark:border-amber-800/40 hover:bg-amber-100'
                        }`}
                        title="Click to Record Settlement"
                      >
                        {inv.status}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleOpenPreview(inv)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Preview & Print"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => downloadInvoicePdf(inv, company)}
                          className="p-1.5 text-slate-500 hover:text-emerald-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleOpenPaymentModal(inv)}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Record Payment"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleEditInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Edit Invoice"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete invoice ${inv.invoiceNumber}?`)) {
                              onDeleteInvoice(inv.id);
                            }
                          }}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Delete Invoice"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400 italic">
                    No invoices match your filter criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* FULL SPLIT-SCREEN / MODAL INVOICE CREATOR */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div
            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-h-[96vh] flex flex-col shadow-2xl overflow-hidden transition-all duration-300 ${
              splitViewMode ? 'max-w-7xl' : 'max-w-4xl'
            }`}
          >
            {/* Modal Header with Split Screen Mode Switcher & Mobile Tabs */}
            <div className="p-3 sm:p-3.5 px-4 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/50">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-xs shrink-0">
                  INV
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                    {formData.id && invoices.some((i) => i.id === formData.id)
                      ? `Edit: ${formData.invoiceNumber}`
                      : 'Generate New Tax Invoice'}
                  </h3>
                  <p className="text-[10px] sm:text-[11px] text-slate-500 truncate">
                    IT Services & Products billing with dynamic GST split & live canvas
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
                  title="Toggle Split-Screen Live Preview"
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

            {/* Modal Body Container: Split Pane vs Single Pane */}
            <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
              {/* Left Pane: Invoice Editor Form */}
              <form
                onSubmit={handleSaveInvoiceSubmit}
                className={`overflow-y-auto p-4 sm:p-5 space-y-4 text-xs ${
                  splitViewMode ? 'w-full lg:w-1/2 border-r border-slate-200 dark:border-slate-800' : 'w-full'
                } ${mobileEditorTab === 'preview' ? 'hidden lg:block' : 'block'}`}
              >
                {/* Dynamic Toggle: With GST vs Without GST */}
                <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Tax Calculation Mode
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {formData.isGstInvoice
                        ? 'GST Applicable: Auto-calculates CGST/SGST (Intra) or IGST (Inter)'
                        : 'Non-GST: Simple subtotaling with zero tax lines'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs ${
                        !formData.isGstInvoice ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400'
                      }`}
                    >
                      Without GST
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, isGstInvoice: !formData.isGstInvoice })}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        formData.isGstInvoice ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          formData.isGstInvoice ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                    <span
                      className={`text-xs ${
                        formData.isGstInvoice ? 'font-bold text-blue-600 dark:text-blue-400' : 'text-slate-400'
                      }`}
                    >
                      With GST
                    </span>
                  </div>
                </div>

                {/* Grid 1: Basic Invoice Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Invoice Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.invoiceNumber || ''}
                      onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Invoice Date *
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
                      Payment Due Date
                    </label>
                    <input
                      type="date"
                      value={formData.dueDate || ''}
                      onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Grid 2: Client Profile Select & Dynamic Onboarding */}
                <div className="bg-slate-50 dark:bg-slate-800/40 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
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
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Client GSTIN (15 Digits)
                      </label>
                      <input
                        type="text"
                        value={formData.clientGstin || ''}
                        onChange={(e) => setFormData({ ...formData, clientGstin: e.target.value.toUpperCase() })}
                        placeholder="27AABCZ9876K1Z2"
                        className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Place of Supply (State)
                      </label>
                      <select
                        value={formData.clientState || company.state}
                        onChange={(e) => {
                          const match = INDIAN_STATES.find((s) => s.name === e.target.value);
                          const code = match ? match.code : company.stateCode;
                          const isIntra = code.trim() === company.stateCode.trim();
                          setFormData({
                            ...formData,
                            clientState: e.target.value,
                            clientStateCode: code,
                            placeOfSupply: `${code}-${e.target.value}`,
                            supplyType: isIntra ? 'intra-state' : 'inter-state',
                          });
                        }}
                        className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.name}>
                            {st.name} ({st.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Billing Address
                      </label>
                      <input
                        type="text"
                        value={formData.clientAddress || ''}
                        onChange={(e) => setFormData({ ...formData, clientAddress: e.target.value })}
                        className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Line Items Section */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                      Line Items & SAC Accounting
                    </h4>
                    <div className="flex items-center gap-2">
                      <PackagePicker
                        packages={packages}
                        onSelectPackage={handleApplyPackage}
                      />
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="px-2.5 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 rounded-md hover:bg-blue-100 flex items-center gap-1 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Item</span>
                      </button>
                    </div>
                  </div>

                  <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-3 w-8">#</th>
                          <th className="py-2 px-3 min-w-[180px]">Description & SAC</th>
                          <th className="py-2 px-3 w-16">Qty</th>
                          <th className="py-2 px-3 w-20">Unit</th>
                          <th className="py-2 px-3 w-24">Price (₹)</th>
                          {formData.isGstInvoice && <th className="py-2 px-3 w-16">Tax%</th>}
                          <th className="py-2 px-3 text-right w-24">Total</th>
                          <th className="py-2 px-2 w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {formData.items?.map((item, index) => {
                          const calc = calculateLineItem(
                            item,
                            Boolean(formData.isGstInvoice),
                            company.stateCode,
                            formData.clientStateCode || company.stateCode
                          );

                          return (
                            <tr key={item.id}>
                              <td className="py-2 px-3 font-mono text-slate-400">{index + 1}</td>
                              <td className="py-2 px-3 space-y-1">
                                <input
                                  type="text"
                                  required
                                  value={item.description}
                                  onChange={(e) => handleUpdateItem(index, 'description', e.target.value)}
                                  placeholder="Service item..."
                                  className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                                />
                                <select
                                  value={item.hsnSac || '998314'}
                                  onChange={(e) => handleUpdateItem(index, 'hsnSac', e.target.value)}
                                  className="text-[10px] py-0.5 px-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 w-full"
                                >
                                  {COMMON_IT_SAC_CODES.map((sac) => (
                                    <option key={sac.sac} value={sac.sac}>
                                      {sac.sac} - {sac.name}
                                    </option>
                                  ))}
                                </select>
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
                                  value={item.unit || 'sprint'}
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
                              {formData.isGstInvoice && (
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
                                {formatINR(calc.totalAmount)}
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

                {/* Notes and Terms */}
                <div className="space-y-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300">
                    Payment Terms & Notes
                  </label>
                  <textarea
                    rows={2}
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Notes for client..."
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
                  />
                </div>

                {/* Left Pane Submit Strip */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500">Grand Total: </span>
                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                      {formatINR(currentTotals.grandTotal)}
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
                      Save & Issue Invoice
                    </button>
                  </div>
                </div>
              </form>

              {/* Right Pane: Live Pixel-Perfect Document Preview */}
              {splitViewMode && (
                <div
                  className={`w-full lg:w-1/2 bg-slate-100 dark:bg-slate-950 p-3 sm:p-6 overflow-y-auto flex justify-center ${
                    mobileEditorTab === 'form' ? 'hidden lg:flex' : 'flex'
                  }`}
                >
                  <div className="bg-white text-slate-900 w-full max-w-[560px] p-4 sm:p-6 rounded-lg shadow-sm border border-slate-200/80 space-y-4 text-[11px] select-text">
                    {/* Header */}
                    <div className="flex flex-col min-[420px]:flex-row justify-between items-start gap-2 border-b border-slate-200 pb-3">
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold text-slate-900 tracking-tight break-words">
                          {company.name}
                        </h4>
                        <p className="text-[10px] text-slate-500">{company.addressLine1}, {company.city}</p>
                        <p className="text-[10px] text-slate-600 font-mono break-all">
                          GSTIN: {company.gstin} · State: {company.stateCode}
                        </p>
                      </div>

                      <div className="min-[420px]:text-right shrink-0">
                        <span className="inline-block px-2 py-0.5 bg-slate-900 text-white text-[9px] font-bold rounded">
                          {formData.isGstInvoice ? 'TAX INVOICE' : 'COMMERCIAL INVOICE'}
                        </span>
                        <p className="font-mono font-bold text-slate-900 mt-1">
                          {formData.invoiceNumber || 'INV-001'}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono">Date: {formData.date}</p>
                      </div>
                    </div>

                    {/* Billed To Details */}
                    <div className="bg-slate-50 p-2.5 rounded border border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[10px]">
                      <div className="min-w-0">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[9px]">
                          Billed To
                        </span>
                        <p className="font-semibold text-slate-900 mt-0.5 break-words">{formData.clientName || 'Client Name'}</p>
                        <p className="text-slate-600 truncate">{formData.clientAddress || 'Address'}</p>
                        <p className="text-slate-600 font-mono break-all">GSTIN: {formData.clientGstin || 'Unregistered'}</p>
                      </div>
                      <div className="min-w-0">
                        <span className="font-bold text-slate-700 uppercase tracking-wider text-[9px]">
                          Tax Attributes
                        </span>
                        <p className="text-slate-600 mt-0.5">Place of Supply: {formData.placeOfSupply}</p>
                        <p className="text-slate-600 font-medium">Supply: {currentTotals.supplyType.toUpperCase()}</p>
                        <p className="text-slate-600">Due: {formData.dueDate}</p>
                      </div>
                    </div>

                    {/* Items table */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[10px] border border-slate-200 min-w-[420px]">
                        <thead className="bg-slate-100 text-slate-700 font-semibold border-b border-slate-200">
                          <tr>
                            <th className="p-1.5 w-6">#</th>
                            <th className="p-1.5">Description</th>
                            <th className="p-1.5 w-12">SAC</th>
                            <th className="p-1.5 w-10 text-right">Qty</th>
                            <th className="p-1.5 w-14 text-right">Price</th>
                            {formData.isGstInvoice && <th className="p-1.5 w-10 text-right">Tax%</th>}
                            <th className="p-1.5 w-16 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {currentTotals.calculatedItems.map((it, idx) => (
                            <tr key={it.id}>
                              <td className="p-1.5 font-mono text-slate-400">{idx + 1}</td>
                              <td className="p-1.5 font-medium text-slate-800">{it.description || 'Service deliverable'}</td>
                              <td className="p-1.5 font-mono text-slate-500">{it.hsnSac || '998314'}</td>
                              <td className="p-1.5 font-mono text-right">{it.quantity}</td>
                              <td className="p-1.5 font-mono text-right whitespace-nowrap">{formatINR(it.unitPrice)}</td>
                              {formData.isGstInvoice && <td className="p-1.5 font-mono text-right">{it.taxRate}%</td>}
                              <td className="p-1.5 font-mono font-medium text-right whitespace-nowrap">{formatINR(it.totalAmount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* HSN Summary (if GST) */}
                    {formData.isGstInvoice && (
                      <div className="bg-slate-50 p-2 rounded border border-slate-200 text-[9.5px]">
                        <span className="font-bold text-slate-700 block mb-1">
                          SAC Tax Liability Breakdown
                        </span>
                        <div className="flex flex-col min-[420px]:flex-row justify-between gap-1 text-slate-600 font-mono">
                          <span>Taxable Value: {formatINR(currentTotals.taxableAmount)}</span>
                          {currentTotals.supplyType === 'intra-state' ? (
                            <span>CGST: {formatINR(currentTotals.cgstTotal)} | SGST: {formatINR(currentTotals.sgstTotal)}</span>
                          ) : (
                            <span>IGST: {formatINR(currentTotals.igstTotal)}</span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Financial Grand Total */}
                    <div className="flex flex-col min-[420px]:flex-row justify-between items-stretch min-[420px]:items-start gap-3 pt-1">
                      <div className="max-w-[280px]">
                        <span className="text-[9px] font-bold text-slate-600 uppercase">Amount in Words:</span>
                        <p className="text-[10px] text-slate-600 font-mono leading-tight">{currentTotals.amountInWords}</p>
                      </div>
                      <div className="w-full min-[420px]:w-44 space-y-1 text-right font-mono text-[10px] shrink-0">
                        <div className="flex justify-between text-slate-600">
                          <span>Taxable:</span>
                          <span>{formatINR(currentTotals.taxableAmount)}</span>
                        </div>
                        {formData.isGstInvoice && (
                          <div className="flex justify-between text-slate-600">
                            <span>GST Total:</span>
                            <span>{formatINR(currentTotals.totalTax)}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-xs font-bold text-slate-900 border-t border-slate-300 pt-1">
                          <span>Grand Total:</span>
                          <span className="text-blue-600">{formatINR(currentTotals.grandTotal)}</span>
                        </div>
                      </div>
                    </div>

                    {/* UPI QR & Bank block */}
                    <div className="border border-slate-200 rounded p-2.5 flex items-center justify-between gap-3 bg-slate-50">
                      <div className="flex flex-col min-[380px]:flex-row items-start min-[380px]:items-center gap-2.5 min-w-0">
                        {livePreviewQr ? (
                          <img
                            src={livePreviewQr}
                            alt="QR"
                            className="w-12 h-12 border border-slate-200 rounded bg-white p-0.5 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-slate-200 flex items-center justify-center rounded shrink-0">
                            <QrCode className="w-5 h-5 text-slate-400" />
                          </div>
                        )}
                        <div className="text-[9px] min-w-0 break-words">
                          <p className="font-bold text-slate-800">Scan & Pay via UPI</p>
                          <p className="text-slate-600 font-mono">Bank: {company.bankName || 'HDFC Bank Ltd.'}</p>
                          <p className="text-slate-600 font-mono break-all">A/C: {company.bankAccountNo || '50200048192841'} · IFSC: {company.bankIfsc || 'HDFC0001234'}</p>
                          <p className="text-slate-700 font-mono font-medium break-all">VPA: {company.upiId || 'xyperis.tech@hdfcbank'}</p>
                        </div>
                      </div>
                    </div>

                    {/* Authority Signatures: Client Signature -> Company Seal -> Both Founders (2 columns) */}
                    <div className="border border-slate-200 rounded overflow-hidden bg-white">
                      {/* 1. Client Signature */}
                      <div className="p-2.5 bg-slate-50 border-b border-slate-200 text-[9px]">
                        <p className="font-bold text-slate-900 uppercase tracking-wide">Client Signature & Acknowledgement</p>
                        <div className="flex flex-wrap items-end gap-x-4 gap-y-2 mt-3 text-slate-600 font-mono">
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

                      {/* 2. Xyperis Tech Company Seal */}
                      <div className="p-2.5 flex justify-center border-b border-slate-200">
                        <div className="border-2 border-dashed border-slate-400 rounded px-4 py-1.5 text-center bg-slate-50">
                          <p className="text-[8px] font-bold text-slate-600">[ Company Seal / Stamp ]</p>
                          <p className="text-[9.5px] font-bold text-slate-900 mt-0.5 uppercase">{company.name || 'Xyperis Pvt. Ltd.'}</p>
                          <p className="text-[7px] text-slate-400">Official Corporate Seal</p>
                        </div>
                      </div>

                      {/* 3. Founders & Authorized Signatories (Same Div, 2 Columns) */}
                      <div className="p-2.5 grid grid-cols-2 gap-3 sm:gap-4 items-start">
                        {getCompanyAuthorities(company).map((auth, idx) => {
                          const isRight = idx % 2 === 1;
                          return (
                            <div
                              key={auth.id}
                              className={`min-w-0 ${isRight ? 'text-right' : 'text-left'} space-y-0.5 ${idx >= 2 ? 'pt-2 border-t border-slate-100' : ''}`}
                            >
                              <p className="font-bold text-[9px] text-slate-900 break-words">For {company.name || 'Xyperis Pvt. Ltd.'}</p>
                              <div className={`h-6 flex items-end ${isRight ? 'justify-end' : ''}`}>
                                <div className="w-full max-w-[112px] border-b border-slate-300 border-dashed" />
                              </div>
                              <p className="font-bold text-[9px] text-slate-900 break-words">
                                {auth.name}{auth.position ? ` (${auth.position})` : ''}
                              </p>
                              {auth.din && (
                                <p className="text-[7.5px] font-mono text-slate-600 break-all">DIN: {auth.din}</p>
                              )}
                              <p className="text-[8px] text-slate-500">Authorized Signatory</p>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <p className="text-[8.5px] text-slate-400 text-center italic">
                      This is a digitally validated tax invoice officially issued by {company.name || 'Xyperis Pvt. Ltd.'}. Valid under GST IT Act.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FULL PRINT & MODAL PREVIEW */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[95dvh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-3 sm:p-3.5 px-3.5 sm:px-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/80">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {previewInvoice.invoiceNumber} · Print & PDF Preview
                </span>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <button
                  onClick={() => downloadInvoicePdf(previewInvoice, company)}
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
                  onClick={() => setPreviewInvoice(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-3 sm:p-6 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex justify-center">
              <div className="bg-white text-slate-900 w-full max-w-3xl p-4 sm:p-8 rounded-xl shadow-xs border border-slate-200 space-y-5 sm:space-y-6 print-page">
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between items-start gap-3 border-b border-slate-200 pb-4 sm:pb-5">
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 break-words">
                      {company.name}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">{company.tagline}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {company.addressLine1}, {company.city}, {company.state} - {company.pincode}
                    </p>
                    <p className="text-xs text-slate-600 font-mono mt-0.5 break-all">
                      GSTIN: {company.gstin} | PAN: {company.pan}
                    </p>
                  </div>
                  <div className="sm:text-right shrink-0">
                    <span className="text-xs font-mono font-bold px-2.5 py-1 bg-slate-900 text-white rounded">
                      {previewInvoice.isGstInvoice ? 'TAX INVOICE' : 'COMMERCIAL INVOICE'}
                    </span>
                    <p className="text-sm font-mono font-bold text-slate-900 mt-2">
                      {previewInvoice.invoiceNumber}
                    </p>
                    <p className="text-xs text-slate-500 font-mono">Date: {previewInvoice.date}</p>
                    <p className="text-xs text-slate-500 font-mono">Due: {previewInvoice.dueDate}</p>
                  </div>
                </div>

                {/* Recipient */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 text-xs bg-slate-50 p-3.5 sm:p-4 rounded-lg border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Billed To (Recipient)
                    </span>
                    <p className="font-semibold text-slate-900 mt-1">{previewInvoice.clientName}</p>
                    <p className="text-slate-600">{previewInvoice.clientAddress}</p>
                    <p className="text-slate-600">
                      {previewInvoice.clientCity}, {previewInvoice.clientState} (Code: {previewInvoice.clientStateCode})
                    </p>
                    <p className="text-slate-700 font-mono mt-0.5">
                      GSTIN: {previewInvoice.clientGstin || 'Unregistered Recipient'}
                    </p>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Invoice Attributes
                    </span>
                    <p className="text-slate-600 mt-1">
                      Place of Supply: <strong>{previewInvoice.placeOfSupply}</strong>
                    </p>
                    <p className="text-slate-600">
                      Supply Nature: <strong>{previewInvoice.supplyType.toUpperCase()}</strong>
                    </p>
                    <p className="text-slate-600">
                      Payment Status: <strong className="capitalize">{previewInvoice.status}</strong>
                    </p>
                  </div>
                </div>

                {/* Items */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border border-slate-200 min-w-[520px]">
                    <thead className="bg-slate-100 font-semibold text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="p-2 w-8">#</th>
                        <th className="p-2">Description</th>
                        <th className="p-2 w-16">SAC</th>
                        <th className="p-2 w-14 text-right">Qty</th>
                        <th className="p-2 w-20 text-right">Rate</th>
                        {previewInvoice.isGstInvoice && <th className="p-2 w-16 text-right">Tax %</th>}
                        <th className="p-2 w-24 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {previewInvoice.items.map((it, idx) => {
                        const calc = calculateLineItem(
                          it,
                          previewInvoice.isGstInvoice,
                          company.stateCode,
                          previewInvoice.clientStateCode
                        );
                        return (
                          <tr key={it.id}>
                            <td className="p-2 font-mono text-slate-400">{idx + 1}</td>
                            <td className="p-2 text-slate-800">{it.description}</td>
                            <td className="p-2 font-mono text-slate-500">{it.hsnSac || '-'}</td>
                            <td className="p-2 font-mono text-right whitespace-nowrap">
                              {it.quantity} {it.unit}
                            </td>
                            <td className="p-2 font-mono text-right whitespace-nowrap">{formatINR(it.unitPrice)}</td>
                            {previewInvoice.isGstInvoice && (
                              <td className="p-2 font-mono text-right">{it.taxRate}%</td>
                            )}
                            <td className="p-2 font-mono font-medium text-right whitespace-nowrap">{formatINR(calc.totalAmount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Structured Tax Breakdown */}
                {previewInvoice.isGstInvoice && (
                  <div className="border border-slate-200 rounded p-3 bg-slate-50 text-[11px] overflow-x-auto">
                    <span className="font-bold text-slate-700 block mb-1">
                      HSN / SAC Tax Liability Summary
                    </span>
                    <table className="w-full text-left min-w-[380px]">
                      <thead>
                        <tr className="text-slate-500 border-b border-slate-200">
                          <th className="py-1">SAC Code</th>
                          <th className="py-1 text-right">Taxable Value</th>
                          {previewInvoice.supplyType === 'intra-state' ? (
                            <>
                              <th className="py-1 text-right">CGST (9%)</th>
                              <th className="py-1 text-right">SGST (9%)</th>
                            </>
                          ) : (
                            <th className="py-1 text-right">IGST (18%)</th>
                          )}
                          <th className="py-1 text-right">Total Tax</th>
                        </tr>
                      </thead>
                      <tbody>
                        {generateHsnSummary(
                          previewInvoice.items,
                          true,
                          company.stateCode,
                          previewInvoice.clientStateCode
                        ).map((row) => (
                          <tr key={row.hsnSac} className="font-mono">
                            <td className="py-1">{row.hsnSac}</td>
                            <td className="py-1 text-right">{formatINR(row.taxableValue)}</td>
                            {previewInvoice.supplyType === 'intra-state' ? (
                              <>
                                <td className="py-1 text-right">{formatINR(row.cgstAmount)}</td>
                                <td className="py-1 text-right">{formatINR(row.sgstAmount)}</td>
                              </>
                            ) : (
                              <td className="py-1 text-right">{formatINR(row.igstAmount)}</td>
                            )}
                            <td className="py-1 text-right">{formatINR(row.totalTax)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Totals */}
                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-start gap-4 text-xs pt-2">
                  <div className="max-w-xs space-y-1">
                    <p className="font-bold text-slate-700">Amount in Words:</p>
                    <p className="text-slate-600 font-mono text-[11px]">{previewInvoice.amountInWords}</p>
                  </div>
                  <div className="w-full sm:w-64 space-y-1.5 text-right font-mono text-xs shrink-0">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Taxable Value:</span>
                      <span>{formatINR(previewInvoice.taxableAmount)}</span>
                    </div>
                    {previewInvoice.isGstInvoice && (
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total GST:</span>
                        <span>{formatINR(previewInvoice.totalTax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-base font-bold text-slate-900 border-t border-slate-300 pt-1">
                      <span>Grand Total:</span>
                      <span className="text-blue-600">{formatINR(previewInvoice.grandTotal)}</span>
                    </div>
                  </div>
                </div>

                {/* Bank Details & QR */}
                <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 text-xs">
                  <div className="flex flex-col min-[420px]:flex-row items-start min-[420px]:items-center gap-3 sm:gap-4">
                    {fullPreviewQr ? (
                      <img
                        src={fullPreviewQr}
                        alt="UPI Payment QR Code"
                        className="w-16 h-16 border border-slate-200 rounded bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 bg-slate-200 flex items-center justify-center shrink-0">
                        <QrCode className="w-6 h-6 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0 break-words">
                      <p className="font-bold text-slate-900">Scan & Pay via UPI / Bank Wire</p>
                      <p className="text-slate-600 mt-0.5">Bank: {company.bankName || 'HDFC Bank Ltd.'} · {company.bankBranch || 'Koramangala, Bengaluru'}</p>
                      <p className="text-slate-600 font-mono break-all">A/C: {company.bankAccountNo || '50200048192841'} · IFSC: {company.bankIfsc || 'HDFC0001234'}</p>
                      <p className="text-slate-700 font-mono font-medium break-all">UPI VPA: {company.upiId || 'xyperis.tech@hdfcbank'}</p>
                    </div>
                  </div>
                </div>

                {/* Authority Signatures: Client Signature -> Company Seal -> Both Founders (2 columns) */}
                <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                  {/* 1. Client Signature */}
                  <div className="p-3.5 bg-slate-50 border-b border-slate-200 text-xs">
                    <p className="font-bold text-slate-900 uppercase tracking-wide">Client Signature & Acknowledgement</p>
                    <div className="flex flex-wrap items-end gap-x-6 gap-y-2 mt-4 text-slate-600 font-mono text-[11px]">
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

                  {/* 2. Xyperis Tech Company Seal */}
                  <div className="p-4 flex justify-center border-b border-slate-200">
                    <div className="border-2 border-dashed border-slate-400 rounded-lg px-6 py-2.5 text-center bg-slate-50">
                      <p className="text-[10px] font-bold text-slate-600">[ Company Seal / Stamp ]</p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5 uppercase">{company.name || 'Xyperis Pvt. Ltd.'}</p>
                      <p className="text-[9px] text-slate-400">Official Corporate Seal</p>
                    </div>
                  </div>

                  {/* 3. Founders & Authorized Signatories (Same Div, 2 Columns) */}
                  <div className="p-3 sm:p-4 grid grid-cols-2 gap-3 sm:gap-6 items-start">
                    {getCompanyAuthorities(company).map((auth, idx) => {
                      const isRight = idx % 2 === 1;
                      return (
                        <div
                          key={auth.id}
                          className={`min-w-0 ${isRight ? 'text-right' : 'text-left'} space-y-1 ${idx >= 2 ? 'pt-3 border-t border-slate-100' : ''}`}
                        >
                          <p className="font-bold text-[11px] sm:text-xs text-slate-900 break-words">For {company.name || 'Xyperis Pvt. Ltd.'}</p>
                          <div className={`h-9 flex items-end ${isRight ? 'justify-end' : ''}`}>
                            <div className="w-44 max-w-full border-b border-slate-400 border-dashed" />
                          </div>
                          <p className="font-bold text-[11px] sm:text-xs text-slate-900 break-words">
                            {auth.name}{auth.position ? ` (${auth.position})` : ''}
                          </p>
                          {auth.din && (
                            <p className="text-[10px] font-mono text-slate-600 break-all">DIN: {auth.din}</p>
                          )}
                          <p className="text-[10px] text-slate-500">Authorized Signatory</p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 text-center italic pt-1 border-t border-slate-100">
                  This is a digitally validated tax invoice officially issued by {company.name || 'Xyperis Pvt. Ltd.'}. Valid under Section 65B of Indian Evidence Act and GST Law.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RECORD PAYMENT MODAL */}
      {paymentModalInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Record Settlement: {paymentModalInvoice.invoiceNumber}
                </h3>
                <p className="text-xs text-slate-500">Client: {paymentModalInvoice.clientName}</p>
              </div>
              <button
                onClick={() => setPaymentModalInvoice(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 space-y-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl flex justify-between border border-slate-200 dark:border-slate-700/80">
                <div>
                  <span className="text-[10px] text-slate-500">Invoice Total</span>
                  <p className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatINR(paymentModalInvoice.grandTotal)}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500">Already Received</span>
                  <p className="font-mono font-semibold text-emerald-600">
                    {formatINR(paymentModalInvoice.payments.reduce((s, p) => s + p.amount, 0))}
                  </p>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Payment Amount Received (₹) *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  max={paymentModalInvoice.grandTotal}
                  value={paymentForm.amount || 0}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentForm.paymentDate || ''}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentForm.paymentMode || 'NEFT/RTGS'}
                    onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="NEFT/RTGS">NEFT / RTGS Wire</option>
                    <option value="UPI">UPI Instant</option>
                    <option value="Card">Credit / Debit Card</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bank Reference / UTR Number
                </label>
                <input
                  type="text"
                  required
                  value={paymentForm.referenceNo || ''}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                  placeholder="e.g. HDFCR20260214890123"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalInvoice(null)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs"
                >
                  Record Settlement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
