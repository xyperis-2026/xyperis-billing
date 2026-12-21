export interface CompanyAuthority {
  id: string;
  name: string;
  position: string;
  din?: string;
}

export interface CompanyProfile {
  id: string;
  name: string;
  tagline?: string;
  logoUrl: string;
  email: string;
  phone: string;
  website: string;
  gstin: string;
  pan: string;
  state: string;
  stateCode: string;
  country?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  pincode: string;
  bankName: string;
  bankAccountNo: string;
  bankIfsc: string;
  bankBranch: string;
  upiId: string;
  socialLinks?: {
    linkedin?: string;
    twitter?: string;
    github?: string;
  };
  authorities?: CompanyAuthority[];
  invoicePrefix: string;
  quotationPrefix: string;
  defaultTerms: string;
  defaultInvoiceNotes?: string;
  currencySymbol: string;
  currencyCode: string;
}

export interface Client {
  id: string;
  companyName: string;
  contactPerson: string;
  designation?: string;
  email: string;
  phone: string;
  gstin?: string;
  pan?: string;
  billingAddress: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  country?: string;
  status: 'active' | 'lead' | 'inactive';
  currency: string;
  paymentTermsDays: number;
  projects?: ClientProject[];
  createdAt: string;
}

export interface ClientProject {
  id: string;
  name: string;
  description: string;
  status: 'in-progress' | 'completed' | 'on-hold';
  budget: number;
  startDate: string;
  techStack?: string[];
}

export interface LineItem {
  id: string;
  name?: string;
  description: string;
  hsnSac: string; // e.g. 998313 for IT consulting
  quantity: number;
  unit: string; // 'hrs', 'sprint', 'mo', 'units', 'project'
  unitPrice: number;
  discountPercent: number;
  taxRate: number; // e.g. 18 for 18% GST, 0 for exempt
}

export interface CalculatedItem extends LineItem {
  taxableAmount: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  totalAmount: number;
}

export type TaxMode = 'none' | 'gst' | 'cgst_sgst' | 'igst';

export type InvoiceStatus =
  | 'draft'
  | 'unpaid'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'pending';

export type QuotationStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted';

export interface PaymentRecord {
  id: string;
  receiptNumber?: string;
  amount: number;
  paymentDate: string;
  paymentMode: 'NEFT/RTGS' | 'UPI' | 'Card' | 'Cheque' | 'Cash' | 'Bank Transfer';
  referenceNo: string;
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  date: string;
  dueDate: string;
  projectName?: string;
  referenceNumber?: string;
  clientId: string;
  clientName: string;
  clientContactPerson?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientGstin?: string;
  clientAddress: string;
  clientCity: string;
  clientState: string;
  clientStateCode: string;
  clientPincode?: string;
  clientCountry?: string;
  placeOfSupply: string;
  isGstInvoice: boolean;
  taxMode?: TaxMode;
  supplyType: 'intra-state' | 'inter-state' | 'non-gst';
  reverseCharge: boolean;
  items: LineItem[];
  subtotal: number;
  totalDiscount: number;
  overallDiscount?: number;
  overallDiscountType?: 'flat' | 'percent';
  additionalCharges?: number;
  additionalChargesLabel?: string;
  taxableAmount: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  totalTax: number;
  grandTotal: number;
  advanceAmount?: number;
  paymentMethod?: string;
  amountInWords: string;
  status: InvoiceStatus;
  payments: PaymentRecord[];
  notes?: string;
  termsAndConditions?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  date: string;
  validUntil: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  clientState: string;
  isGstQuote: boolean;
  items: LineItem[];
  subtotal: number;
  taxableAmount: number;
  totalTax: number;
  grandTotal: number;
  status: QuotationStatus;
  convertedInvoiceId?: string;
  notes?: string;
  termsAndConditions?: string;
  createdAt: string;
}

export type UserRole = 'super_admin' | 'finance_manager' | 'sales_executive';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  department: string;
}

export type PackageBillingCycle = 'one-time' | 'monthly' | 'quarterly' | 'annual';

export interface ServicePackage {
  id: string;
  code: string;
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
  createdAt: string;
  updatedAt: string;
}
