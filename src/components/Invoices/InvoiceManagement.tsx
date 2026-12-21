import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Download,
  Printer,
  Eye,
  CreditCard,
  Trash2,
  Edit2,
  X,
  Columns2,
  ArrowLeft,
  Copy,
  Mail,
  MessageCircle,
  CheckCircle2,
  AlertCircle,
  Receipt,
  Ban,
} from 'lucide-react';
import {
  Invoice,
  Client,
  CompanyProfile,
  LineItem,
  PaymentRecord,
  ServicePackage,
  TaxMode,
} from '../../types';
import { PackagePicker } from '../Packages/PackagePicker';
import { COMMON_IT_SAC_CODES, INDIAN_STATES } from '../../data/indianStates';
import {
  calculateLineItem,
  computeInvoiceFinancials,
  deriveInvoiceStatus,
  formatINR,
  generateNextInvoiceNumber,
  generateNextReceiptNumber,
  getInvoiceBalanceDue,
  getInvoicePaidAmount,
} from '../../services/gstCalculator';
import {
  downloadInvoicePdf,
  downloadPaymentReceiptPdf,
  generateUpiString,
} from '../../services/pdfGenerator';
import { SearchableClientSelect } from '../Clients/SearchableClientSelect';
import { InvoicePreviewSheet } from './InvoicePreviewSheet';

interface InvoiceManagementProps {
  invoices: Invoice[];
  clients: Client[];
  company: CompanyProfile;
  packages?: ServicePackage[];
  viewMode: 'list' | 'create';
  onChangeViewMode: (mode: 'list' | 'create') => void;
  externalSearchQuery?: string;
  onClearExternalSearch?: () => void;
  onSaveInvoice: (invoice: Invoice) => void;
  onDeleteInvoice: (invoiceId: string) => void;
  onSaveClient?: (client: Client) => void;
  onNavigateCompany?: () => void;
  initialCreateClient?: Client | null;
  onClearInitialClient?: () => void;
  initialCreatePackage?: ServicePackage | null;
  onClearInitialPackage?: () => void;
}

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  draft: {
    label: 'Draft',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700',
  },
  unpaid: {
    label: 'Unpaid',
    className:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/40',
  },
  partially_paid: {
    label: 'Partially Paid',
    className:
      'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/40',
  },
  paid: {
    label: 'Paid',
    className:
      'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/40',
  },
  overdue: {
    label: 'Overdue',
    className:
      'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 border border-rose-200/70 dark:border-rose-800/40',
  },
  cancelled: {
    label: 'Cancelled',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700 line-through',
  },
};

