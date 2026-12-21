import React, { useState } from 'react';
import {
  Building2,
  Upload,
  QrCode,
  Save,
  CheckCircle,
  Download,
  UploadCloud,
  Landmark,
  ShieldCheck,
  FileText,
  Users,
  Plus,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { CompanyProfile, CompanyAuthority } from '../../types';
import { INDIAN_STATES } from '../../data/indianStates';
import { generateUpiString } from '../../services/pdfGenerator';
import { getIndianFinancialYear, normalizeInvoicePrefix } from '../../services/gstCalculator';

interface CompanyProfilePageProps {
  company: CompanyProfile;
  onSaveProfile: (profile: CompanyProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => boolean;
  onClearWorkspaceData: () => void;
}

const getInitialAuthorities = (prof: CompanyProfile): CompanyAuthority[] =>
  Array.isArray(prof.authorities) && prof.authorities.length > 0
    ? prof.authorities
    : [{ id: 'auth_1', name: '', position: 'Authorised Signatory', din: '' }];

export const CompanyProfilePage: React.FC<CompanyProfilePageProps> = ({
  company,
  onSaveProfile,
  onExportBackup,
  onImportBackup,
  onClearWorkspaceData,
}) => {
  const [formData, setFormData] = useState<CompanyProfile>({
    ...company,
    country: company.country || 'India',
    authorities: getInitialAuthorities(company),
  });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [liveQr, setLiveQr] = useState<string>('');
  const [importStatus, setImportStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  React.useEffect(() => {
    setFormData({
      ...company,
      country: company.country || 'India',
      authorities: getInitialAuthorities(company),
    });
  }, [company]);

  React.useEffect(() => {
    let active = true;
    async function updateQr() {
      if (!formData.upiId?.trim()) {
        setLiveQr('');
        return;
      }
      try {
        const upi = generateUpiString(
          formData.upiId.trim(),
          formData.name || 'Payment',
          1000,
          'PREVIEW'
        );
        const QRCode = (await import('qrcode')).default;
        const data = await QRCode.toDataURL(upi, { margin: 1, width: 140 });
        if (active) setLiveQr(data);
      } catch (e) {
        console.warn('QR preview generation error', e);
      }
    }
    updateQr();
    return () => {
      active = false;
    };
  }, [formData.upiId, formData.name]);

  const handleStateChange = (stateName: string) => {
    const found = INDIAN_STATES.find((s) => s.name === stateName);
    setFormData((prev) => ({
      ...prev,
      state: stateName,
      stateCode: found ? found.code : prev.stateCode,
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMsg('Logo file must be under 1.5 MB so it saves reliably in your browser.');
      return;
    }
    setErrorMsg('');
    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({
        ...prev,
        logoUrl: reader.result as string,
      }));
    };
    reader.readAsDataURL(file);
  };

  const authoritiesList = formData.authorities || [];

  const handleAuthorityCountChange = (nextCountRaw: number) => {
    const nextCount = Math.max(1, Math.min(10, Math.floor(nextCountRaw) || 1));
    setFormData((prev) => {
      const current = prev.authorities || [];
      if (nextCount === current.length) return prev;
      if (nextCount < current.length) {
        return { ...prev, authorities: current.slice(0, nextCount) };
      }
      const additions: CompanyAuthority[] = Array.from(
        { length: nextCount - current.length },
        (_, i) => ({
          id: `auth_${Date.now()}_${i}`,
          name: '',
          position: '',
          din: '',
        })
      );
      return { ...prev, authorities: [...current, ...additions] };
    });
  };

  const handleUpdateAuthority = (
    index: number,
    field: keyof Omit<CompanyAuthority, 'id'>,
    value: string
  ) => {
    setFormData((prev) => {
      const current = [...(prev.authorities || [])];
      if (!current[index]) return prev;
      current[index] = {
        ...current[index],
        [field]: field === 'din' ? value.toUpperCase() : value,
      };
      return { ...prev, authorities: current };
    });
  };

  const handleRemoveAuthority = (index: number) => {
    if (authoritiesList.length <= 1) return;
    setFormData((prev) => ({
      ...prev,
      authorities: (prev.authorities || []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!formData.name.trim()) {
      setErrorMsg('Please enter your company legal name.');
      return;
    }
    const cleanedAuthorities = (formData.authorities || []).filter((a) => a.name.trim());
    if (cleanedAuthorities.length === 0) {
      setErrorMsg('Please enter at least one authorised signatory name.');
      return;
    }
    onSaveProfile({
      ...formData,
      name: formData.name.trim(),
      invoicePrefix: normalizeInvoicePrefix(formData.invoicePrefix),
      authorities: cleanedAuthorities,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3500);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = onImportBackup(reader.result as string);
      setImportStatus(
        ok
          ? { text: 'Backup restored successfully.', ok: true }
          : { text: 'Could not read backup JSON file.', ok: false }
      );
      setTimeout(() => setImportStatus(null), 4000);
    };
    reader.readAsText(file);
  };

  const sampleInvoiceNo = `${normalizeInvoicePrefix(formData.invoicePrefix)}/${getIndianFinancialYear()}/001`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white tracking-tight">
            Company Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Your logo, address, GSTIN, bank/UPI details, and authorised signatory names automatically apply to all invoices, quotations, receipts, and PDFs.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 text-xs font-semibold rounded-lg">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Company settings saved</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* Section 1: Company Identity & Logo */}
        <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-navy-800 pb-3">
            <Building2 className="w-4 h-4 text-gold-600 dark:text-gold-400" />
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">
              Company Identity & Branding
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                Company Logo
              </label>
              <div className="border border-dashed border-slate-300 dark:border-navy-700 rounded-xl p-4 text-center flex flex-col items-center justify-center bg-slate-50 dark:bg-navy-800/40">
                {formData.logoUrl ? (
                  <img
                    src={formData.logoUrl}
                    alt="Company Logo"
                    className="w-24 h-24 object-contain rounded-lg border border-slate-200 dark:border-navy-700 bg-white p-1.5 mb-2"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-navy-900 border border-gold-500/50 text-gold-400 flex items-center justify-center font-bold text-2xl mb-2">
                    {(formData.name || 'C').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <label className="cursor-pointer px-3 py-1.5 text-xs font-semibold text-navy-900 dark:text-gold-400 hover:underline flex items-center gap-1.5">
                    <Upload className="w-3 h-3" />
                    <span>{formData.logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                  </label>
                  {formData.logoUrl && (
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, logoUrl: '' }))}
                      className="text-[11px] text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 mt-1">PNG, JPG or WEBP (max 1.5 MB)</p>
              </div>
            </div>

            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter registered company name"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={formData.tagline || ''}
                  onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                  placeholder="e.g. Innovate. Integrate. Ascend."
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Official Email *
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="billing@company.com"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 ..."
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Website
                </label>
                <input
                  type="text"
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Invoice Prefix
                </label>
                <input
                  type="text"
                  value={formData.invoicePrefix || ''}
                  onChange={(e) => setFormData({ ...formData, invoicePrefix: e.target.value.toUpperCase() })}
                  placeholder="XP"
                  className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-gold-500"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Format preview: <span className="font-mono font-semibold text-navy-900 dark:text-gold-400">{sampleInvoiceNo}</span>
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: Tax & Registered Address */}
        <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-navy-800 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">
              Registered Address & Tax Details
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                GSTIN (optional)
              </label>
              <input
                type="text"
                maxLength={15}
                value={formData.gstin}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setFormData((prev) => {
                    const next = { ...prev, gstin: val };
                    if (val.length >= 2) {
                      const match = INDIAN_STATES.find((s) => s.code === val.substring(0, 2));
                      if (match) {
                        next.state = match.name;
                        next.stateCode = match.code;
                      }
                    }
                    return next;
                  });
                }}
                placeholder="15-digit GSTIN"
                className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                PAN (optional)
              </label>
              <input
                type="text"
                maxLength={10}
                value={formData.pan}
                onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                placeholder="10-digit PAN"
                className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Home State (GST Place of Supply)
              </label>
              <select
                value={formData.state}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.name}>
                    {st.name} (Code: {st.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Registered Business Address
              </label>
              <input
                type="text"
                value={formData.addressLine1}
                onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
                placeholder="Building, street, area"
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                City
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                placeholder="City"
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                PIN Code
              </label>
              <input
                type="text"
                value={formData.pincode}
                onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                placeholder="PIN code"
                className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Country
              </label>
              <input
                type="text"
                value={formData.country || 'India'}
                onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Quotation Prefix
              </label>
              <input
                type="text"
                value={formData.quotationPrefix || 'QT'}
                onChange={(e) => setFormData({ ...formData, quotationPrefix: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Bank & UPI Details */}
        <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-navy-800 pb-3">
            <Landmark className="w-4 h-4 text-navy-800 dark:text-gold-400" />
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">
              Bank Account & UPI Details
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bank Name
                </label>
                <input
                  type="text"
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  placeholder="Bank name"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Account Number
                </label>
                <input
                  type="text"
                  value={formData.bankAccountNo}
                  onChange={(e) => setFormData({ ...formData, bankAccountNo: e.target.value })}
                  placeholder="Account number"
                  className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  value={formData.bankIfsc}
                  onChange={(e) => setFormData({ ...formData, bankIfsc: e.target.value.toUpperCase() })}
                  placeholder="IFSC code"
                  className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch
                </label>
                <input
                  type="text"
                  value={formData.bankBranch}
                  onChange={(e) => setFormData({ ...formData, bankBranch: e.target.value })}
                  placeholder="Branch name"
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  UPI ID (for invoice QR code)
                </label>
                <input
                  type="text"
                  value={formData.upiId}
                  onChange={(e) => setFormData({ ...formData, upiId: e.target.value })}
                  placeholder="yourname@bank"
                  className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-navy-800/40 border border-slate-200 dark:border-navy-700 rounded-xl p-4 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider mb-2">
                UPI QR Preview
              </span>
              {liveQr ? (
                <img
                  src={liveQr}
                  alt="UPI QR Preview"
                  className="w-28 h-28 border border-slate-200 rounded-lg bg-white p-1.5 shadow-xs"
                />
              ) : (
                <div className="w-28 h-28 bg-slate-200/70 dark:bg-navy-800 flex items-center justify-center rounded-lg">
                  <QrCode className="w-8 h-8 text-slate-400" />
                </div>
              )}
              <p className="text-[10px] text-slate-500 font-mono mt-2 truncate max-w-[180px]">
                {formData.upiId || 'Enter UPI ID to enable QR'}
              </p>
            </div>
          </div>
        </div>

        {/* Section 4: Authorised Signatories */}
        <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-navy-800 pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-gold-600 dark:text-gold-400" />
              <div>
                <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                  Authorised Signatories
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  These names and designations appear on every invoice, quotation, receipt, and PDF.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleAuthorityCountChange(authoritiesList.length + 1)}
              disabled={authoritiesList.length >= 10}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 disabled:opacity-40 rounded-lg flex items-center gap-1 transition-colors self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Signatory</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {authoritiesList.map((auth, idx) => (
              <div
                key={auth.id}
                className="border border-slate-200 dark:border-navy-700 rounded-xl p-4 bg-slate-50/70 dark:bg-navy-800/40 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-navy-900 dark:text-gold-300">
                    Signatory #{idx + 1}
                  </span>
                  {authoritiesList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAuthority(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      title="Remove signatory"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={auth.name}
                      onChange={(e) => handleUpdateAuthority(idx, 'name', e.target.value)}
                      placeholder="Authorised signatory name"
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Designation
                    </label>
                    <input
                      type="text"
                      value={auth.position}
                      onChange={(e) => handleUpdateAuthority(idx, 'position', e.target.value)}
                      placeholder="Director / Founder"
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      DIN (optional)
                    </label>
                    <input
                      type="text"
                      value={auth.din || ''}
                      onChange={(e) => handleUpdateAuthority(idx, 'din', e.target.value)}
                      placeholder="DIN number"
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-900 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 5: Defaults */}
        <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-navy-800 pb-3">
            <FileText className="w-4 h-4 text-navy-800 dark:text-gold-400" />
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">
              Default Payment Terms & Invoice Notes
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Invoice Notes
              </label>
              <textarea
                rows={2}
                value={formData.defaultInvoiceNotes || ''}
                onChange={(e) => setFormData({ ...formData, defaultInvoiceNotes: e.target.value })}
                placeholder="Thank you note shown on newly created invoices"
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Payment Terms & Conditions
              </label>
              <textarea
                rows={4}
                value={formData.defaultTerms || ''}
                onChange={(e) => setFormData({ ...formData, defaultTerms: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        {/* Save & Backup Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 rounded-lg flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Backup</span>
            </button>

            <label className="cursor-pointer px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 rounded-lg flex items-center gap-1.5">
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Restore Backup</span>
              <input type="file" accept=".json" onChange={handleImportFile} className="hidden" />
            </label>

            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 rounded-lg"
              >
                Clear Records
              </button>
            ) : (
              <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-900/50">
                <span className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                  Clear all clients & invoices?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearWorkspaceData();
                    setConfirmClear(false);
                  }}
                  className="text-[11px] font-bold text-rose-700 dark:text-rose-300 underline"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] text-slate-500"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:hover:bg-gold-400 dark:text-navy-950 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5 self-end sm:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Company Settings</span>
          </button>
        </div>

        {importStatus && (
          <p className={`text-xs font-medium ${importStatus.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
            {importStatus.text}
          </p>
        )}
      </form>
    </div>
  );
};
