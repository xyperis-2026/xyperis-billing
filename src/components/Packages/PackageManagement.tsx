import React, { useState, useRef } from 'react';
import {
  Package,
  Upload,
  Plus,
  Search,
  FileText,
  FileCheck2,
  Edit2,
  Trash2,
  Copy,
  X,
  Check,
  AlertCircle,
  Loader2,
  FileUp,
  ClipboardList,
  Layers,
  Tag,
  IndianRupee,
} from 'lucide-react';
import { LineItem, PackageBillingCycle, ServicePackage } from '../../types';
import { COMMON_IT_SAC_CODES } from '../../data/indianStates';
import { formatINR } from '../../services/gstCalculator';
import {
  ACCEPTED_DOCUMENT_TYPES,
  ExtractedPackageDraft,
  buildPackageFromDraft,
  parsePackageDocument,
  parsePackageText,
  recalculatePackageTotals,
} from '../../services/packageParser';

interface PackageManagementProps {
  packages: ServicePackage[];
  onSavePackage: (pkg: ServicePackage) => void;
  onSavePackagesBatch: (pkgs: ServicePackage[]) => void;
  onDeletePackage: (pkgId: string) => void;
  onCreateQuoteFromPackage: (pkg: ServicePackage) => void;
  onCreateInvoiceFromPackage: (pkg: ServicePackage) => void;
}

