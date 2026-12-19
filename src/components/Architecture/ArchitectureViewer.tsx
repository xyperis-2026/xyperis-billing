import React, { useState } from 'react';
import { Database, FolderTree, Code, Copy, Check, FileJson, Layers, Server } from 'lucide-react';

export const ArchitectureViewer: React.FC = () => {
  const [activeSchemaTab, setActiveSchemaTab] = useState<'postgres' | 'drizzle' | 'mongo' | 'folder' | 'api'>('postgres');
  const [copied, setCopied] = useState(false);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const POSTGRES_DDL = `-- ========================================================
-- POSTGRESQL PRODUCTION DDL FOR IT BILLING & GST CRM
-- Dialect: PostgreSQL 15+ / Cloud SQL / Supabase / Neon
-- ========================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. COMPANIES TABLE
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    tagline VARCHAR(255),
    logo_url TEXT,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    website VARCHAR(255),
    gstin VARCHAR(15) NOT NULL UNIQUE,
    pan VARCHAR(10) NOT NULL,
    state VARCHAR(100) NOT NULL,
    state_code VARCHAR(2) NOT NULL,
    address_line1 TEXT NOT NULL,
    address_line2 TEXT,
    city VARCHAR(100) NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    bank_name VARCHAR(150) NOT NULL,
    bank_account_no VARCHAR(50) NOT NULL,
    bank_ifsc VARCHAR(20) NOT NULL,
    bank_branch VARCHAR(150),
    upi_id VARCHAR(100),
    invoice_prefix VARCHAR(20) DEFAULT 'INV-2026-',
    quotation_prefix VARCHAR(20) DEFAULT 'QT-2026-',
    default_terms TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CLIENTS TABLE
CREATE TABLE IF NOT EXISTS clients (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    company_name VARCHAR(255) NOT NULL,
    contact_person VARCHAR(255) NOT NULL,
    designation VARCHAR(150),
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    gstin VARCHAR(15), -- Nullable for unregistered or foreign clients
    pan VARCHAR(10),
    billing_address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    state_code VARCHAR(2) NOT NULL, -- Crucial for auto Intra vs Inter state GST split
    pincode VARCHAR(10),
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'lead', 'inactive')),
    payment_terms_days INT DEFAULT 15,
    currency VARCHAR(10) DEFAULT 'INR',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. CLIENT IT PROJECTS TABLE
CREATE TABLE IF NOT EXISTS client_projects (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(30) DEFAULT 'in-progress' CHECK (status IN ('in-progress', 'completed', 'on-hold')),
    budget NUMERIC(15, 2) DEFAULT 0.00,
    start_date DATE NOT NULL,
    tech_stack TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. INVOICES TABLE
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID NOT NULL REFERENCES companies(id),
    client_id UUID NOT NULL REFERENCES clients(id),
    invoice_number VARCHAR(50) NOT NULL UNIQUE,
    date DATE NOT NULL,
    due_date DATE NOT NULL,
    place_of_supply VARCHAR(100) NOT NULL,
    is_gst_invoice BOOLEAN DEFAULT TRUE,
    supply_type VARCHAR(20) NOT NULL CHECK (supply_type IN ('intra-state', 'inter-state', 'non-gst')),
    reverse_charge BOOLEAN DEFAULT FALSE,
    subtotal NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total_discount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    taxable_amount NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    cgst_total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    sgst_total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    igst_total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    total_tax NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    grand_total NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    amount_in_words TEXT,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('draft', 'pending', 'paid', 'overdue', 'cancelled')),
    notes TEXT,
    terms_and_conditions TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. INVOICE LINE ITEMS (With SAC Codes)
CREATE TABLE IF NOT EXISTS invoice_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    hsn_sac VARCHAR(20) NOT NULL DEFAULT '998314', -- IT Software SAC
    quantity NUMERIC(10, 2) NOT NULL DEFAULT 1.00,
    unit VARCHAR(30) DEFAULT 'hrs',
    unit_price NUMERIC(15, 2) NOT NULL,
    discount_percent NUMERIC(5, 2) DEFAULT 0.00,
    tax_rate NUMERIC(5, 2) DEFAULT 18.00, -- 18% Standard for IT
    taxable_amount NUMERIC(15, 2) NOT NULL,
    cgst_amount NUMERIC(15, 2) DEFAULT 0.00,
    sgst_amount NUMERIC(15, 2) DEFAULT 0.00,
    igst_amount NUMERIC(15, 2) DEFAULT 0.00,
    total_amount NUMERIC(15, 2) NOT NULL
);

-- 6. PAYMENTS LEDGER TABLE
CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount NUMERIC(15, 2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_mode VARCHAR(30) NOT NULL CHECK (payment_mode IN ('NEFT/RTGS', 'UPI', 'Card', 'Cheque', 'Cash')),
    reference_no VARCHAR(100) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- INDEXES FOR FAST GST RETRIEVAL & LOOKUPS
CREATE INDEX idx_invoices_date ON invoices(date);
CREATE INDEX idx_invoices_client ON invoices(client_id);
CREATE INDEX idx_invoices_status ON invoices(status);
CREATE INDEX idx_clients_state_code ON clients(state_code);
CREATE INDEX idx_invoice_items_sac ON invoice_items(hsn_sac);`;

  const DRIZZLE_SCHEMA = `// ========================================================
// DRIZZLE ORM SCHEMA DEFINITION (TypeScript)
// File: src/db/schema.ts
// ========================================================

import { pgTable, uuid, varchar, text, numeric, boolean, date, timestamp, integer } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

export const companies = pgTable('companies', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  gstin: varchar('gstin', { length: 15 }).notNull().unique(),
  pan: varchar('pan', { length: 10 }).notNull(),
  state: varchar('state', { length: 100 }).notNull(),
  stateCode: varchar('state_code', { length: 2 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }),
  bankName: varchar('bank_name', { length: 150 }).notNull(),
  bankAccountNo: varchar('bank_account_no', { length: 50 }).notNull(),
  bankIfsc: varchar('bank_ifsc', { length: 20 }).notNull(),
  upiId: varchar('upi_id', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const clients = pgTable('clients', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  companyName: varchar('company_name', { length: 255 }).notNull(),
  contactPerson: varchar('contact_person', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  gstin: varchar('gstin', { length: 15 }),
  state: varchar('state', { length: 100 }).notNull(),
  stateCode: varchar('state_code', { length: 2 }).notNull(),
  status: varchar('status', { length: 20 }).default('active'),
  paymentTermsDays: integer('payment_terms_days').default(15),
  createdAt: timestamp('created_at').defaultNow(),
});

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  companyId: uuid('company_id').references(() => companies.id),
  clientId: uuid('client_id').references(() => clients.id),
  invoiceNumber: varchar('invoice_number', { length: 50 }).notNull().unique(),
  date: date('date').notNull(),
  dueDate: date('due_date').notNull(),
  placeOfSupply: varchar('place_of_supply', { length: 100 }).notNull(),
  isGstInvoice: boolean('is_gst_invoice').default(true),
  supplyType: varchar('supply_type', { length: 20 }).notNull(),
  subtotal: numeric('subtotal', { precision: 15, scale: 2 }).notNull(),
  taxableAmount: numeric('taxable_amount', { precision: 15, scale: 2 }).notNull(),
  cgstTotal: numeric('cgst_total', { precision: 15, scale: 2 }).default('0.00'),
  sgstTotal: numeric('sgst_total', { precision: 15, scale: 2 }).default('0.00'),
  igstTotal: numeric('igst_total', { precision: 15, scale: 2 }).default('0.00'),
  totalTax: numeric('total_tax', { precision: 15, scale: 2 }).default('0.00'),
  grandTotal: numeric('grand_total', { precision: 15, scale: 2 }).notNull(),
  status: varchar('status', { length: 20 }).default('pending'),
  createdAt: timestamp('created_at').defaultNow(),
});`;

  const MONGO_SCHEMA = `// ========================================================
// MONGODB MONGOOSE SCHEMA SPECIFICATION
// File: models/Invoice.js & Client.js
// ========================================================

const mongoose = require('mongoose');

const InvoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, unique: true, index: true },
  date: { type: Date, required: true, index: true },
  dueDate: { type: Date, required: true },
  clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', required: true },
  clientName: { type: String, required: true },
  clientGstin: { type: String, trim: true, uppercase: true },
  clientStateCode: { type: String, required: true },
  placeOfSupply: { type: String, required: true },
  isGstInvoice: { type: Boolean, default: true },
  supplyType: { type: String, enum: ['intra-state', 'inter-state', 'non-gst'], required: true },
  items: [{
    description: { type: String, required: true },
    hsnSac: { type: String, default: '998314' },
    quantity: { type: Number, default: 1 },
    unit: { type: String, default: 'hrs' },
    unitPrice: { type: Number, required: true },
    discountPercent: { type: Number, default: 0 },
    taxRate: { type: Number, default: 18 },
    taxableAmount: { type: Number, required: true },
    cgstAmount: { type: Number, default: 0 },
    sgstAmount: { type: Number, default: 0 },
    igstAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, required: true },
  }],
  subtotal: { type: Number, required: true },
  taxableAmount: { type: Number, required: true },
  cgstTotal: { type: Number, default: 0 },
  sgstTotal: { type: Number, default: 0 },
  igstTotal: { type: Number, default: 0 },
  grandTotal: { type: Number, required: true },
  amountInWords: { type: String },
  status: { type: String, enum: ['draft', 'pending', 'paid', 'overdue', 'cancelled'], default: 'pending', index: true },
  payments: [{
    amount: Number,
    paymentDate: Date,
    paymentMode: String,
    referenceNo: String,
    notes: String,
  }],
}, { timestamps: true });

module.exports = mongoose.model('Invoice', InvoiceSchema);`;

  const FOLDER_TREE = `├── /.env.example                     # Environment variables template
├── /index.html                       # HTML Entry point with Google Fonts & Meta tags
├── /metadata.json                    # Application metadata and capabilities
├── /package.json                     # Runtime dependencies (React 19, Tailwind v4, jsPDF, QRCode)
├── /src/
│   ├── App.tsx                       # Root layout & view controller
│   ├── main.tsx                      # Client entry point
│   ├── index.css                     # Tailwind v4 directives, dark variant & print CSS
│   ├── types/
│   │   └── index.ts                  # Domain models: CompanyProfile, Client, Invoice, Quotation, User
│   ├── data/
│   │   ├── indianStates.ts           # 36 Indian States with official 2-digit GST codes & IT SAC directory
│   │   └── seedData.ts               # Realistic IT startup seed data (Xyperis, clients, invoices, quotes)
│   ├── services/
│   │   ├── gstCalculator.ts          # GST engine: Intra (CGST+SGST) vs Inter (IGST), SAC aggregator, words
│   │   ├── pdfGenerator.ts           # jsPDF vector PDF engine with UPI QR code embedding & print layout
│   │   ├── gstExport.ts              # Official GST Portal JSON schema & GSTR-1 / GSTR-3B CSV generators
│   │   └── storage.ts                # Real-time localStorage persistence with backup import/export
│   └── components/
│       ├── Sidebar.tsx               # Responsive navigation sidebar with active badges & theme toggle
│       ├── Header.tsx                # Breadcrumbs, role indicator, and fast Create dropdown
│       ├── Dashboard.tsx             # CRM KPIs, revenue, GST liabilities, and recent activity
│       ├── Invoices/
│       │   └── InvoiceManagement.tsx # Invoices list, With/Without GST toggle, payment recorder, PDF modal
│       ├── Quotations/
│       │   └── QuotationManagement.tsx# Proposals generator, SAC items, convert to invoice, PDF export
│       ├── Clients/
│       │   └── ClientManagement.tsx  # CRM directory, state code picker, IT projects log, client drawer
│       ├── GstCompliance/
│       │   └── GstCompliance.tsx     # GSTR-1 (Table 4A, 7, 12 SAC), GSTR-3B (Table 3.1) & JSON/Excel exports
│       ├── CompanyProfile/
│       │   └── CompanyProfilePage.tsx# Settings, bank accounts, UPI QR live test, logo upload, backup
│       ├── Auth/
│       │   └── AuthModal.tsx         # JWT / Login & Signup with 1-click role switcher
│       └── Architecture/
│           └── ArchitectureViewer.tsx# Interactive database schemas (Postgres, Drizzle, Mongo) & structure
├── /tsconfig.json
└── /vite.config.ts`;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            System Architecture & Database Schema
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Complete production schemas, foreign keys, Indian GST rules, and project directory structure.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg w-full overflow-x-auto">
        <button
          onClick={() => setActiveSchemaTab('postgres')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
            activeSchemaTab === 'postgres'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>PostgreSQL DDL (Cloud SQL)</span>
        </button>
        <button
          onClick={() => setActiveSchemaTab('drizzle')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
            activeSchemaTab === 'drizzle'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Code className="w-3.5 h-3.5" />
          <span>Drizzle ORM (TypeScript)</span>
        </button>
        <button
          onClick={() => setActiveSchemaTab('mongo')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
            activeSchemaTab === 'mongo'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <FileJson className="w-3.5 h-3.5" />
          <span>MongoDB Mongoose</span>
        </button>
        <button
          onClick={() => setActiveSchemaTab('folder')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap flex items-center gap-1.5 ${
            activeSchemaTab === 'folder'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" />
          <span>Project Folder Structure</span>
        </button>
      </div>

      {/* Code Display Card */}
      <div className="bg-slate-900 text-slate-100 rounded-xl overflow-hidden border border-slate-800 shadow-md">
        <div className="p-3 px-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
            <span className="ml-2 font-mono text-slate-400">
              {activeSchemaTab === 'postgres'
                ? 'schema.sql (PostgreSQL 15+)'
                : activeSchemaTab === 'drizzle'
                ? 'src/db/schema.ts (Drizzle ORM)'
                : activeSchemaTab === 'mongo'
                ? 'models/Invoice.js (Mongoose)'
                : 'Project Architecture Map'}
            </span>
          </div>

          <button
            onClick={() => {
              const content =
                activeSchemaTab === 'postgres'
                  ? POSTGRES_DDL
                  : activeSchemaTab === 'drizzle'
                  ? DRIZZLE_SCHEMA
                  : activeSchemaTab === 'mongo'
                  ? MONGO_SCHEMA
                  : FOLDER_TREE;
              copyToClipboard(content);
            }}
            className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded flex items-center gap-1 transition-colors text-[11px]"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="p-4 overflow-x-auto max-h-[600px] font-mono text-[11.5px] leading-relaxed text-slate-300 selection:bg-indigo-600 selection:text-white">
          <pre>
            {activeSchemaTab === 'postgres' && POSTGRES_DDL}
            {activeSchemaTab === 'drizzle' && DRIZZLE_SCHEMA}
            {activeSchemaTab === 'mongo' && MONGO_SCHEMA}
            {activeSchemaTab === 'folder' && FOLDER_TREE}
          </pre>
        </div>
      </div>
    </div>
  );
};
