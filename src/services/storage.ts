import { CompanyProfile, Client, Invoice, Quotation, User, ServicePackage } from '../types';

const PRIMARY_ADMIN_EMAIL = 'xyperistech@gmail.com';

const DEFAULT_TERMS = [
  '1. Payment is due on or before the due date specified on this invoice.',
  '2. Please quote the invoice number on all bank transfers or UPI payments.',
  '3. Late payments may attract interest as mutually agreed in writing.',
  '4. All disputes are subject to local jurisdiction only.',
].join('\n');

function safeKeyPart(userId?: string): string {
  return (userId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getKeys(userId?: string) {
  const prefix = `xyperis_u_${safeKeyPart(userId)}_`;
  return {
    COMPANY: `${prefix}company_profile`,
    CLIENTS: `${prefix}clients`,
    INVOICES: `${prefix}invoices`,
    QUOTATIONS: `${prefix}quotations`,
    PACKAGES: `${prefix}packages`,
  };
}

function safeGet<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Error reading ${key} from localStorage:`, err);
    return defaultValue;
  }
}

function safeSet<T>(key: string, value: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.error(`Error writing ${key} to localStorage:`, err);
    return false;
  }
}

/**
 * Generates a clean default company profile tailored strictly to the signed-in user.
 * No demo addresses, bank accounts, GSTINs, or third-party signatory names leak to new users.
 */
export function createDefaultCompanyProfileForUser(user?: User | null): CompanyProfile {
  const email = (user?.email || '').trim().toLowerCase();
  const isOwner = email === PRIMARY_ADMIN_EMAIL;

  if (isOwner) {
    return {
      id: `comp_${safeKeyPart(user?.id)}`,
      name: 'XYPERIS TECH PRIVATE LIMITED',
      tagline: 'Innovate. Integrate. Ascend.',
      logoUrl: '',
      email: PRIMARY_ADMIN_EMAIL,
      phone: '',
      website: '',
      gstin: '',
      pan: '',
      state: 'Tamil Nadu',
      stateCode: '33',
      country: 'India',
      addressLine1: '',
      addressLine2: '',
      city: '',
      pincode: '',
      bankName: '',
      bankAccountNo: '',
      bankIfsc: '',
      bankBranch: '',
      upiId: '',
      socialLinks: { linkedin: '', twitter: '', github: '' },
      authorities: [
        {
          id: 'auth_1',
          name: user?.name?.trim() || 'Authorized Signatory',
          position: 'Director',
          din: '',
        },
      ],
      invoicePrefix: 'XP',
      quotationPrefix: 'XP-QT',
      defaultTerms: DEFAULT_TERMS,
      defaultInvoiceNotes: 'Thank you for choosing XYPERIS TECH PRIVATE LIMITED.',
      currencySymbol: '₹',
      currencyCode: 'INR',
    };
  }

  return {
    id: `comp_${safeKeyPart(user?.id)}`,
    name: '',
    tagline: '',
    logoUrl: '',
    email: user?.email || '',
    phone: '',
    website: '',
    gstin: '',
    pan: '',
    state: 'Karnataka',
    stateCode: '29',
    country: 'India',
    addressLine1: '',
    addressLine2: '',
    city: '',
    pincode: '',
    bankName: '',
    bankAccountNo: '',
    bankIfsc: '',
    bankBranch: '',
    upiId: '',
    socialLinks: { linkedin: '', twitter: '', github: '' },
    authorities: [
      {
        id: 'auth_1',
        name: user?.name?.trim() || '',
        position: 'Authorized Signatory',
        din: '',
      },
    ],
    invoicePrefix: 'INV',
    quotationPrefix: 'QT',
    defaultTerms: DEFAULT_TERMS,
    defaultInvoiceNotes: 'Thank you for your business.',
    currencySymbol: '₹',
    currencyCode: 'INR',
  };
}

export const StorageService = {
  getCompanyProfile: (user?: User | null): CompanyProfile => {
    const keys = getKeys(user?.id);
    const fallback = createDefaultCompanyProfileForUser(user);
    const saved = safeGet<CompanyProfile | null>(keys.COMPANY, null);
    if (!saved) return fallback;
    return {
      ...fallback,
      ...saved,
      country: saved.country || 'India',
      authorities:
        Array.isArray(saved.authorities) && saved.authorities.length > 0
          ? saved.authorities
          : fallback.authorities,
    };
  },
  saveCompanyProfile: (profile: CompanyProfile, userId?: string): boolean => {
    return safeSet(getKeys(userId).COMPANY, profile);
  },

  // Zero demo data for new or existing users without saved records
  getClients: (userId?: string): Client[] => {
    return safeGet<Client[]>(getKeys(userId).CLIENTS, []);
  },
  saveClients: (clients: Client[], userId?: string): boolean => {
    return safeSet(getKeys(userId).CLIENTS, clients);
  },

  getInvoices: (userId?: string): Invoice[] => {
    return safeGet<Invoice[]>(getKeys(userId).INVOICES, []);
  },
  saveInvoices: (invoices: Invoice[], userId?: string): boolean => {
    return safeSet(getKeys(userId).INVOICES, invoices);
  },

  getQuotations: (userId?: string): Quotation[] => {
    return safeGet<Quotation[]>(getKeys(userId).QUOTATIONS, []);
  },
  saveQuotations: (quotations: Quotation[], userId?: string): boolean => {
    return safeSet(getKeys(userId).QUOTATIONS, quotations);
  },

  getPackages: (userId?: string): ServicePackage[] => {
    return safeGet<ServicePackage[]>(getKeys(userId).PACKAGES, []);
  },
  savePackages: (packages: ServicePackage[], userId?: string): boolean => {
    return safeSet(getKeys(userId).PACKAGES, packages);
  },

  clearWorkspaceData: (userId?: string): void => {
    const keys = getKeys(userId);
    try {
      localStorage.removeItem(keys.CLIENTS);
      localStorage.removeItem(keys.INVOICES);
      localStorage.removeItem(keys.QUOTATIONS);
      localStorage.removeItem(keys.PACKAGES);
    } catch (err) {
      console.error('Failed clearing workspace data:', err);
    }
  },

  exportDatabaseBackup: (user?: User | null): string => {
    const userId = user?.id;
    const backup = {
      version: '2.0',
      exportedAt: new Date().toISOString(),
      company: StorageService.getCompanyProfile(user),
      clients: StorageService.getClients(userId),
      invoices: StorageService.getInvoices(userId),
      quotations: StorageService.getQuotations(userId),
      packages: StorageService.getPackages(userId),
    };
    return JSON.stringify(backup, null, 2);
  },

  importDatabaseBackup: (jsonString: string, userId?: string): boolean => {
    try {
      const data = JSON.parse(jsonString);
      const keys = getKeys(userId);
      if (data.company && typeof data.company === 'object') safeSet(keys.COMPANY, data.company);
      if (Array.isArray(data.clients)) safeSet(keys.CLIENTS, data.clients);
      if (Array.isArray(data.invoices)) safeSet(keys.INVOICES, data.invoices);
      if (Array.isArray(data.quotations)) safeSet(keys.QUOTATIONS, data.quotations);
      if (Array.isArray(data.packages)) safeSet(keys.PACKAGES, data.packages);
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  },
};
