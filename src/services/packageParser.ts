import { LineItem, PackageBillingCycle, ServicePackage } from '../types';
import { authFetch } from './authClient';

export const ACCEPTED_DOCUMENT_TYPES =
  '.pdf,.docx,.png,.jpg,.jpeg,.webp,.gif,.txt,.csv,.md,.json';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ExtractedPackageDraft {
  name: string;
  category: string;
  description: string;
  billingCycle: PackageBillingCycle;
  isGstApplicable: boolean;
  items: LineItem[];
  subtotal: number;
  totalTax: number;
  grandTotal: number;
  notes?: string;
  termsAndConditions?: string;
  sourceFileName?: string;
}

export function recalculatePackageTotals(
  items: LineItem[],
  isGstApplicable: boolean
): { subtotal: number; totalTax: number; grandTotal: number } {
  let subtotal = 0;
  let totalTax = 0;

  for (const item of items) {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    const disc = Number(item.discountPercent) || 0;
    const taxRate = isGstApplicable ? Number(item.taxRate) || 0 : 0;

    const gross = qty * price;
    const taxable = gross - (gross * disc) / 100;
    const tax = (taxable * taxRate) / 100;

    subtotal += taxable;
    totalTax += tax;
  }

  const roundedSub = Math.round(subtotal * 100) / 100;
  const roundedTax = Math.round(totalTax * 100) / 100;

  return {
    subtotal: roundedSub,
    totalTax: roundedTax,
    grandTotal: Math.round((roundedSub + roundedTax) * 100) / 100,
  };
}

export function buildPackageFromDraft(
  draft: ExtractedPackageDraft,
  existingCount: number
): ServicePackage {
  const now = new Date().toISOString();
  const normalizedItems = draft.items.map((item, idx) => ({
    ...item,
    id: item.id || `pitem_${Date.now()}_${idx}`,
    taxRate: draft.isGstApplicable ? item.taxRate : 0,
  }));
  const totals = recalculatePackageTotals(normalizedItems, draft.isGstApplicable);
  const codeNumber = String(existingCount + 1).padStart(2, '0');
  const categoryPrefix = (draft.category || 'IT')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase() || 'PKG';

  return {
    id: `pkg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    code: `PKG-${categoryPrefix}-${codeNumber}`,
    name: draft.name.trim(),
    category: draft.category.trim() || 'IT Services',
    description: draft.description.trim(),
    billingCycle: draft.billingCycle,
    isGstApplicable: draft.isGstApplicable,
    items: normalizedItems,
    ...totals,
    notes: draft.notes?.trim() || '',
    termsAndConditions: draft.termsAndConditions?.trim() || '',
    sourceFileName: draft.sourceFileName,
    createdAt: now,
    updatedAt: now,
  };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.slice(result.indexOf(',') + 1) : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

function isPlainTextFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return (
    type.startsWith('text/') ||
    type === 'application/json' ||
    name.endsWith('.txt') ||
    name.endsWith('.csv') ||
    name.endsWith('.md') ||
    name.endsWith('.json')
  );
}

export async function parsePackageDocument(file: File): Promise<{
  sourceFileName: string;
  packages: ExtractedPackageDraft[];
}> {
  if (file.size === 0) {
    throw new Error('The selected file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 10 MB limit. Please upload a smaller document.');
  }

  let payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    textContent?: string;
  };

  if (isPlainTextFile(file)) {
    const textContent = await file.text();
    payload = {
      fileName: file.name,
      mimeType: file.type || 'text/plain',
      textContent,
    };
  } else {
    const base64Data = await fileToBase64(file);
    payload = {
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      base64Data,
    };
  }

  const response = await authFetch('/api/packages/parse-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    sourceFileName?: string;
    packages?: ExtractedPackageDraft[];
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Failed to extract package details (HTTP ${response.status}).`);
  }

  return {
    sourceFileName: data.sourceFileName || file.name,
    packages: Array.isArray(data.packages) ? data.packages : [],
  };
}

export async function parsePackageText(
  textContent: string,
  label = 'pasted-package-details.txt'
): Promise<{
  sourceFileName: string;
  packages: ExtractedPackageDraft[];
}> {
  const trimmed = textContent.trim();
  if (!trimmed) {
    throw new Error('Please paste your package details before extracting.');
  }

  const response = await authFetch('/api/packages/parse-document', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: label,
      mimeType: 'text/plain',
      textContent: trimmed,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    sourceFileName?: string;
    packages?: ExtractedPackageDraft[];
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Failed to extract package details (HTTP ${response.status}).`);
  }

  return {
    sourceFileName: data.sourceFileName || label,
    packages: Array.isArray(data.packages) ? data.packages : [],
  };
}
