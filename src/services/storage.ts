import { CompanyProfile, Client, Invoice, Quotation, User, ServicePackage } from '../types';
import {
  INITIAL_COMPANY_PROFILE,
  INITIAL_CLIENTS,
  INITIAL_INVOICES,
  INITIAL_QUOTATIONS,
  INITIAL_USERS,
  INITIAL_PACKAGES,
} from '../data/seedData';

const KEYS = {
  COMPANY: 'xyperis_company_profile',
  CLIENTS: 'xyperis_clients',
  INVOICES: 'xyperis_invoices',
  QUOTATIONS: 'xyperis_quotations',
  PACKAGES: 'xyperis_packages',
  USERS: 'xyperis_users',
  CURRENT_USER: 'xyperis_current_user',
};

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

function safeSet<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error writing ${key} to localStorage:`, err);
  }
}

export const StorageService = {
  getCompanyProfile: (): CompanyProfile => {
    const profile = safeGet<CompanyProfile>(KEYS.COMPANY, INITIAL_COMPANY_PROFILE);
    if (profile.name.includes('Nexora')) {
      return INITIAL_COMPANY_PROFILE;
    }
    const updatedName = /xyperis\s+technologies\s+pvt\.?\s*ltd\.?/i.test(profile.name)
      ? 'Xyperis Pvt. Ltd.'
      : profile.name;
    const needsAuthorities = !profile.authorities || profile.authorities.length === 0;
    if (updatedName !== profile.name || needsAuthorities) {
      const normalized: CompanyProfile = {
        ...profile,
        name: updatedName,
        authorities: needsAuthorities ? INITIAL_COMPANY_PROFILE.authorities : profile.authorities,
      };
      safeSet(KEYS.COMPANY, normalized);
      return normalized;
    }
    return profile;
  },
  saveCompanyProfile: (profile: CompanyProfile): void => {
    safeSet(KEYS.COMPANY, profile);
  },

  getClients: (): Client[] => {
    return safeGet<Client[]>(KEYS.CLIENTS, INITIAL_CLIENTS);
  },
  saveClients: (clients: Client[]): void => {
    safeSet(KEYS.CLIENTS, clients);
  },

  getInvoices: (): Invoice[] => {
    return safeGet<Invoice[]>(KEYS.INVOICES, INITIAL_INVOICES);
  },
  saveInvoices: (invoices: Invoice[]): void => {
    safeSet(KEYS.INVOICES, invoices);
  },

  getQuotations: (): Quotation[] => {
    return safeGet<Quotation[]>(KEYS.QUOTATIONS, INITIAL_QUOTATIONS);
  },
  saveQuotations: (quotations: Quotation[]): void => {
    safeSet(KEYS.QUOTATIONS, quotations);
  },

  getPackages: (): ServicePackage[] => {
    return safeGet<ServicePackage[]>(KEYS.PACKAGES, INITIAL_PACKAGES);
  },
  savePackages: (packages: ServicePackage[]): void => {
    safeSet(KEYS.PACKAGES, packages);
  },

  getUsers: (): User[] => {
    return safeGet<User[]>(KEYS.USERS, INITIAL_USERS);
  },
  saveUsers: (users: User[]): void => {
    safeSet(KEYS.USERS, users);
  },

  getCurrentUser: (): User => {
    return safeGet<User>(KEYS.CURRENT_USER, INITIAL_USERS[0]);
  },
  saveCurrentUser: (user: User): void => {
    safeSet(KEYS.CURRENT_USER, user);
  },

  resetToDefault: (): void => {
    localStorage.removeItem(KEYS.COMPANY);
    localStorage.removeItem(KEYS.CLIENTS);
    localStorage.removeItem(KEYS.INVOICES);
    localStorage.removeItem(KEYS.QUOTATIONS);
    localStorage.removeItem(KEYS.PACKAGES);
    localStorage.removeItem(KEYS.USERS);
    localStorage.removeItem(KEYS.CURRENT_USER);
  },

  exportDatabaseBackup: (): string => {
    const backup = {
      version: '1.1',
      exportedAt: new Date().toISOString(),
      company: StorageService.getCompanyProfile(),
      clients: StorageService.getClients(),
      invoices: StorageService.getInvoices(),
      quotations: StorageService.getQuotations(),
      packages: StorageService.getPackages(),
      users: StorageService.getUsers(),
    };
    return JSON.stringify(backup, null, 2);
  },

  importDatabaseBackup: (jsonString: string): boolean => {
    try {
      const data = JSON.parse(jsonString);
      if (data.company) safeSet(KEYS.COMPANY, data.company);
      if (data.clients) safeSet(KEYS.CLIENTS, data.clients);
      if (data.invoices) safeSet(KEYS.INVOICES, data.invoices);
      if (data.quotations) safeSet(KEYS.QUOTATIONS, data.quotations);
      if (data.packages) safeSet(KEYS.PACKAGES, data.packages);
      if (data.users) safeSet(KEYS.USERS, data.users);
      return true;
    } catch (e) {
      console.error('Import failed', e);
      return false;
    }
  },
};
