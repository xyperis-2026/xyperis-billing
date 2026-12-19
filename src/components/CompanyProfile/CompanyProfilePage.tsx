import React, { useState } from 'react';
import {
  Building2,
  Upload,
  QrCode,
  Save,
  CheckCircle,
  RotateCcw,
  Download,
  UploadCloud,
  Globe,
  Mail,
  Phone,
  Landmark,
  ShieldCheck,
  FileText,
  Users,
  Plus,
  Trash2,
} from 'lucide-react';
import { CompanyProfile, CompanyAuthority } from '../../types';
import { INDIAN_STATES } from '../../data/indianStates';
import { generateUpiString } from '../../services/pdfGenerator';

interface CompanyProfilePageProps {
  company: CompanyProfile;
  onSaveProfile: (profile: CompanyProfile) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => boolean;
  onResetDemoData: () => void;
}

export const CompanyProfilePage: React.FC<CompanyProfilePageProps> = ({
  company,
  onSaveProfile,
  onExportBackup,
  onImportBackup,
  onResetDemoData,
}) => {
  const getNormalizedAuthorities = (prof: CompanyProfile): CompanyAuthority[] =>
    prof.authorities && prof.authorities.length > 0
      ? prof.authorities
      : [
          { id: 'auth_1', name: 'Sanjay R', position: 'Founder', din: '' },
          { id: 'auth_2', name: 'Samikshaa S', position: 'Founder', din: '' },
        ];

  const [formData, setFormData] = useState<CompanyProfile>({
    ...company,
    authorities: getNormalizedAuthorities(company),
  });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [liveQr, setLiveQr] = useState<string>('');
  const [importStatus, setImportStatus] = useState<string>('');

  React.useEffect(() => {
    setFormData({
      ...company,
      authorities: getNormalizedAuthorities(company),
    });
  }, [company]);

  // Update QR preview whenever UPI ID or bank name changes
  React.useEffect(() => {
    async function updateQr() {
      try {
        const upi = generateUpiString(
          formData.upiId || 'billing@bank',
          formData.name,
          1000,
          'DEMO-TEST'
        );
        const QRCode = (await import('qrcode')).default;
        const data = await QRCode.toDataURL(upi, { margin: 1, width: 140 });
        setLiveQr(data);
      } catch (e) {
        console.warn('QR preview generation error', e);
      }
    }
    updateQr();
  }, [formData.upiId, formData.name]);

  const handleStateChange = (stateName: string) => {
    const found = INDIAN_STATES.find((s) => s.name === stateName);
    setFormData((prev) => ({
      ...prev,
      state: stateName,
      stateCode: found ? found.code : '29',
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setFormData((prev) => ({
          ...prev,
          logoUrl: reader.result as string,
        }));
      };
      reader.readAsDataURL(file);
    }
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

  const handleAddAuthority = () => {
    if (authoritiesList.length >= 10) return;
    handleAuthorityCountChange(authoritiesList.length + 1);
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
    onSaveProfile(formData);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const ok = onImportBackup(reader.result as string);
        if (ok) {
          setImportStatus('Backup restored successfully!');
        } else {
          setImportStatus('Failed to parse backup JSON.');
        }
        setTimeout(() => setImportStatus(''), 4000);
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Company Profile & Banking Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            These credentials, registered address, GSTIN, and bank UPI details automatically reflect across all generated invoices and PDFs.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 text-xs font-medium rounded-lg">
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Profile saved successfully!</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* Section 1: Business Identity & Logo */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Building2 className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Company Identity & Branding
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Logo Preview and Upload */}
            <div className="space-y-2">
              <label className="block font-medium text-slate-700 dark:text-slate-300">
                Official Company Logo
              </label>
              <div className="border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-800/40">
                {formData.logoUrl ? (
                  <img
                    src={formData.logoUrl}
                    alt="Logo"
                    className="w-24 h-24 object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 mb-2"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-2xl mb-2">
                    {formData.name.charAt(0) || 'X'}
                  </div>
                )}
                <label className="cursor-pointer px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1.5">
                  <Upload className="w-3 h-3" />
                  <span>Upload New Logo</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                <p className="text-[10px] text-slate-400 mt-1">PNG, JPG or SVG up to 2MB</p>
              </div>
            </div>

            {/* Business info */}
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Registered Legal Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Xyperis Pvt. Ltd."
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Business Tagline / Subtitle
                </label>
                <input
                  type="text"
                  value={formData.tagline || ''}
                  onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                  placeholder="e.g. Enterprise Cloud Architecture & Custom Software Engineering"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Official Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="finance@nexora.cloud"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Telephone / Support Hotline
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="+91 80 4920 8800"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Website URL
                </label>
                <input
                  type="text"
                  value={formData.website}
                  onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                  placeholder="https://nexora.cloud"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Invoice Number Prefix
                </label>
                <input
                  type="text"
                  value={formData.invoicePrefix || 'INV-2026-'}
                  onChange={(e) => setFormData({ ...formData, invoicePrefix: e.target.value })}
                  placeholder="INV-2026-"
                  className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 2: GSTIN, PAN & Registered Address */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              GST Registration & Registered Address
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company GSTIN (15 Digits) *
              </label>
              <input
                type="text"
                required
                value={formData.gstin}
                onChange={(e) => {
                  const val = e.target.value.toUpperCase();
                  setFormData((prev) => ({ ...prev, gstin: val }));
                  if (val.length >= 2) {
                    const code = val.substring(0, 2);
                    const match = INDIAN_STATES.find((s) => s.code === code);
                    if (match) {
                      setFormData((prev) => ({
                        ...prev,
                        state: match.name,
                        stateCode: match.code,
                      }));
                    }
                  }
                }}
                placeholder="29AAACN1234F1Z8"
                className="w-full px-3 py-1.5 font-mono font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
              <p className="text-[10px] text-slate-400 mt-0.5">First 2 digits set company state code</p>
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Company PAN *
              </label>
              <input
                type="text"
                required
                value={formData.pan}
                onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                placeholder="AAACN1234F"
                className="w-full px-3 py-1.5 font-mono font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Home State & GST State Code
              </label>
              <select
                value={formData.state}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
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
                Address Line 1 (Building / Floor / Tech Zone)
              </label>
              <input
                type="text"
                value={formData.addressLine1}
                onChange={(e) => setFormData({ ...formData, addressLine1: e.target.value })}
                placeholder="Level 4, Innovatech Towers, Outer Ring Road"
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                City & PIN Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  placeholder="Bengaluru"
                  className="w-2/3 px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={formData.pincode}
                  onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
                  placeholder="560103"
                  className="w-1/3 px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Section 3: Banking & UPI QR Code */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <Landmark className="w-4 h-4 text-blue-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bank Account & Real-Time UPI QR Integration
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="md:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Bank Name *
                </label>
                <input
                  type="text"
                  required
                  value={formData.bankName}
                  onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                  placeholder="e.g. HDFC Bank Ltd."
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Account Number *
                </label>
                <input
                  type="text"
                  required
                  value={formData.bankAccountNo}
                  onChange={(e) => setFormData({ ...formData, bankAccountNo: e.target.value })}
                  placeholder="50200048192841"
                  className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  IFSC Code *
                </label>
                <input
                  type="text"
                  required
                  value={formData.bankIfsc}
                  onChange={(e) => setFormData({ ...formData, bankIfsc: e.target.value.toUpperCase() })}
                  placeholder="HDFC0001234"
                  className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch Name
                </label>
                <input
                  type="text"
                  value={formData.bankBranch}
                  onChange={(e) => setFormData({ ...formData, bankBranch: e.target.value })}
                  placeholder="Koramangala 4th Block, Bengaluru"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  UPI VPA ID (For Instant In-Invoice QR Payment) *
                </label>
                <input
                  type="text"
                  required
                  value={formData.upiId}
                  onChange={(e) => setFormData({ ...formData, upiId: e.target.value })}
                  placeholder="nexoratech@hdfcbank"
                  className="w-full px-3 py-1.5 font-mono font-medium border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Live QR Code Sandbox */}
            <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col items-center justify-center text-center">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">
                Live UPI QR Preview
              </span>
              {liveQr ? (
                <img
                  src={liveQr}
                  alt="Live UPI QR"
                  className="w-28 h-28 border border-slate-200 rounded-lg bg-white p-1.5 shadow-xs"
                />
              ) : (
                <div className="w-28 h-28 bg-slate-200 flex items-center justify-center rounded">
                  <QrCode className="w-8 h-8 text-slate-400" />
                </div>
              )}
              <p className="text-[10px] text-slate-500 font-mono mt-2 truncate max-w-[180px]">
                {formData.upiId}
              </p>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                Renders dynamically on each invoice PDF!
              </p>
            </div>
          </div>
        </div>

        {/* Section 4: Founders & Authorized Signatories */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-600" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Founders & Authorized Signatories
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  These names, positions, and DIN numbers automatically appear in Invoice & Quotation signature blocks and PDFs.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                No. of Authorities:
              </label>
              <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => handleAuthorityCountChange(authoritiesList.length - 1)}
                  disabled={authoritiesList.length <= 1}
                  className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Decrease number of authorities"
                >
                  −
                </button>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={authoritiesList.length}
                  onChange={(e) => handleAuthorityCountChange(Number(e.target.value))}
                  className="w-10 text-center py-1 text-xs font-mono font-bold bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-x border-slate-300 dark:border-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAuthorityCountChange(authoritiesList.length + 1)}
                  disabled={authoritiesList.length >= 10}
                  className="px-2.5 py-1 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                  aria-label="Increase number of authorities"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddAuthority}
                disabled={authoritiesList.length >= 10}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-40 rounded-lg flex items-center gap-1 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Authority</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {authoritiesList.map((auth, idx) => (
              <div
                key={auth.id}
                className="border border-slate-200 dark:border-slate-700/80 rounded-xl p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Authority #{idx + 1}
                  </span>
                  {authoritiesList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveAuthority(idx)}
                      className="p-1 text-slate-400 hover:text-rose-600 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                      title={`Remove Authority #${idx + 1}`}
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
                      placeholder="e.g. Sanjay R"
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Position / Designation *
                    </label>
                    <input
                      type="text"
                      required
                      value={auth.position}
                      onChange={(e) => handleUpdateAuthority(idx, 'position', e.target.value)}
                      placeholder="e.g. Founder, Director"
                      className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Identification Number (DIN)
                    </label>
                    <input
                      type="text"
                      value={auth.din || ''}
                      onChange={(e) => handleUpdateAuthority(idx, 'din', e.target.value)}
                      placeholder="e.g. 09876543"
                      className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 5: Social Media & Default Terms */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <FileText className="w-4 h-4 text-purple-600" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Default Terms & Social Presence
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                LinkedIn URL
              </label>
              <input
                type="text"
                value={formData.socialLinks?.linkedin || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    socialLinks: { ...formData.socialLinks, linkedin: e.target.value },
                  })
                }
                placeholder="https://linkedin.com/company/xyperis"
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Twitter / X URL
              </label>
              <input
                type="text"
                value={formData.socialLinks?.twitter || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    socialLinks: { ...formData.socialLinks, twitter: e.target.value },
                  })
                }
                placeholder="https://x.com/xyperis_tech"
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                GitHub / Tech URL
              </label>
              <input
                type="text"
                value={formData.socialLinks?.github || ''}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    socialLinks: { ...formData.socialLinks, github: e.target.value },
                  })
                }
                placeholder="https://github.com/xyperis"
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default Terms & Payment Conditions
              </label>
              <textarea
                rows={3}
                value={formData.defaultTerms || ''}
                onChange={(e) => setFormData({ ...formData, defaultTerms: e.target.value })}
                className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-[11px]"
              />
            </div>
          </div>
        </div>

        {/* Save Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onExportBackup}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
              title="Download full JSON database backup"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Database Backup</span>
            </button>

            <label className="cursor-pointer px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors">
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Restore Backup</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => {
                if (confirm('Reset all clients, invoices, and settings to initial demo data?')) {
                  onResetDemoData();
                }
              }}
              className="px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-600 rounded-lg flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo</span>
            </button>
          </div>

          <button
            type="submit"
            className="px-5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors flex items-center justify-center gap-1.5 self-end sm:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Company Profile</span>
          </button>
        </div>

        {importStatus && (
          <p className="text-xs text-indigo-600 font-medium">{importStatus}</p>
        )}
      </form>
    </div>
  );
};