const BILLING_CYCLE_LABELS: Record<PackageBillingCycle, string> = {
  'one-time': 'One-Time',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

const EMPTY_ITEM = (): LineItem => ({
  id: `pitem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
  description: '',
  hsnSac: '998314',
  quantity: 1,
  unit: 'project',
  unitPrice: 0,
  discountPercent: 0,
  taxRate: 18,
});

export const PackageManagement: React.FC<PackageManagementProps> = ({
  packages,
  onSavePackage,
  onSavePackagesBatch,
  onDeletePackage,
  onCreateQuoteFromPackage,
  onCreateInvoiceFromPackage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [cycleFilter, setCycleFilter] = useState<'all' | PackageBillingCycle>('all');

  // Document Import Modal State
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'file' | 'text'>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [extractedDrafts, setExtractedDrafts] = useState<ExtractedPackageDraft[]>([]);
  const [selectedDraftIndices, setSelectedDraftIndices] = useState<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Manual Create / Edit Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formState, setFormState] = useState<ExtractedPackageDraft>({
    name: '',
    category: 'Web Development',
    description: '',
    billingCycle: 'one-time',
    isGstApplicable: true,
    items: [EMPTY_ITEM()],
    subtotal: 0,
    totalTax: 0,
    grandTotal: 0,
    notes: '',
    termsAndConditions: '',
    sourceFileName: undefined,
  });

  // Toast feedback
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setBannerMessage(msg);
    setTimeout(() => setBannerMessage(null), 4000);
  };

  // Unique categories for filter
  const categories = Array.from(new Set(packages.map((p) => p.category).filter(Boolean))).sort();

  const filteredPackages = packages.filter((pkg) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      pkg.name.toLowerCase().includes(q) ||
      pkg.code.toLowerCase().includes(q) ||
      pkg.category.toLowerCase().includes(q) ||
      pkg.description.toLowerCase().includes(q) ||
      pkg.items.some((i) => i.description.toLowerCase().includes(q));
    const matchesCat = categoryFilter === 'all' || pkg.category === categoryFilter;
    const matchesCycle = cycleFilter === 'all' || pkg.billingCycle === cycleFilter;
    return matchesSearch && matchesCat && matchesCycle;
  });

  // KPIs
  const totalPackages = packages.length;
  const gstPackagesCount = packages.filter((p) => p.isGstApplicable).length;
  const avgValue =
    packages.length > 0
      ? packages.reduce((sum, p) => sum + p.grandTotal, 0) / packages.length
      : 0;
  const importedFromDocsCount = packages.filter((p) => Boolean(p.sourceFileName)).length;

  // --- Document Import Handlers ---
  const resetImportModal = () => {
    setSelectedFile(null);
    setPastedText('');
    setParseError(null);
    setExtractedDrafts([]);
    setSelectedDraftIndices([]);
    setIsParsing(false);
    setImportMode('file');
  };

  const openImportModal = () => {
    resetImportModal();
    setIsImportOpen(true);
  };

  const handleFilePicked = async (file: File) => {
    setSelectedFile(file);
    setParseError(null);
    setExtractedDrafts([]);
    setSelectedDraftIndices([]);
    setIsParsing(true);
    try {
      const result = await parsePackageDocument(file);
      if (result.packages.length === 0) {
        setParseError('No package details were found in this document.');
      } else {
        setExtractedDrafts(result.packages);
        setSelectedDraftIndices(result.packages.map((_, idx) => idx));
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse uploaded document.');
    } finally {
      setIsParsing(false);
    }
  };

  const handleParsePastedText = async () => {
    setParseError(null);
    setExtractedDrafts([]);
    setSelectedDraftIndices([]);
    setIsParsing(true);
    try {
      const result = await parsePackageText(pastedText);
      if (result.packages.length === 0) {
        setParseError('No package details were found in the pasted text.');
      } else {
        setExtractedDrafts(result.packages);
        setSelectedDraftIndices(result.packages.map((_, idx) => idx));
      }
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to extract package details.');
    } finally {
      setIsParsing(false);
    }
  };

  const updateDraftField = <K extends keyof ExtractedPackageDraft>(
    draftIdx: number,
    field: K,
    value: ExtractedPackageDraft[K]
  ) => {
    setExtractedDrafts((prev) =>
      prev.map((draft, i) => {
        if (i !== draftIdx) return draft;
        const next: ExtractedPackageDraft = { ...draft, [field]: value };
        if (field === 'isGstApplicable') {
          const isGst = Boolean(value);
          next.items = next.items.map((it) => ({
            ...it,
            taxRate: isGst ? (it.taxRate > 0 ? it.taxRate : 18) : 0,
          }));
          const totals = recalculatePackageTotals(next.items, isGst);
          next.subtotal = totals.subtotal;
          next.totalTax = totals.totalTax;
          next.grandTotal = totals.grandTotal;
        }
        return next;
      })
    );
  };

  const updateDraftItem = (
    draftIdx: number,
    itemIdx: number,
    field: keyof LineItem,
    value: string | number
  ) => {
    setExtractedDrafts((prev) =>
      prev.map((draft, i) => {
        if (i !== draftIdx) return draft;
        const nextItems = draft.items.map((it, j) =>
          j === itemIdx ? { ...it, [field]: value } : it
        );
        const totals = recalculatePackageTotals(nextItems, draft.isGstApplicable);
        return { ...draft, items: nextItems, ...totals };
      })
    );
  };

  const addDraftItem = (draftIdx: number) => {
    setExtractedDrafts((prev) =>
      prev.map((draft, i) => {
        if (i !== draftIdx) return draft;
        const newItem = EMPTY_ITEM();
        newItem.taxRate = draft.isGstApplicable ? 18 : 0;
        const nextItems = [...draft.items, newItem];
        const totals = recalculatePackageTotals(nextItems, draft.isGstApplicable);
        return { ...draft, items: nextItems, ...totals };
      })
    );
  };

  const removeDraftItem = (draftIdx: number, itemIdx: number) => {
    setExtractedDrafts((prev) =>
      prev.map((draft, i) => {
        if (i !== draftIdx) return draft;
        if (draft.items.length <= 1) return draft;
        const nextItems = draft.items.filter((_, j) => j !== itemIdx);
        const totals = recalculatePackageTotals(nextItems, draft.isGstApplicable);
        return { ...draft, items: nextItems, ...totals };
      })
    );
  };

  const toggleDraftSelection = (idx: number) => {
    setSelectedDraftIndices((prev) =>
      prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]
    );
  };

  const handleSaveExtractedPackages = () => {
    const chosen = extractedDrafts.filter((_, idx) => selectedDraftIndices.includes(idx));
    if (chosen.length === 0) return;

    const toSave = chosen.map((draft, idx) =>
      buildPackageFromDraft(draft, packages.length + idx)
    );
    onSavePackagesBatch(toSave);
    setIsImportOpen(false);
    resetImportModal();
    showNotice(
      `${toSave.length} ${toSave.length === 1 ? 'package' : 'packages'} imported and ready for quotations & invoices.`
    );
  };

  // --- Manual Editor Handlers ---
  const openNewPackageEditor = () => {
    setEditingId(null);
    const defaultItem = EMPTY_ITEM();
    setFormState({
      name: '',
      category: 'Web Development',
      description: '',
      billingCycle: 'one-time',
      isGstApplicable: true,
      items: [defaultItem],
      subtotal: 0,
      totalTax: 0,
      grandTotal: 0,
      notes: '',
      termsAndConditions: '',
      sourceFileName: undefined,
    });
    setIsEditorOpen(true);
  };

  const openEditPackageEditor = (pkg: ServicePackage) => {
    setEditingId(pkg.id);
    setFormState({
      name: pkg.name,
      category: pkg.category,
      description: pkg.description,
      billingCycle: pkg.billingCycle,
      isGstApplicable: pkg.isGstApplicable,
      items: pkg.items.map((it) => ({ ...it })),
      subtotal: pkg.subtotal,
      totalTax: pkg.totalTax,
      grandTotal: pkg.grandTotal,
      notes: pkg.notes || '',
      termsAndConditions: pkg.termsAndConditions || '',
      sourceFileName: pkg.sourceFileName,
    });
    setIsEditorOpen(true);
  };

  const handleDuplicatePackage = (pkg: ServicePackage) => {
    const now = new Date().toISOString();
    const copy: ServicePackage = {
      ...pkg,
      id: `pkg_${Date.now()}`,
      code: `${pkg.code}-COPY`,
      name: `${pkg.name} (Copy)`,
      items: pkg.items.map((it, idx) => ({ ...it, id: `pitem_${Date.now()}_${idx}` })),
      createdAt: now,
      updatedAt: now,
    };
    onSavePackage(copy);
    showNotice(`Duplicated "${pkg.name}".`);
  };

  const updateFormItem = (index: number, field: keyof LineItem, value: string | number) => {
    setFormState((prev) => {
      const nextItems = prev.items.map((it, i) =>
        i === index ? { ...it, [field]: value } : it
      );
      const totals = recalculatePackageTotals(nextItems, prev.isGstApplicable);
      return { ...prev, items: nextItems, ...totals };
    });
  };

  const handleSaveManualPackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.name.trim()) return;

    const totals = recalculatePackageTotals(formState.items, formState.isGstApplicable);
    const now = new Date().toISOString();

    if (editingId) {
      const existing = packages.find((p) => p.id === editingId);
      const updated: ServicePackage = {
        id: editingId,
        code: existing?.code || `PKG-${String(packages.length + 1).padStart(2, '0')}`,
        name: formState.name.trim(),
        category: formState.category.trim() || 'IT Services',
        description: formState.description.trim(),
        billingCycle: formState.billingCycle,
        isGstApplicable: formState.isGstApplicable,
        items: formState.items.map((it, idx) => ({
          ...it,
          id: it.id || `pitem_${Date.now()}_${idx}`,
          taxRate: formState.isGstApplicable ? it.taxRate : 0,
        })),
        ...totals,
        notes: formState.notes?.trim() || '',
        termsAndConditions: formState.termsAndConditions?.trim() || '',
        sourceFileName: formState.sourceFileName,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      onSavePackage(updated);
      showNotice(`Updated package "${updated.name}".`);
    } else {
      const created = buildPackageFromDraft(formState, packages.length);
      onSavePackage(created);
      showNotice(`Saved package "${created.name}".`);
    }
    setIsEditorOpen(false);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            Packages & Rate Cards
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Upload your package PDF or any document to extract deliverables and pricing, then generate quotations and invoices in one click.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openImportModal}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import from PDF / Doc</span>
          </button>
          <button
            onClick={openNewPackageEditor}
            className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Package</span>
          </button>
        </div>
      </div>

      {/* Confirmation Banner */}
      {bannerMessage && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
          <Check className="w-4 h-4 shrink-0" />
          <span>{bannerMessage}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Total Packages
            </span>
            <Package className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono">
            {totalPackages}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              From Documents
            </span>
            <FileUp className="w-4 h-4 text-blue-600 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono">
            {importedFromDocsCount}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              GST Applicable
            </span>
            <Layers className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono">
            {gstPackagesCount}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Avg Package Value
            </span>
            <IndianRupee className="w-4 h-4 text-slate-400 shrink-0" />
          </div>
          <p className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white mt-2 font-mono break-words">
            {formatINR(avgValue)}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search packages by name, code, category, or deliverable..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={cycleFilter}
            onChange={(e) => setCycleFilter(e.target.value as 'all' | PackageBillingCycle)}
            className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-600"
          >
            <option value="all">All Billing Cycles</option>
            <option value="one-time">One-Time</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="annual">Annual</option>
          </select>
        </div>
      </div>

      {/* Packages Grid */}
      {filteredPackages.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
            <Package className="w-6 h-6 text-slate-400" />
          </div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            No matching packages found
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Upload a company brochure, rate card PDF, Word doc, or image to extract packages automatically, or create one manually.
          </p>
          <div className="flex items-center justify-center gap-2.5 mt-4">
            <button
              onClick={openImportModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Import from PDF / Doc
            </button>
            <button
              onClick={openNewPackageEditor}
              className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Manually
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPackages.map((pkg) => (
            <div
              key={pkg.id}
              className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-xl flex flex-col overflow-hidden hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              {/* Card Top */}
              <div className="p-5 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {pkg.code}
                    </span>
                    <span className="text-[10px] font-medium text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded">
                      {BILLING_CYCLE_LABELS[pkg.billingCycle]}
                    </span>
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded ${
                        pkg.isGstApplicable
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {pkg.isGstApplicable ? 'With GST' : 'Non-GST'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => openEditPackageEditor(pkg)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                      title="Edit package"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDuplicatePackage(pkg)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
                      title="Duplicate package"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeletePackage(pkg.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded transition-colors"
                      title="Delete package"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                  {pkg.name}
                </h3>
                <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <Tag className="w-3 h-3" />
                  <span>{pkg.category}</span>
                </div>

                {pkg.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-2.5 line-clamp-2">
                    {pkg.description}
                  </p>
                )}

                {pkg.sourceFileName && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 rounded px-2 py-1">
                    <FileText className="w-3 h-3 text-blue-600 shrink-0" />
                    <span className="truncate">Imported from: {pkg.sourceFileName}</span>
                  </div>
                )}

                {/* Items Preview */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 flex-1">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    Included Deliverables ({pkg.items.length})
                  </p>
                  {pkg.items.slice(0, 3).map((item) => {
                    const gross = item.quantity * item.unitPrice;
                    const taxable = gross - (gross * (item.discountPercent || 0)) / 100;
                    return (
                      <div
                        key={item.id}
                        className="flex items-baseline justify-between gap-3 text-xs"
                      >
                        <span className="text-slate-700 dark:text-slate-300 truncate">
                          {item.description}
                        </span>
                        <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 shrink-0">
                          {formatINR(taxable)}
                        </span>
                      </div>
                    );
                  })}
                  {pkg.items.length > 3 && (
                    <p className="text-[11px] text-slate-400 italic">
                      + {pkg.items.length - 3} more item{pkg.items.length - 3 > 1 ? 's' : ''}
                    </p>
                  )}
                </div>

                {/* Price Totals */}
                <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-end justify-between">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                    <p>Subtotal: <span className="font-mono">{formatINR(pkg.subtotal)}</span></p>
                    {pkg.isGstApplicable && (
                      <p>GST: <span className="font-mono">{formatINR(pkg.totalTax)}</span></p>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-400 uppercase tracking-wider">Package Total</p>
                    <p className="text-lg font-bold font-mono text-slate-900 dark:text-white leading-tight">
                      {formatINR(pkg.grandTotal)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200/80 dark:border-slate-800 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2">
                <button
                  onClick={() => onCreateQuoteFromPackage(pkg)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Create Quote</span>
                </button>
                <button
                  onClick={() => onCreateInvoiceFromPackage(pkg)}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 rounded-lg transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Create Invoice</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* IMPORT FROM PDF / DOCUMENT MODAL */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-start sm:items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/50">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-blue-600" />
                  Import Packages from Document
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Upload a PDF, Word document (.docx), image, CSV, TXT, or Markdown file — review extracted packages before saving.
                </p>
              </div>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* Mode Toggle */}
              {extractedDrafts.length === 0 && (
                <div className="inline-flex p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    onClick={() => {
                      setImportMode('file');
                      setParseError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                      importMode === 'file'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    Upload Document
                  </button>
                  <button
                    onClick={() => {
                      setImportMode('text');
                      setParseError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                      importMode === 'text'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                    }`}
                  >
                    <ClipboardList className="w-3.5 h-3.5" />
                    Paste Package Text
                  </button>
                </div>
              )}

              {/* Upload Zone */}
              {importMode === 'file' && extractedDrafts.length === 0 && (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFilePicked(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                    isDragging
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                      : 'border-slate-300 dark:border-slate-700 hover:border-blue-500 bg-slate-50/60 dark:bg-slate-800/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ACCEPTED_DOCUMENT_TYPES}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFilePicked(file);
                      e.target.value = '';
                    }}
                  />

                  {isParsing ? (
                    <div className="space-y-3">
                      <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Extracting package details...
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Reading <span className="font-mono">{selectedFile?.name}</span>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center mx-auto shadow-xs">
                        <FileUp className="w-6 h-6 text-blue-600" />
                      </div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Drop your package PDF or document here, or click to browse
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Supports PDF, DOCX, PNG/JPG/WEBP brochure images, CSV, TXT, MD, JSON (max 10 MB)
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Paste Text Mode */}
              {importMode === 'text' && extractedDrafts.length === 0 && (
                <div className="space-y-3">
                  <textarea
                    rows={8}
                    value={pastedText}
                    onChange={(e) => setPastedText(e.target.value)}
                    placeholder={`Paste your rate card or package proposal here...\n\nExample:\nStarter Website Package - Rs. 45,000 + 18% GST\n- 5-page responsive website\n- Basic SEO & deployment\n\nGrowth SaaS Package - Rs. 1,20,000 + 18% GST\n- React + Node.js web app\n- Payment gateway & admin panel`}
                    className="w-full p-3.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                  />
                  <button
                    onClick={handleParsePastedText}
                    disabled={isParsing || !pastedText.trim()}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg inline-flex items-center gap-2"
                  >
                    {isParsing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Extracting Packages...
                      </>
                    ) : (
                      <>
                        <Upload className="w-3.5 h-3.5" />
                        Extract Packages
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Error Banner */}
              {parseError && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">Could not extract packages</p>
                    <p>{parseError}</p>
                  </div>
                </div>
              )}

              {/* Review Extracted Packages */}
              {extractedDrafts.length > 0 && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Review Extracted Packages ({extractedDrafts.length})
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Verify and edit details before saving to your catalog.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setExtractedDrafts([]);
                        setSelectedDraftIndices([]);
                        setSelectedFile(null);
                      }}
                      className="text-xs font-medium text-blue-600 hover:text-blue-700"
                    >
                      Upload another file
                    </button>
                  </div>

                  {extractedDrafts.map((draft, draftIdx) => {
                    const isChecked = selectedDraftIndices.includes(draftIdx);
                    return (
                      <div
                        key={draftIdx}
                        className={`border rounded-xl overflow-hidden transition-colors ${
                          isChecked
                            ? 'border-blue-500 dark:border-blue-600 bg-white dark:bg-slate-900'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 opacity-75'
                        }`}
                      >
                        <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                          <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-[160px]">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleDraftSelection(draftIdx)}
                              className="w-4 h-4 accent-blue-600 rounded"
                            />
                            <input
                              type="text"
                              value={draft.name}
                              onChange={(e) => updateDraftField(draftIdx, 'name', e.target.value)}
                              className="flex-1 text-sm font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                            />
                          </label>

                          <div className="flex items-center gap-3 text-xs">
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              Total: {formatINR(draft.grandTotal)}
                            </span>
                          </div>
                        </div>

                        <div className="p-4 space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                                Category
                              </label>
                              <input
                                type="text"
                                value={draft.category}
                                onChange={(e) =>
                                  updateDraftField(draftIdx, 'category', e.target.value)
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                                Billing Cycle
                              </label>
                              <select
                                value={draft.billingCycle}
                                onChange={(e) =>
                                  updateDraftField(
                                    draftIdx,
                                    'billingCycle',
                                    e.target.value as PackageBillingCycle
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                              >
                                <option value="one-time">One-Time</option>
                                <option value="monthly">Monthly</option>
                                <option value="quarterly">Quarterly</option>
                                <option value="annual">Annual</option>
                              </select>
                            </div>
                            <div className="flex items-end pb-1">
                              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={draft.isGstApplicable}
                                  onChange={(e) =>
                                    updateDraftField(draftIdx, 'isGstApplicable', e.target.checked)
                                  }
                                  className="w-4 h-4 accent-blue-600 rounded"
                                />
                                GST Applicable
                              </label>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 uppercase mb-1">
                              Description
                            </label>
                            <textarea
                              rows={2}
                              value={draft.description}
                              onChange={(e) =>
                                updateDraftField(draftIdx, 'description', e.target.value)
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                            />
                          </div>

                          {/* Editable Extracted Line Items */}
                          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                            <table className="w-full text-xs min-w-[640px]">
                              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[10px] uppercase text-slate-500">
                                <tr>
                                  <th className="text-left px-2.5 py-2">Description</th>
                                  <th className="text-left px-2 py-2 w-24">HSN/SAC</th>
                                  <th className="text-right px-2 py-2 w-16">Qty</th>
                                  <th className="text-left px-2 py-2 w-20">Unit</th>
                                  <th className="text-right px-2 py-2 w-28">Unit Price</th>
                                  <th className="text-right px-2 py-2 w-16">Disc %</th>
                                  {draft.isGstApplicable && (
                                    <th className="text-right px-2 py-2 w-16">GST %</th>
                                  )}
                                  <th className="w-9" />
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {draft.items.map((it, itemIdx) => (
                                  <tr key={it.id || itemIdx}>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={it.description}
                                        onChange={(e) =>
                                          updateDraftItem(draftIdx, itemIdx, 'description', e.target.value)
                                        }
                                        className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={it.hsnSac}
                                        onChange={(e) =>
                                          updateDraftItem(draftIdx, itemIdx, 'hsnSac', e.target.value)
                                        }
                                        className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="number"
                                        min={0.01}
                                        step="any"
                                        value={it.quantity}
                                        onChange={(e) =>
                                          updateDraftItem(
                                            draftIdx,
                                            itemIdx,
                                            'quantity',
                                            Number(e.target.value) || 0
                                          )
                                        }
                                        className="w-full px-2 py-1 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="text"
                                        value={it.unit}
                                        onChange={(e) =>
                                          updateDraftItem(draftIdx, itemIdx, 'unit', e.target.value)
                                        }
                                        className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={it.unitPrice}
                                        onChange={(e) =>
                                          updateDraftItem(
                                            draftIdx,
                                            itemIdx,
                                            'unitPrice',
                                            Number(e.target.value) || 0
                                          )
                                        }
                                        className="w-full px-2 py-1 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    <td className="p-1.5">
                                      <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        step="any"
                                        value={it.discountPercent}
                                        onChange={(e) =>
                                          updateDraftItem(
                                            draftIdx,
                                            itemIdx,
                                            'discountPercent',
                                            Number(e.target.value) || 0
                                          )
                                        }
                                        className="w-full px-2 py-1 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                      />
                                    </td>
                                    {draft.isGstApplicable && (
                                      <td className="p-1.5">
                                        <input
                                          type="number"
                                          min={0}
                                          max={28}
                                          value={it.taxRate}
                                          onChange={(e) =>
                                            updateDraftItem(
                                              draftIdx,
                                              itemIdx,
                                              'taxRate',
                                              Number(e.target.value) || 0
                                            )
                                          }
                                          className="w-full px-2 py-1 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                                        />
                                      </td>
                                    )}
                                    <td className="p-1.5 text-center">
                                      {draft.items.length > 1 && (
                                        <button
                                          onClick={() => removeDraftItem(draftIdx, itemIdx)}
                                          className="p-1 text-slate-400 hover:text-rose-600"
                                          title="Remove row"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          <div className="flex items-center justify-between text-xs">
                            <button
                              type="button"
                              onClick={() => addDraftItem(draftIdx)}
                              className="text-blue-600 hover:text-blue-700 font-semibold inline-flex items-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Add Line Item
                            </button>
                            <div className="text-right font-mono text-slate-600 dark:text-slate-400 space-x-3">
                              <span>Subtotal: {formatINR(draft.subtotal)}</span>
                              {draft.isGstApplicable && (
                                <span>GST: {formatINR(draft.totalTax)}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setIsImportOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700 rounded-lg"
              >
                Cancel
              </button>
              {extractedDrafts.length > 0 && (
                <button
                  onClick={handleSaveExtractedPackages}
                  disabled={selectedDraftIndices.length === 0}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Save {selectedDraftIndices.length} Selected{' '}
                  {selectedDraftIndices.length === 1 ? 'Package' : 'Packages'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MANUAL CREATE / EDIT PACKAGE MODAL */}
      {isEditorOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs">
          <form
            onSubmit={handleSaveManualPackage}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-800/50">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingId ? 'Edit Package' : 'Create New Package'}
              </h2>
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Package Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={formState.name}
                    onChange={(e) => setFormState((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g., Enterprise SaaS Launch Package"
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={formState.category}
                    onChange={(e) => setFormState((p) => ({ ...p, category: e.target.value }))}
                    placeholder="Web Development, Cloud & DevOps, AI..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      Billing Cycle
                    </label>
                    <select
                      value={formState.billingCycle}
                      onChange={(e) =>
                        setFormState((p) => ({
                          ...p,
                          billingCycle: e.target.value as PackageBillingCycle,
                        }))
                      }
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    >
                      <option value="one-time">One-Time</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </div>

                  <div className="flex items-end pb-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formState.isGstApplicable}
                        onChange={(e) => {
                          const isGst = e.target.checked;
                          setFormState((prev) => {
                            const nextItems = prev.items.map((it) => ({
                              ...it,
                              taxRate: isGst ? (it.taxRate > 0 ? it.taxRate : 18) : 0,
                            }));
                            const totals = recalculatePackageTotals(nextItems, isGst);
                            return { ...prev, isGstApplicable: isGst, items: nextItems, ...totals };
                          });
                        }}
                        className="w-4 h-4 accent-blue-600 rounded"
                      />
                      With GST
                    </label>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Summary Description
                  </label>
                  <textarea
                    rows={2}
                    value={formState.description}
                    onChange={(e) => setFormState((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Concise overview of what this package delivers..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Package Line Items & Deliverables
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const item = EMPTY_ITEM();
                      item.taxRate = formState.isGstApplicable ? 18 : 0;
                      setFormState((p) => ({ ...p, items: [...p.items, item] }));
                    }}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Item
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-xs min-w-[660px]">
                    <thead className="bg-slate-50 dark:bg-slate-800 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="text-left px-2.5 py-2">Description</th>
                        <th className="text-left px-2 py-2 w-28">SAC Code</th>
                        <th className="text-right px-2 py-2 w-16">Qty</th>
                        <th className="text-left px-2 py-2 w-20">Unit</th>
                        <th className="text-right px-2 py-2 w-28">Unit Price</th>
                        <th className="text-right px-2 py-2 w-16">Disc %</th>
                        {formState.isGstApplicable && (
                          <th className="text-right px-2 py-2 w-16">GST %</th>
                        )}
                        <th className="w-9" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {formState.items.map((item, idx) => (
                        <tr key={item.id}>
                          <td className="p-1.5">
                            <input
                              required
                              type="text"
                              value={item.description}
                              onChange={(e) => updateFormItem(idx, 'description', e.target.value)}
                              placeholder="Deliverable or service description"
                              className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <select
                              value={item.hsnSac}
                              onChange={(e) => updateFormItem(idx, 'hsnSac', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            >
                              {COMMON_IT_SAC_CODES.map((sac) => (
                                <option key={sac.sac} value={sac.sac}>
                                  {sac.sac}
                                </option>
                              ))}
                              {!COMMON_IT_SAC_CODES.some((s) => s.sac === item.hsnSac) && (
                                <option value={item.hsnSac}>{item.hsnSac}</option>
                              )}
                            </select>
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min={0.01}
                              step="any"
                              value={item.quantity}
                              onChange={(e) =>
                                updateFormItem(idx, 'quantity', Number(e.target.value) || 0)
                              }
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={item.unit}
                              onChange={(e) => updateFormItem(idx, 'unit', e.target.value)}
                              className="w-full px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateFormItem(idx, 'unitPrice', Number(e.target.value) || 0)
                              }
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="any"
                              value={item.discountPercent}
                              onChange={(e) =>
                                updateFormItem(idx, 'discountPercent', Number(e.target.value) || 0)
                              }
                              className="w-full px-2 py-1.5 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                            />
                          </td>
                          {formState.isGstApplicable && (
                            <td className="p-1.5">
                              <select
                                value={item.taxRate}
                                onChange={(e) =>
                                  updateFormItem(idx, 'taxRate', Number(e.target.value))
                                }
                                className="w-full px-1.5 py-1.5 text-xs text-right font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                              >
                                {[0, 5, 12, 18, 28].map((r) => (
                                  <option key={r} value={r}>
                                    {r}%
                                  </option>
                                ))}
                              </select>
                            </td>
                          )}
                          <td className="p-1.5 text-center">
                            {formState.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setFormState((prev) => {
                                    const nextItems = prev.items.filter((_, i) => i !== idx);
                                    const totals = recalculatePackageTotals(
                                      nextItems,
                                      prev.isGstApplicable
                                    );
                                    return { ...prev, items: nextItems, ...totals };
                                  });
                                }}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-2">
                  <div className="w-64 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3 space-y-1 text-xs font-mono">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Subtotal</span>
                      <span>{formatINR(formState.subtotal)}</span>
                    </div>
                    {formState.isGstApplicable && (
                      <div className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Total GST</span>
                        <span>{formatINR(formState.totalTax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-slate-900 dark:text-white border-t border-slate-200 dark:border-slate-700 pt-1.5">
                      <span>Grand Total</span>
                      <span>{formatINR(formState.grandTotal)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Default Notes
                  </label>
                  <textarea
                    rows={2}
                    value={formState.notes || ''}
                    onChange={(e) => setFormState((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Delivery timeline, SLA, inclusions..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Payment Terms & Milestones
                  </label>
                  <textarea
                    rows={2}
                    value={formState.termsAndConditions || ''}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, termsAndConditions: e.target.value }))
                    }
                    placeholder="e.g., 50% advance, 50% on delivery..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsEditorOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                {editingId ? 'Save Changes' : 'Create Package'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