function buildFreshInvoiceForm(
  invoices: Invoice[],
  company: CompanyProfile,
  prefillClient?: Client,
  prefillPackage?: ServicePackage
): Partial<Invoice> {
  const today = new Date().toISOString().split('T')[0];
  const dueDays = prefillClient?.paymentTermsDays ?? 15;
  const dueDate = new Date(Date.now() + dueDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
  const isGst = prefillPackage ? prefillPackage.isGstApplicable : Boolean(company.gstin);
  const stateCode = prefillClient?.stateCode || company.stateCode || '33';
  const stateName = prefillClient?.state || company.state || 'Tamil Nadu';
  const isIntra = stateCode.trim() === (company.stateCode || '').trim();

  const items: LineItem[] = prefillPackage
    ? prefillPackage.items.map((item, idx) => ({
        ...item,
        id: `item_${Date.now()}_${idx}`,
        name: item.name || item.description,
        taxRate: isGst ? item.taxRate : 0,
      }))
    : [
        {
          id: `item_${Date.now()}`,
          name: '',
          description: '',
          hsnSac: '998314',
          quantity: 1,
          unit: 'project',
          unitPrice: 0,
          discountPercent: 0,
          taxRate: isGst ? 18 : 0,
        },
      ];

  return {
    id: `inv_${Date.now()}`,
    invoiceNumber: generateNextInvoiceNumber(invoices, today, company.invoicePrefix),
    date: today,
    dueDate,
    projectName: '',
    referenceNumber: '',
    clientId: prefillClient?.id || '',
    clientName: prefillClient?.companyName || '',
    clientContactPerson: prefillClient?.contactPerson || '',
    clientEmail: prefillClient?.email || '',
    clientPhone: prefillClient?.phone || '',
    clientGstin: prefillClient?.gstin || '',
    clientAddress: prefillClient?.billingAddress || '',
    clientCity: prefillClient?.city || '',
    clientState: stateName,
    clientStateCode: stateCode,
    clientPincode: prefillClient?.pincode || '',
    clientCountry: prefillClient?.country || 'India',
    placeOfSupply: `${stateCode}-${stateName}`,
    isGstInvoice: isGst,
    taxMode: isGst ? (isIntra ? 'cgst_sgst' : 'igst') : 'none',
    supplyType: !isGst ? 'non-gst' : isIntra ? 'intra-state' : 'inter-state',
    reverseCharge: false,
    items,
    overallDiscount: 0,
    overallDiscountType: 'flat',
    additionalCharges: 0,
    additionalChargesLabel: 'Additional Charges',
    advanceAmount: 0,
    paymentMethod: 'NEFT/RTGS',
    status: 'unpaid',
    payments: [],
    notes: prefillPackage?.notes || company.defaultInvoiceNotes || '',
    termsAndConditions: prefillPackage?.termsAndConditions || company.defaultTerms || '',
    createdAt: new Date().toISOString(),
  };
}

function buildShareLinks(inv: Invoice, company: CompanyProfile) {
  const balance = getInvoiceBalanceDue(inv);
  const compName = company.name?.trim() || 'XYPERIS TECH PRIVATE LIMITED';
  const summary = [
    `Hello ${inv.clientContactPerson || inv.clientName},`,
    '',
    `Please find the invoice details from ${compName}:`,
    `Invoice No: ${inv.invoiceNumber}`,
    `Date: ${inv.date} | Due Date: ${inv.dueDate}`,
    inv.projectName ? `Project: ${inv.projectName}` : '',
    `Total Amount: ${formatINR(inv.grandTotal)}`,
    `Balance Due: ${formatINR(balance)}`,
    company.upiId ? `UPI ID: ${company.upiId}` : '',
    '',
    `Thank you!`,
    compName,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  const phoneDigits = (inv.clientPhone || '').replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(summary)}`;
  const emailUrl = `mailto:${encodeURIComponent(inv.clientEmail || '')}?subject=${encodeURIComponent(
    `Invoice ${inv.invoiceNumber} from ${compName}`
  )}&body=${encodeURIComponent(summary)}`;
  return { whatsappUrl, emailUrl };
}

export const InvoiceManagement: React.FC<InvoiceManagementProps> = ({
  invoices,
  clients,
  company,
  packages = [],
  viewMode,
  onChangeViewMode,
  externalSearchQuery,
  onClearExternalSearch,
  onSaveInvoice,
  onDeleteInvoice,
  onSaveClient,
  onNavigateCompany,
  initialCreateClient,
  onClearInitialClient,
  initialCreatePackage,
  onClearInitialPackage,
}) => {
  // List filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [clientFilter, setClientFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Editor & modals
  const [splitViewMode, setSplitViewMode] = useState(true);
  const [mobileEditorTab, setMobileEditorTab] = useState<'form' | 'preview'>('form');
  const [editingExistingId, setEditingExistingId] = useState<string | null>(null);
  const [recordAdvanceOnSave, setRecordAdvanceOnSave] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [formError, setFormError] = useState('');

  // Full preview modal & payment modal
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [paymentModalInvoiceId, setPaymentModalInvoiceId] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    invoice: Invoice;
    payment: PaymentRecord;
  } | null>(null);

  // QR codes
  const [livePreviewQr, setLivePreviewQr] = useState('');
  const [fullPreviewQr, setFullPreviewQr] = useState('');

  // Form state
  const [formData, setFormData] = useState<Partial<Invoice>>(() =>
    buildFreshInvoiceForm(invoices, company)
  );

  // Payment form state
  const [paymentForm, setPaymentForm] = useState<{
    amount: string;
    paymentDate: string;
    paymentMode: PaymentRecord['paymentMode'];
    referenceNo: string;
    notes: string;
  }>({
    amount: '',
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMode: 'NEFT/RTGS',
    referenceNo: '',
    notes: '',
  });
  const [paymentError, setPaymentError] = useState('');

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Sync external search query from Header
  useEffect(() => {
    if (externalSearchQuery) {
      setSearchQuery(externalSearchQuery);
      onClearExternalSearch?.();
    }
  }, [externalSearchQuery]);

  // Handle prefill client/package navigations
  useEffect(() => {
    if (initialCreateClient) {
      setEditingExistingId(null);
      setRecordAdvanceOnSave(false);
      setFormError('');
      setFormData(buildFreshInvoiceForm(invoices, company, initialCreateClient));
      setMobileEditorTab('form');
      onChangeViewMode('create');
      onClearInitialClient?.();
    }
  }, [initialCreateClient]);

  useEffect(() => {
    if (initialCreatePackage) {
      setEditingExistingId(null);
      setRecordAdvanceOnSave(false);
      setFormError('');
      setFormData(buildFreshInvoiceForm(invoices, company, undefined, initialCreatePackage));
      setMobileEditorTab('form');
      onChangeViewMode('create');
      onClearInitialPackage?.();
    }
  }, [initialCreatePackage]);

  // Reset form with fresh unique invoice number whenever entering create mode cleanly
  const openCreateNew = () => {
    setEditingExistingId(null);
    setRecordAdvanceOnSave(false);
    setFormError('');
    setFormData(buildFreshInvoiceForm(invoices, company));
    setMobileEditorTab('form');
    onChangeViewMode('create');
  };

  // Live financial calculations
  const activeTaxMode: TaxMode = formData.taxMode || (formData.isGstInvoice ? 'gst' : 'none');
  const currentTotals = useMemo(
    () =>
      computeInvoiceFinancials({
        items: formData.items || [],
        isGstEnabled: activeTaxMode !== 'none',
        taxMode: activeTaxMode,
        companyStateCode: company.stateCode,
        clientStateCode: formData.clientStateCode || company.stateCode,
        overallDiscount: Number(formData.overallDiscount) || 0,
        overallDiscountType: formData.overallDiscountType || 'flat',
        additionalCharges: Number(formData.additionalCharges) || 0,
      }),
    [
      formData.items,
      activeTaxMode,
      company.stateCode,
      formData.clientStateCode,
      formData.overallDiscount,
      formData.overallDiscountType,
      formData.additionalCharges,
    ]
  );

  const liveInvoiceObject: Partial<Invoice> = {
    ...formData,
    isGstInvoice: activeTaxMode !== 'none',
    taxMode: activeTaxMode,
    supplyType: currentTotals.supplyType,
    subtotal: currentTotals.subtotal,
    totalDiscount: currentTotals.totalDiscount,
    taxableAmount: currentTotals.taxableAmount,
    cgstTotal: currentTotals.cgstTotal,
    sgstTotal: currentTotals.sgstTotal,
    igstTotal: currentTotals.igstTotal,
    totalTax: currentTotals.totalTax,
    additionalCharges: currentTotals.additionalCharges,
    grandTotal: currentTotals.grandTotal,
    amountInWords: currentTotals.amountInWords,
  };

  const existingPaidInEditor = getInvoicePaidAmount({ payments: formData.payments || [] });
  const advanceInput = Math.max(0, Number(formData.advanceAmount) || 0);
  const projectedBalance = Math.max(
    0,
    Math.round(
      (currentTotals.grandTotal -
        existingPaidInEditor -
        (recordAdvanceOnSave && !editingExistingId ? advanceInput : 0)) *
        100
    ) / 100
  );

  // Update QR for live preview
  useEffect(() => {
    let active = true;
    async function loadQr() {
      if (viewMode !== 'create' || !company.upiId?.trim()) {
        setLivePreviewQr('');
        return;
      }
      try {
        const upi = generateUpiString(
          company.upiId.trim(),
          company.name || 'Payment',
          projectedBalance > 0 ? projectedBalance : currentTotals.grandTotal,
          formData.invoiceNumber || 'XP'
        );
        const QRCode = (await import('qrcode')).default;
        const url = await QRCode.toDataURL(upi, { margin: 1, width: 120 });
        if (active) setLivePreviewQr(url);
      } catch {
        if (active) setLivePreviewQr('');
      }
    }
    loadQr();
    return () => {
      active = false;
    };
  }, [viewMode, company.upiId, company.name, projectedBalance, currentTotals.grandTotal, formData.invoiceNumber]);

  // Update QR for full preview modal
  useEffect(() => {
    let active = true;
    async function loadQr() {
      if (!previewInvoice || !company.upiId?.trim()) {
        setFullPreviewQr('');
        return;
      }
      try {
        const bal = getInvoiceBalanceDue(previewInvoice);
        const upi = generateUpiString(
          company.upiId.trim(),
          company.name || 'Payment',
          bal > 0 ? bal : previewInvoice.grandTotal,
          previewInvoice.invoiceNumber
        );
        const QRCode = (await import('qrcode')).default;
        const url = await QRCode.toDataURL(upi, { margin: 1, width: 140 });
        if (active) setFullPreviewQr(url);
      } catch {
        if (active) setFullPreviewQr('');
      }
    }
    loadQr();
    return () => {
      active = false;
    };
  }, [previewInvoice, company.upiId, company.name]);

  const handleEditInvoice = (inv: Invoice) => {
    setEditingExistingId(inv.id);
    setRecordAdvanceOnSave(false);
    setFormError('');
    setFormData({
      ...inv,
      taxMode: inv.taxMode || (inv.isGstInvoice ? 'gst' : 'none'),
      overallDiscount: inv.overallDiscount || 0,
      overallDiscountType: inv.overallDiscountType || 'flat',
      additionalCharges: inv.additionalCharges || 0,
      additionalChargesLabel: inv.additionalChargesLabel || 'Additional Charges',
      clientCountry: inv.clientCountry || 'India',
    });
    setMobileEditorTab('form');
    onChangeViewMode('create');
  };

  const handleDuplicateInvoice = (inv: Invoice) => {
    const today = new Date().toISOString().split('T')[0];
    const nextNo = generateNextInvoiceNumber(invoices, today, company.invoicePrefix);
    const cloned: Invoice = {
      ...inv,
      id: `inv_${Date.now()}`,
      invoiceNumber: nextNo,
      date: today,
      dueDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      status: 'draft',
      payments: [],
      advanceAmount: 0,
      createdAt: new Date().toISOString(),
    };
    onSaveInvoice(cloned);
    showToast(`Duplicated as ${nextNo} (Draft)`);
  };

  const handleCancelInvoice = (inv: Invoice) => {
    const nextStatus = inv.status === 'cancelled' ? deriveInvoiceStatus({ ...inv, status: 'unpaid' }) : 'cancelled';
    onSaveInvoice({ ...inv, status: nextStatus });
    showToast(nextStatus === 'cancelled' ? `${inv.invoiceNumber} cancelled` : `${inv.invoiceNumber} restored`);
  };

  const handleClientSelect = (client: Client) => {
    const isIntra = (client.stateCode || '').trim() === (company.stateCode || '').trim();
    setFormData((prev) => ({
      ...prev,
      clientId: client.id,
      clientName: client.companyName,
      clientContactPerson: client.contactPerson || '',
      clientEmail: client.email || '',
      clientPhone: client.phone || '',
      clientGstin: client.gstin || '',
      clientAddress: client.billingAddress || '',
      clientCity: client.city || '',
      clientState: client.state || company.state,
      clientStateCode: client.stateCode || company.stateCode,
      clientPincode: client.pincode || '',
      clientCountry: client.country || 'India',
      placeOfSupply: `${client.stateCode}-${client.state}`,
      dueDate: new Date(Date.now() + (client.paymentTermsDays || 15) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      supplyType: prev.taxMode === 'none' ? 'non-gst' : isIntra ? 'intra-state' : 'inter-state',
    }));
  };

  const handleApplyPackage = (pkg: ServicePackage, mode: 'replace' | 'append') => {
    const useGst = mode === 'replace' ? pkg.isGstApplicable : activeTaxMode !== 'none';
    const newItems: LineItem[] = pkg.items.map((item, idx) => ({
      ...item,
      id: `item_${Date.now()}_${idx}`,
      name: item.name || item.description,
      taxRate: useGst ? item.taxRate : 0,
    }));

    setFormData((prev) => {
      if (mode === 'replace') {
        return {
          ...prev,
          isGstInvoice: pkg.isGstApplicable,
          taxMode: pkg.isGstApplicable ? 'gst' : 'none',
          items: newItems,
          notes: pkg.notes || prev.notes,
          termsAndConditions: pkg.termsAndConditions || prev.termsAndConditions,
        };
      }
      return {
        ...prev,
        items: [...(prev.items || []), ...newItems],
      };
    });
  };

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [
        ...(prev.items || []),
        {
          id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          description: '',
          hsnSac: '998314',
          quantity: 1,
          unit: 'project',
          unitPrice: 0,
          discountPercent: 0,
          taxRate: activeTaxMode === 'none' ? 0 : 18,
        },
      ],
    }));
  };

  const handleUpdateItem = (index: number, field: keyof LineItem, val: string | number) => {
    setFormData((prev) => {
      const updated = [...(prev.items || [])];
      if (!updated[index]) return prev;
      updated[index] = { ...updated[index], [field]: val };
      return { ...prev, items: updated };
    });
  };

  const handleRemoveItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      items: (prev.items || []).filter((_, i) => i !== index),
    }));
  };

  const handleSaveInvoiceAction = (targetStatus: 'draft' | 'unpaid') => {
    setFormError('');
    const invNo = (formData.invoiceNumber || '').trim();
    const clientName = (formData.clientName || '').trim();

    if (!invNo) {
      setFormError('Invoice Number is required.');
      return;
    }
    const duplicate = invoices.find(
      (i) => i.invoiceNumber.trim().toUpperCase() === invNo.toUpperCase() && i.id !== editingExistingId
    );
    if (duplicate) {
      setFormError(`Invoice number "${invNo}" already exists. Use a unique invoice number.`);
      return;
    }
    if (!clientName) {
      setFormError('Please select a client or enter the Client / Business Name.');
      return;
    }
    const items = formData.items || [];
    if (items.length === 0) {
      setFormError('Add at least one service or product item.');
      return;
    }
    const hasNamedItem = items.some((it) => (it.name || '').trim() || (it.description || '').trim());
    if (!hasNamedItem) {
      setFormError('Enter a name or description for at least one line item.');
      return;
    }

    let payments = [...(formData.payments || [])];
    if (
      !editingExistingId &&
      recordAdvanceOnSave &&
      advanceInput > 0 &&
      targetStatus !== 'draft'
    ) {
      payments = [
        ...payments,
        {
          id: `pay_${Date.now()}`,
          receiptNumber: generateNextReceiptNumber(invoices, formData.date),
          amount: Math.min(advanceInput, currentTotals.grandTotal),
          paymentDate: formData.date || new Date().toISOString().split('T')[0],
          paymentMode: (formData.paymentMethod as PaymentRecord['paymentMode']) || 'NEFT/RTGS',
          referenceNo: formData.referenceNumber || 'ADVANCE',
          notes: 'Advance payment received at invoice issue',
        },
      ];
    }

    const baseDraft: Invoice = {
      id: editingExistingId || formData.id || `inv_${Date.now()}`,
      invoiceNumber: invNo,
      date: formData.date || new Date().toISOString().split('T')[0],
      dueDate: formData.dueDate || formData.date || new Date().toISOString().split('T')[0],
      projectName: (formData.projectName || '').trim(),
      referenceNumber: (formData.referenceNumber || '').trim(),
      clientId: formData.clientId || 'manual',
      clientName,
      clientContactPerson: (formData.clientContactPerson || '').trim(),
      clientEmail: (formData.clientEmail || '').trim(),
      clientPhone: (formData.clientPhone || '').trim(),
      clientGstin: (formData.clientGstin || '').trim().toUpperCase(),
      clientAddress: (formData.clientAddress || '').trim(),
      clientCity: (formData.clientCity || '').trim(),
      clientState: formData.clientState || company.state,
      clientStateCode: formData.clientStateCode || company.stateCode,
      clientPincode: (formData.clientPincode || '').trim(),
      clientCountry: (formData.clientCountry || 'India').trim(),
      placeOfSupply:
        formData.placeOfSupply || `${formData.clientStateCode || company.stateCode}-${formData.clientState || company.state}`,
      isGstInvoice: activeTaxMode !== 'none',
      taxMode: activeTaxMode,
      supplyType: currentTotals.supplyType,
      reverseCharge: Boolean(formData.reverseCharge),
      items,
      subtotal: currentTotals.subtotal,
      totalDiscount: currentTotals.totalDiscount,
      overallDiscount: Number(formData.overallDiscount) || 0,
      overallDiscountType: formData.overallDiscountType || 'flat',
      additionalCharges: currentTotals.additionalCharges,
      additionalChargesLabel: formData.additionalChargesLabel || 'Additional Charges',
      taxableAmount: currentTotals.taxableAmount,
      cgstTotal: currentTotals.cgstTotal,
      sgstTotal: currentTotals.sgstTotal,
      igstTotal: currentTotals.igstTotal,
      totalTax: currentTotals.totalTax,
      grandTotal: currentTotals.grandTotal,
      advanceAmount: advanceInput,
      paymentMethod: formData.paymentMethod || 'NEFT/RTGS',
      amountInWords: currentTotals.amountInWords,
      status: targetStatus,
      payments,
      notes: formData.notes || '',
      termsAndConditions: formData.termsAndConditions || company.defaultTerms,
      createdAt: formData.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    baseDraft.status = targetStatus === 'draft' ? 'draft' : deriveInvoiceStatus(baseDraft);

    onSaveInvoice(baseDraft);
    setEditingExistingId(null);
    showToast(
      targetStatus === 'draft'
        ? `Saved draft ${baseDraft.invoiceNumber}`
        : `Invoice ${baseDraft.invoiceNumber} saved successfully!`
    );
    onChangeViewMode('list');
  };

  // Payment modal target (always reads live invoice from props so receipts update instantly)
  const paymentModalInvoice = paymentModalInvoiceId
    ? invoices.find((i) => i.id === paymentModalInvoiceId) || null
    : null;

  const openPaymentModal = (inv: Invoice) => {
    const bal = getInvoiceBalanceDue(inv);
    setPaymentError('');
    setPaymentModalInvoiceId(inv.id);
    setPaymentForm({
      amount: bal > 0 ? String(bal) : '',
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMode: 'NEFT/RTGS',
      referenceNo: '',
      notes: '',
    });
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalInvoice) return;
    setPaymentError('');

    const amt = Number(paymentForm.amount);
    if (!amt || amt <= 0) {
      setPaymentError('Enter a payment amount greater than ₹0.');
      return;
    }

    const receiptNumber = generateNextReceiptNumber(invoices, paymentForm.paymentDate);
    const newPayment: PaymentRecord = {
      id: `pay_${Date.now()}`,
      receiptNumber,
      amount: Math.round(amt * 100) / 100,
      paymentDate: paymentForm.paymentDate || new Date().toISOString().split('T')[0],
      paymentMode: paymentForm.paymentMode,
      referenceNo: paymentForm.referenceNo.trim() || receiptNumber,
      notes: paymentForm.notes.trim(),
    };

    const updatedPayments = [...(paymentModalInvoice.payments || []), newPayment];
    const nextInvoice: Invoice = {
      ...paymentModalInvoice,
      payments: updatedPayments,
      status: paymentModalInvoice.status === 'draft' ? 'unpaid' : paymentModalInvoice.status,
      updatedAt: new Date().toISOString(),
    };
    nextInvoice.status = deriveInvoiceStatus(nextInvoice);

    onSaveInvoice(nextInvoice);
    setReceiptPreview({ invoice: nextInvoice, payment: newPayment });
    setPaymentForm({
      amount: '',
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMode: paymentForm.paymentMode,
      referenceNo: '',
      notes: '',
    });
    showToast(`Payment recorded · Receipt ${receiptNumber}`);
  };

  // Filtered invoices for History view
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const st = deriveInvoiceStatus(inv);
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        inv.invoiceNumber.toLowerCase().includes(q) ||
        inv.clientName.toLowerCase().includes(q) ||
        (inv.projectName || '').toLowerCase().includes(q) ||
        (inv.referenceNumber || '').toLowerCase().includes(q) ||
        (inv.clientGstin || '').toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'all' ? true : st === statusFilter;
      const matchesClient = clientFilter === 'all' ? true : inv.clientId === clientFilter || inv.clientName === clientFilter;
      const matchesFrom = !dateFrom || inv.date >= dateFrom;
      const matchesTo = !dateTo || inv.date <= dateTo;
      return matchesSearch && matchesStatus && matchesClient && matchesFrom && matchesTo;
    });
  }, [invoices, searchQuery, statusFilter, clientFilter, dateFrom, dateTo]);

  // Distinct client names for filter dropdown
  const clientFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.companyName));
    invoices.forEach((i) => {
      if (!map.has(i.clientId) && i.clientName) map.set(i.clientId || i.clientName, i.clientName);
    });
    return Array.from(map.entries());
  }, [clients, invoices]);

  // ------------------------------------------------------------------
  // RENDER: CREATE / EDIT INVOICE PAGE (Inline full workspace, no trap)
  // ------------------------------------------------------------------
  if (viewMode === 'create') {
    const shareDraft = liveInvoiceObject as Invoice;
    const editorShare = buildShareLinks(
      { ...shareDraft, grandTotal: currentTotals.grandTotal, payments: formData.payments || [] },
      company
    );

    return (
      <div className="space-y-4">
        {/* Top Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-3.5 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-navy-800"
              title="Back to Invoice History"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-navy-900 dark:text-white truncate">
                {editingExistingId ? `Edit Invoice · ${formData.invoiceNumber}` : 'Create New Invoice'}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Auto-updating corporate preview · Instant GST, discount & balance calculations
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Mobile Form / Preview Toggle */}
            <div className="flex xl:hidden items-center p-0.5 bg-slate-100 dark:bg-navy-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setMobileEditorTab('form')}
                className={`px-3 py-1 rounded-md font-medium ${
                  mobileEditorTab === 'form'
                    ? 'bg-white dark:bg-navy-900 text-navy-900 dark:text-gold-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Form
              </button>
              <button
                type="button"
                onClick={() => setMobileEditorTab('preview')}
                className={`px-3 py-1 rounded-md font-medium ${
                  mobileEditorTab === 'preview'
                    ? 'bg-white dark:bg-navy-900 text-navy-900 dark:text-gold-300 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Live Preview
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSplitViewMode(!splitViewMode)}
              className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-navy-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-navy-800"
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>{splitViewMode ? 'Hide Preview' : 'Show Live Preview'}</span>
            </button>

            <button
              type="button"
              onClick={() => handleSaveInvoiceAction('draft')}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 rounded-lg"
            >
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSaveInvoiceAction('unpaid')}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg shadow-xs"
            >
              Save Invoice
            </button>
          </div>
        </div>

        {formError && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-xs font-medium text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Split Editor + Live Preview Grid */}
        <div className={`grid grid-cols-1 ${splitViewMode ? 'xl:grid-cols-12' : ''} gap-5 items-start`}>
          {/* LEFT: FORM */}
          <div
            className={`${splitViewMode ? 'xl:col-span-7' : 'w-full'} space-y-4 text-xs ${
              mobileEditorTab === 'preview' ? 'hidden xl:block' : 'block'
            }`}
          >
            {/* A. Invoice Details */}
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-gold-400">
                A. Invoice Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Invoice Number *
                  </label>
                  <input
                    type="text"
                    value={formData.invoiceNumber || ''}
                    onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 font-mono font-semibold border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-navy-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Invoice Date *
                  </label>
                  <input
                    type="date"
                    value={formData.date || ''}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setFormData((prev) => ({
                        ...prev,
                        date: nextDate,
                        invoiceNumber: editingExistingId
                          ? prev.invoiceNumber
                          : generateNextInvoiceNumber(invoices, nextDate, company.invoicePrefix),
                      }));
                    }}
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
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
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Project Name
                  </label>
                  <input
                    type="text"
                    value={formData.projectName || ''}
                    onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                    placeholder="e.g. Web Application Development"
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Reference No. (optional)
                  </label>
                  <input
                    type="text"
                    value={formData.referenceNumber || ''}
                    onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })}
                    placeholder="PO / Ref #"
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* B. Client Details */}
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-gold-400">
                  B. Client Details
                </h2>
                <span className="text-[10px] text-slate-400">Select saved client or type manually</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <SearchableClientSelect
                    clients={clients}
                    selectedClientId={formData.clientId}
                    onSelectClient={handleClientSelect}
                    onSaveClient={onSaveClient || (() => {})}
                    label="Select Saved Client"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client / Business Name *
                  </label>
                  <input
                    type="text"
                    value={formData.clientName || ''}
                    onChange={(e) => setFormData({ ...formData, clientName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={formData.clientContactPerson || ''}
                    onChange={(e) => setFormData({ ...formData, clientContactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formData.clientEmail || ''}
                    onChange={(e) => setFormData({ ...formData, clientEmail: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={formData.clientPhone || ''}
                    onChange={(e) => setFormData({ ...formData, clientPhone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Billing Address
                  </label>
                  <input
                    type="text"
                    value={formData.clientAddress || ''}
                    onChange={(e) => setFormData({ ...formData, clientAddress: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">City</label>
                  <input
                    type="text"
                    value={formData.clientCity || ''}
                    onChange={(e) => setFormData({ ...formData, clientCity: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    State (Place of Supply)
                  </label>
                  <select
                    value={formData.clientState || company.state}
                    onChange={(e) => {
                      const match = INDIAN_STATES.find((s) => s.name === e.target.value);
                      const code = match ? match.code : company.stateCode;
                      setFormData({
                        ...formData,
                        clientState: e.target.value,
                        clientStateCode: code,
                        placeOfSupply: `${code}-${e.target.value}`,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.name}>
                        {st.name} ({st.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">PIN Code</label>
                  <input
                    type="text"
                    value={formData.clientPincode || ''}
                    onChange={(e) => setFormData({ ...formData, clientPincode: e.target.value })}
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">Country</label>
                  <input
                    type="text"
                    value={formData.clientCountry || 'India'}
                    onChange={(e) => setFormData({ ...formData, clientCountry: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client GSTIN (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.clientGstin || ''}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setFormData((prev) => {
                        const next = { ...prev, clientGstin: val };
                        if (val.length >= 2) {
                          const match = INDIAN_STATES.find((s) => s.code === val.substring(0, 2));
                          if (match) {
                            next.clientState = match.name;
                            next.clientStateCode = match.code;
                            next.placeOfSupply = `${match.code}-${match.name}`;
                          }
                        }
                        return next;
                      });
                    }}
                    placeholder="15-digit GSTIN (optional)"
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* C. Services & Pricing */}
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-gold-400">
                  C. Services & Pricing
                </h2>
                <div className="flex items-center gap-2">
                  {packages.length > 0 && (
                    <PackagePicker packages={packages} onSelectPackage={handleApplyPackage} />
                  )}
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {(formData.items || []).map((item, idx) => {
                  const calc = calculateLineItem(
                    item,
                    activeTaxMode !== 'none',
                    company.stateCode,
                    formData.clientStateCode || company.stateCode,
                    activeTaxMode
                  );
                  return (
                    <div
                      key={item.id}
                      className="border border-slate-200 dark:border-navy-700 rounded-xl p-3 bg-slate-50/70 dark:bg-navy-800/40 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold font-mono text-navy-900 dark:text-gold-400">
                          Item #{idx + 1}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-navy-900 dark:text-white">
                            {formatINR(calc.totalAmount)}
                          </span>
                          {(formData.items?.length || 0) > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded"
                              title="Remove Item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Service / Product Name *
                          </label>
                          <input
                            type="text"
                            value={item.name || ''}
                            onChange={(e) => handleUpdateItem(idx, 'name', e.target.value)}
                            placeholder="e.g. Full-Stack Web Development"
                            className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            SAC / HSN Code
                          </label>
                          <select
                            value={item.hsnSac || '998314'}
                            onChange={(e) => handleUpdateItem(idx, 'hsnSac', e.target.value)}
                            className="w-full px-2.5 py-1.5 font-mono text-[11px] border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          >
                            {COMMON_IT_SAC_CODES.map((sac) => (
                              <option key={sac.sac} value={sac.sac}>
                                {sac.sac} - {sac.name}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Description
                          </label>
                          <input
                            type="text"
                            value={item.description || ''}
                            onChange={(e) => handleUpdateItem(idx, 'description', e.target.value)}
                            placeholder="Optional deliverable details"
                            className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Qty</label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={item.quantity}
                            onChange={(e) => handleUpdateItem(idx, 'quantity', Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">Unit</label>
                          <select
                            value={item.unit || 'project'}
                            onChange={(e) => handleUpdateItem(idx, 'unit', e.target.value)}
                            className="w-full px-2 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          >
                            <option value="project">project</option>
                            <option value="hrs">hrs</option>
                            <option value="days">days</option>
                            <option value="sprint">sprint</option>
                            <option value="mo">mo</option>
                            <option value="units">units</option>
                            <option value="license">license</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Unit Price (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={item.unitPrice}
                            onChange={(e) => handleUpdateItem(idx, 'unitPrice', Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Discount (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            value={item.discountPercent}
                            onChange={(e) => handleUpdateItem(idx, 'discountPercent', Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Tax Rate (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="any"
                            disabled={activeTaxMode === 'none'}
                            value={activeTaxMode === 'none' ? 0 : item.taxRate}
                            onChange={(e) => handleUpdateItem(idx, 'taxRate', Number(e.target.value))}
                            className="w-full px-2 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white disabled:opacity-50"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Overall Discount & Additional Charges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-navy-800">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Overall Discount (optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={formData.overallDiscount ?? 0}
                      onChange={(e) => setFormData({ ...formData, overallDiscount: Number(e.target.value) })}
                      className="flex-1 px-3 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                    />
                    <select
                      value={formData.overallDiscountType || 'flat'}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          overallDiscountType: e.target.value as 'flat' | 'percent',
                        })
                      }
                      className="px-2.5 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                    >
                      <option value="flat">₹</option>
                      <option value="percent">%</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Additional Charges (optional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formData.additionalChargesLabel || ''}
                      onChange={(e) => setFormData({ ...formData, additionalChargesLabel: e.target.value })}
                      placeholder="Label (e.g. Hosting)"
                      className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={formData.additionalCharges ?? 0}
                      onChange={(e) => setFormData({ ...formData, additionalCharges: Number(e.target.value) })}
                      className="w-24 px-2.5 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* D. Tax Configuration */}
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-gold-400">
                D. Tax Calculation Mode
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'none', label: 'No Tax' },
                    { id: 'gst', label: 'GST (Auto)' },
                    { id: 'cgst_sgst', label: 'CGST + SGST' },
                    { id: 'igst', label: 'IGST' },
                  ] as Array<{ id: TaxMode; label: string }>
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        taxMode: mode.id,
                        isGstInvoice: mode.id !== 'none',
                      }))
                    }
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      activeTaxMode === mode.id
                        ? 'bg-navy-900 text-gold-400 border-navy-900 dark:bg-gold-500 dark:text-navy-950 dark:border-gold-400'
                        : 'bg-slate-50 dark:bg-navy-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-navy-700 hover:border-gold-500/50'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 text-[11px] font-mono bg-slate-50 dark:bg-navy-800/50 rounded-lg p-3 border border-slate-100 dark:border-navy-700">
                <div>
                  <span className="text-slate-500 block font-sans">Subtotal</span>
                  <strong className="text-navy-900 dark:text-white">{formatINR(currentTotals.subtotal)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block font-sans">Discount</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">{formatINR(currentTotals.totalDiscount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block font-sans">Taxable</span>
                  <strong className="text-navy-900 dark:text-white">{formatINR(currentTotals.taxableAmount)}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block font-sans">Grand Total</span>
                  <strong className="text-navy-900 dark:text-gold-400 text-xs">{formatINR(currentTotals.grandTotal)}</strong>
                </div>
              </div>
            </div>

            {/* E. Payment Information */}
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-navy-900 dark:text-gold-400">
                  E. Payment Information & Terms
                </h2>
                {onNavigateCompany && (
                  <button
                    type="button"
                    onClick={onNavigateCompany}
                    className="text-[11px] font-semibold text-navy-800 dark:text-gold-400 hover:underline"
                  >
                    Edit Bank / UPI in Settings
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method
                  </label>
                  <select
                    value={formData.paymentMethod || 'NEFT/RTGS'}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  >
                    <option value="NEFT/RTGS">NEFT/RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Card">Card</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>

                {!editingExistingId && (
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Advance Amount Received (₹)
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="number"
                        min={0}
                        max={currentTotals.grandTotal || undefined}
                        step="any"
                        value={formData.advanceAmount ?? 0}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setFormData({ ...formData, advanceAmount: val });
                          if (val > 0) setRecordAdvanceOnSave(true);
                        }}
                        className="w-36 px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      />
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={recordAdvanceOnSave}
                          onChange={(e) => setRecordAdvanceOnSave(e.target.checked)}
                          className="rounded"
                        />
                        <span>Record as Payment Receipt on save</span>
                      </label>
                    </div>
                  </div>
                )}

                <div className="sm:col-span-3">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Invoice Notes
                  </label>
                  <textarea
                    rows={2}
                    value={formData.notes || ''}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Payment Terms & Conditions
                  </label>
                  <textarea
                    rows={3}
                    value={formData.termsAndConditions || ''}
                    onChange={(e) => setFormData({ ...formData, termsAndConditions: e.target.value })}
                    className="w-full px-3 py-2 font-mono text-[11px] border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-navy-800 text-[11px] font-mono">
                <div>
                  <span className="font-sans text-slate-500 block">Total</span>
                  <strong className="text-navy-900 dark:text-white">{formatINR(currentTotals.grandTotal)}</strong>
                </div>
                <div>
                  <span className="font-sans text-slate-500 block">Received</span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatINR(existingPaidInEditor + (recordAdvanceOnSave && !editingExistingId ? advanceInput : 0))}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-slate-500 block">Balance Due</span>
                  <strong className="text-rose-700 dark:text-rose-400">{formatINR(projectedBalance)}</strong>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-6">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadInvoicePdf(liveInvoiceObject as Invoice, company)}
                  className="px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-lg flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
                <a
                  href={editorShare.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 rounded-lg flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
                <a
                  href={editorShare.emailUrl}
                  className="px-3 py-2 text-xs font-medium text-navy-900 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 rounded-lg flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </a>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSaveInvoiceAction('draft')}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 rounded-lg"
                >
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveInvoiceAction('unpaid')}
                  className="px-5 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg shadow-xs"
                >
                  Save Invoice
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT: STICKY LIVE CORPORATE PREVIEW */}
          {splitViewMode && (
            <div
              className={`xl:col-span-5 xl:sticky xl:top-4 ${
                mobileEditorTab === 'form' ? 'hidden xl:block' : 'block'
              }`}
            >
              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>LIVE A4 INVOICE PREVIEW</span>
                <span className="font-mono text-gold-600 dark:text-gold-400">
                  {formData.invoiceNumber}
                </span>
              </div>
              <div className="max-h-[calc(100dvh-140px)] overflow-y-auto rounded-lg">
                <InvoicePreviewSheet
                  invoice={liveInvoiceObject}
                  company={company}
                  qrDataUrl={livePreviewQr}
                  compact
                />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // RENDER: INVOICE HISTORY LIST
  // ------------------------------------------------------------------
  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
            toast.type === 'success'
              ? 'bg-navy-900 text-gold-300 border-gold-500/40'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <AlertCircle className="w-4 h-4" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white tracking-tight">
            Invoice History
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Search, filter, download PDFs, duplicate, share, and record partial or full payment receipts.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateNew}
          className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Create Invoice</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-3.5 space-y-3 shadow-xs text-xs">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div className="relative md:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search invoice #, client, project, reference #, GSTIN..."
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-lg text-slate-900 dark:text-white"
            />
          </div>

          <select
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-lg text-slate-900 dark:text-white"
          >
            <option value="all">All Clients</option>
            {clientFilterOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-1/2 px-2 py-1.5 font-mono text-[11px] bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-lg text-slate-900 dark:text-white"
              title="From Date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-1/2 px-2 py-1.5 font-mono text-[11px] bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-lg text-slate-900 dark:text-white"
              title="To Date"
            />
          </div>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-800 p-1 rounded-lg overflow-x-auto scrollbar-none">
          {[
            { id: 'all', label: 'All' },
            { id: 'draft', label: 'Draft' },
            { id: 'unpaid', label: 'Unpaid' },
            { id: 'partially_paid', label: 'Partially Paid' },
            { id: 'paid', label: 'Paid' },
            { id: 'overdue', label: 'Overdue' },
            { id: 'cancelled', label: 'Cancelled' },
          ].map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id)}
              className={`px-3 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                statusFilter === st.id
                  ? 'bg-white dark:bg-navy-900 text-navy-900 dark:text-gold-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-navy-900 dark:hover:text-white'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-navy-800/60 border-b border-slate-200 dark:border-navy-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                <th className="py-3 px-4">Invoice #</th>
                <th className="py-3 px-4">Date / Due</th>
                <th className="py-3 px-4">Client & Project</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Received</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-navy-800 text-xs">
              {filteredInvoices.map((inv) => {
                const st = deriveInvoiceStatus(inv);
                const badge = STATUS_BADGE[st] || STATUS_BADGE.unpaid;
                const paid = getInvoicePaidAmount(inv);
                const bal = getInvoiceBalanceDue(inv);

                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-navy-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono font-semibold text-navy-900 dark:text-white whitespace-nowrap">
                      {inv.invoiceNumber}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] whitespace-nowrap">
                      <p className="text-slate-800 dark:text-slate-200">{inv.date}</p>
                      <p className="text-[10px] text-slate-400">Due {inv.dueDate}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-semibold text-navy-900 dark:text-white truncate max-w-[200px]">
                        {inv.clientName}
                      </p>
                      <p className="text-[10px] text-slate-500 truncate max-w-[200px]">
                        {inv.projectName || inv.clientGstin || '—'}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold tabular-nums text-navy-900 dark:text-white whitespace-nowrap">
                      {formatINR(inv.grandTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {formatINR(paid)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatINR(bal)}
                    </td>
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openPaymentModal(inv)}
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer ${badge.className}`}
                        title="Record payment or view receipts"
                      >
                        {badge.label}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => setPreviewInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-navy-900 dark:hover:text-gold-400 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title="Preview & Print"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadInvoicePdf(inv, company)}
                          className="p-1.5 text-slate-500 hover:text-emerald-600 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title="Download PDF"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openPaymentModal(inv)}
                          className="p-1.5 text-slate-500 hover:text-gold-600 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title="Record Payment & Receipts"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-navy-900 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title="Duplicate with new invoice number"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditInvoice(inv)}
                          className="p-1.5 text-slate-500 hover:text-navy-900 dark:hover:text-white rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title="Edit Invoice"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelInvoice(inv)}
                          className="p-1.5 text-slate-400 hover:text-amber-600 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                          title={inv.status === 'cancelled' ? 'Restore Invoice' : 'Cancel Invoice'}
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === inv.id ? (
                          <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 rounded text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteInvoice(inv.id);
                                setConfirmDeleteId(null);
                                showToast(`Deleted ${inv.invoiceNumber}`);
                              }}
                              className="font-bold text-rose-600"
                            >
                              Yes
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-slate-500"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(inv.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded hover:bg-slate-100 dark:hover:bg-navy-800"
                            title="Delete Invoice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredInvoices.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <FileText className="w-8 h-8 mx-auto text-slate-300 dark:text-navy-700 mb-2" />
                    <p className="text-sm font-semibold text-navy-900 dark:text-white">
                      {invoices.length === 0 ? 'No invoices generated yet' : 'No matching invoices'}
                    </p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                      {invoices.length === 0
                        ? 'Click Create Invoice to issue your first corporate invoice.'
                        : 'Try clearing your search or status filters.'}
                    </p>
                    {invoices.length === 0 && (
                      <button
                        type="button"
                        onClick={openCreateNew}
                        className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Create First Invoice</span>
                      </button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* FULL PREVIEW, PRINT, SHARE MODAL */}
      {previewInvoice && (() => {
        const share = buildShareLinks(previewInvoice, company);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-navy-950/75 backdrop-blur-xs">
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-2xl max-w-4xl w-full max-h-[95dvh] flex flex-col shadow-2xl overflow-hidden">
              <div className="p-3.5 px-4 sm:px-5 border-b border-slate-200 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-navy-800/70 no-print">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-gold-600 dark:text-gold-400 shrink-0" />
                  <span className="text-xs font-bold text-navy-900 dark:text-white truncate">
                    {previewInvoice.invoiceNumber} · Preview
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadInvoicePdf(previewInvoice, company)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-navy-900 border border-slate-300 dark:border-navy-700 rounded-lg flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Print</span>
                  </button>
                  <a
                    href={share.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </a>
                  <a
                    href={share.emailUrl}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg flex items-center gap-1"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Email</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(null)}
                    className="text-slate-400 hover:text-slate-700 p-1"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-6 overflow-y-auto bg-slate-100 dark:bg-navy-950 flex justify-center">
                <div className="w-full max-w-3xl print-page">
                  <InvoicePreviewSheet
                    invoice={previewInvoice}
                    company={company}
                    qrDataUrl={fullPreviewQr}
                  />
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* RECORD PAYMENT & RECEIPTS MODAL */}
      {paymentModalInvoice && (() => {
        const paidSoFar = getInvoicePaidAmount(paymentModalInvoice);
        const balDue = getInvoiceBalanceDue(paymentModalInvoice);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/70 backdrop-blur-xs">
            <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-2xl max-w-xl w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between bg-slate-50 dark:bg-navy-800/60">
                <div>
                  <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                    Payments & Receipts — {paymentModalInvoice.invoiceNumber}
                  </h3>
                  <p className="text-[11px] text-slate-500">{paymentModalInvoice.clientName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentModalInvoiceId(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs">
                <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-navy-800/60 rounded-xl p-3 font-mono border border-slate-200 dark:border-navy-700">
                  <div>
                    <span className="font-sans text-[10px] text-slate-500 block">Invoice Total</span>
                    <strong className="text-navy-900 dark:text-white">
                      {formatINR(paymentModalInvoice.grandTotal)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-[10px] text-slate-500 block">Received</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {formatINR(paidSoFar)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-[10px] text-slate-500 block">Balance Due</span>
                    <strong className="text-rose-700 dark:text-rose-400">{formatINR(balDue)}</strong>
                  </div>
                </div>

                {/* Existing Payment History */}
                <div className="space-y-2">
                  <h4 className="font-bold text-navy-900 dark:text-white uppercase tracking-wider text-[10.5px]">
                    Recorded Payments ({paymentModalInvoice.payments.length})
                  </h4>
                  {paymentModalInvoice.payments.length === 0 ? (
                    <p className="text-slate-400 italic py-2">
                      No payments recorded yet. Record an advance, partial, or full payment below.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {paymentModalInvoice.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-navy-700 bg-white dark:bg-navy-800/40"
                        >
                          <div>
                            <p className="font-mono font-bold text-navy-900 dark:text-white">
                              {p.receiptNumber || 'RCP'} · {formatINR(p.amount)}
                            </p>
                            <p className="text-[10.5px] text-slate-500">
                              {p.paymentDate} · {p.paymentMode}
                              {p.referenceNo ? ` · Ref: ${p.referenceNo}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setReceiptPreview({ invoice: paymentModalInvoice, payment: p })
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold text-navy-900 dark:text-gold-300 bg-slate-100 dark:bg-navy-800 rounded hover:bg-slate-200 flex items-center gap-1"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>View Receipt</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                downloadPaymentReceiptPdf(paymentModalInvoice, p, company)
                              }
                              className="px-2.5 py-1 text-[11px] font-semibold text-white bg-navy-900 dark:bg-gold-500 dark:text-navy-950 rounded flex items-center gap-1"
                            >
                              <Download className="w-3 h-3" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Record New Payment Form */}
                <form
                  onSubmit={handleRecordPayment}
                  className="space-y-3 pt-3 border-t border-slate-200 dark:border-navy-800"
                >
                  <h4 className="font-bold text-navy-900 dark:text-white uppercase tracking-wider text-[10.5px]">
                    Record New Payment
                  </h4>
                  {paymentError && (
                    <p className="text-rose-600 text-[11px] font-medium">{paymentError}</p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Amount Received (₹) *
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0.01}
                        required
                        value={paymentForm.amount}
                        onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                        className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Payment Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={paymentForm.paymentDate}
                        onChange={(e) =>
                          setPaymentForm({ ...paymentForm, paymentDate: e.target.value })
                        }
                        className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Payment Method
                      </label>
                      <select
                        value={paymentForm.paymentMode}
                        onChange={(e) =>
                          setPaymentForm({
                            ...paymentForm,
                            paymentMode: e.target.value as PaymentRecord['paymentMode'],
                          })
                        }
                        className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      >
                        <option value="NEFT/RTGS">NEFT/RTGS</option>
                        <option value="UPI">UPI</option>
                        <option value="Bank Transfer">Bank Transfer</option>
                        <option value="Card">Card</option>
                        <option value="Cheque">Cheque</option>
                        <option value="Cash">Cash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Transaction / Reference No.
                      </label>
                      <input
                        type="text"
                        value={paymentForm.referenceNo}
                        onChange={(e) =>
                          setPaymentForm({ ...paymentForm, referenceNo: e.target.value })
                        }
                        placeholder="UTR / UPI Ref"
                        className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Notes
                      </label>
                      <input
                        type="text"
                        value={paymentForm.notes}
                        onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                        placeholder="Optional payment note"
                        className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setPaymentModalInvoiceId(null)}
                      className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-navy-800 rounded-lg"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg"
                    >
                      Record Payment & Generate Receipt
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        );
      })()}

      {/* PAYMENT RECEIPT PREVIEW MODAL */}
      {receiptPreview && (() => {
        const { invoice: rInv, payment: rPay } = receiptPreview;
        const pIdx = rInv.payments.findIndex((x) => x.id === rPay.id);
        const cumulative =
          pIdx >= 0
            ? rInv.payments.slice(0, pIdx + 1).reduce((s, x) => s + (Number(x.amount) || 0), 0)
            : getInvoicePaidAmount(rInv);
        const remaining = Math.max(0, Math.round((rInv.grandTotal - cumulative) * 100) / 100);
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 bg-navy-950/80 backdrop-blur-xs">
            <div className="bg-white dark:bg-navy-900 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-navy-700">
              <div className="bg-navy-900 text-white p-4 border-b-[3px] border-gold-500 flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-gold-400 font-bold">
                    Payment Receipt
                  </p>
                  <p className="text-sm font-bold font-mono">{rPay.receiptNumber}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReceiptPreview(null)}
                  className="text-slate-300 hover:text-white p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <div className="bg-gold-50 dark:bg-navy-800 border border-gold-500/40 rounded-lg p-3 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-gold-600 dark:text-gold-400 font-bold">
                    Amount Received
                  </p>
                  <p className="text-2xl font-bold font-mono text-navy-900 dark:text-white mt-0.5">
                    {formatINR(rPay.amount)}
                  </p>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-navy-800">
                  {[
                    ['Company', company.name || '—'],
                    ['Invoice Reference', rInv.invoiceNumber],
                    ['Client Name', rInv.clientName],
                    ['Payment Date', rPay.paymentDate],
                    ['Payment Method', rPay.paymentMode],
                    ['Reference No.', rPay.referenceNo || '—'],
                    ['Remaining Balance', formatINR(remaining)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between py-2 gap-3">
                      <span className="text-slate-500">{k}</span>
                      <span className="font-mono font-semibold text-navy-900 dark:text-white text-right">
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReceiptPreview(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-navy-800 rounded-lg"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadPaymentReceiptPdf(rInv, rPay, company)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Receipt PDF</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
