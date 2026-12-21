import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Mail,
  MapPin,
  Edit2,
  Trash2,
  X,
  ChevronRight,
  FolderGit2,
  AlertCircle,
} from 'lucide-react';
import { Client, ClientProject, Invoice, Quotation } from '../../types';
import { INDIAN_STATES } from '../../data/indianStates';
import { formatINR, getInvoicePaidAmount } from '../../services/gstCalculator';

interface ClientManagementProps {
  clients: Client[];
  invoices: Invoice[];
  quotations: Quotation[];
  onSaveClient: (client: Client) => void;
  onDeleteClient: (clientId: string) => void;
  onCreateInvoiceForClient: (client: Client) => void;
  onCreateQuoteForClient: (client: Client) => void;
}

export const ClientManagement: React.FC<ClientManagementProps> = ({
  clients,
  invoices,
  onSaveClient,
  onDeleteClient,
  onCreateInvoiceForClient,
  onCreateQuoteForClient,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'lead' | 'inactive'>('all');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProjectModalOpen, setIsProjectModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const [formData, setFormData] = useState<Partial<Client>>({
    companyName: '',
    contactPerson: '',
    designation: '',
    email: '',
    phone: '',
    gstin: '',
    pan: '',
    billingAddress: '',
    city: '',
    state: 'Tamil Nadu',
    stateCode: '33',
    pincode: '',
    country: 'India',
    status: 'active',
    currency: 'INR',
    paymentTermsDays: 15,
  });

  const [projectForm, setProjectForm] = useState<Partial<ClientProject>>({
    name: '',
    description: '',
    status: 'in-progress',
    budget: 0,
    startDate: new Date().toISOString().split('T')[0],
    techStack: [],
  });

  const openCreateModal = () => {
    setFormError('');
    setFormData({
      id: `client_${Date.now()}`,
      companyName: '',
      contactPerson: '',
      designation: '',
      email: '',
      phone: '',
      gstin: '',
      pan: '',
      billingAddress: '',
      city: '',
      state: 'Tamil Nadu',
      stateCode: '33',
      pincode: '',
      country: 'India',
      status: 'active',
      currency: 'INR',
      paymentTermsDays: 15,
      createdAt: new Date().toISOString(),
      projects: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setFormError('');
    setFormData({ ...client, country: client.country || 'India' });
    setIsModalOpen(true);
  };

  const handleStateChange = (stateName: string) => {
    const found = INDIAN_STATES.find((s) => s.name === stateName);
    setFormData((prev) => ({
      ...prev,
      state: stateName,
      stateCode: found ? found.code : prev.stateCode || '33',
    }));
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formData.companyName?.trim()) {
      setFormError('Client / Business Name is required.');
      return;
    }

    const clientToSave: Client = {
      id: formData.id || `client_${Date.now()}`,
      companyName: formData.companyName.trim(),
      contactPerson: (formData.contactPerson || '').trim(),
      designation: (formData.designation || '').trim() || undefined,
      email: (formData.email || '').trim(),
      phone: (formData.phone || '').trim(),
      gstin: (formData.gstin || '').trim().toUpperCase() || undefined,
      pan: (formData.pan || '').trim().toUpperCase() || undefined,
      billingAddress: (formData.billingAddress || '').trim(),
      city: (formData.city || '').trim(),
      state: formData.state || 'Tamil Nadu',
      stateCode: formData.stateCode || '33',
      pincode: (formData.pincode || '').trim(),
      country: (formData.country || 'India').trim() || 'India',
      status: (formData.status as Client['status']) || 'active',
      currency: formData.currency || 'INR',
      paymentTermsDays: Number(formData.paymentTermsDays) || 15,
      projects: formData.projects || [],
      createdAt: formData.createdAt || new Date().toISOString(),
    };

    onSaveClient(clientToSave);
    setIsModalOpen(false);
    if (selectedClient && selectedClient.id === clientToSave.id) {
      setSelectedClient(clientToSave);
    }
  };

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !projectForm.name?.trim()) return;

    const newProject: ClientProject = {
      id: `proj_${Date.now()}`,
      name: projectForm.name.trim(),
      description: (projectForm.description || '').trim(),
      status: (projectForm.status as ClientProject['status']) || 'in-progress',
      budget: Number(projectForm.budget) || 0,
      startDate: projectForm.startDate || new Date().toISOString().split('T')[0],
      techStack:
        typeof projectForm.techStack === 'string'
          ? (projectForm.techStack as string)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : projectForm.techStack || [],
    };

    const updatedClient = {
      ...selectedClient,
      projects: [...(selectedClient.projects || []), newProject],
    };
    onSaveClient(updatedClient);
    setSelectedClient(updatedClient);
    setIsProjectModalOpen(false);
    setProjectForm({
      name: '',
      description: '',
      status: 'in-progress',
      budget: 0,
      startDate: new Date().toISOString().split('T')[0],
      techStack: [],
    });
  };

  const filteredClients = clients.filter((c) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      c.companyName.toLowerCase().includes(q) ||
      (c.contactPerson || '').toLowerCase().includes(q) ||
      (c.gstin || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' ? true : c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const getClientFinancials = (clientId: string) => {
    const clientInvoices = invoices.filter((i) => i.clientId === clientId && i.status !== 'cancelled');
    const totalBilled = clientInvoices.reduce((sum, i) => sum + (Number(i.grandTotal) || 0), 0);
    const totalPaid = clientInvoices.reduce((sum, i) => sum + getInvoicePaidAmount(i), 0);
    const outstanding = Math.max(0, totalBilled - totalPaid);
    return { clientInvoices, totalBilled, totalPaid, outstanding };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-navy-900 dark:text-white tracking-tight">
            Client Details
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Save clients once and auto-populate billing details and GST codes on every invoice.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg shadow-xs transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Client</span>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search client name, contact, GSTIN, email..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-gold-500 text-slate-900 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-1 bg-slate-100 dark:bg-navy-800 p-1 rounded-lg w-full sm:w-auto overflow-x-auto scrollbar-none">
          {(['all', 'active', 'lead', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-navy-900 text-navy-900 dark:text-gold-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-navy-900 dark:hover:text-white'
              }`}
            >
              {st} {st !== 'all' && `(${clients.filter((c) => c.status === st).length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Clients Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredClients.map((client) => {
          const { totalBilled, outstanding } = getClientFinancials(client.id);
          const projectCount = client.projects?.length || 0;

          return (
            <div
              key={client.id}
              className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-800 rounded-xl p-4 flex flex-col justify-between hover:border-gold-500/50 transition-colors shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-navy-900 dark:text-white truncate">
                      {client.companyName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {client.contactPerson || '—'}{client.designation ? ` · ${client.designation}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize shrink-0 ${
                      client.status === 'active'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                        : client.status === 'lead'
                        ? 'bg-gold-50 dark:bg-gold-500/15 text-gold-600 dark:text-gold-300'
                        : 'bg-slate-100 dark:bg-navy-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {client.status}
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {client.email && (
                    <div className="flex items-center gap-2 truncate">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{client.email}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {[client.city, client.state].filter(Boolean).join(', ') || '—'}
                      {client.country ? `, ${client.country}` : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="text-slate-500">GSTIN:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {client.gstin || 'Unregistered / Optional'}
                    </span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-navy-800 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500">Total Billed</span>
                    <p className="font-mono font-semibold text-navy-900 dark:text-white tabular-nums">
                      {formatINR(totalBilled)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500">Outstanding</span>
                    <p
                      className={`font-mono font-semibold tabular-nums ${
                        outstanding > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-navy-900 dark:text-white'
                      }`}
                    >
                      {formatINR(outstanding)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-navy-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedClient(client)}
                  className="text-xs font-semibold text-navy-800 dark:text-gold-400 hover:underline flex items-center gap-1"
                >
                  <span>View Details ({projectCount})</span>
                  <ChevronRight className="w-3 h-3" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(client)}
                    className="p-1.5 text-slate-400 hover:text-navy-900 dark:hover:text-white rounded"
                    title="Edit Client"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === client.id ? (
                    <div className="flex items-center gap-1 text-[10px] bg-rose-50 dark:bg-rose-950/40 px-2 py-0.5 rounded">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteClient(client.id);
                          setConfirmDeleteId(null);
                        }}
                        className="font-bold text-rose-600"
                      >
                        Delete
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
                      onClick={() => setConfirmDeleteId(client.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      title="Delete Client"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {filteredClients.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-navy-800 rounded-xl bg-white dark:bg-navy-900">
            <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-navy-700 mb-2" />
            <p className="text-sm font-semibold text-navy-900 dark:text-white">No clients saved yet</p>
            <p className="text-xs text-slate-400 mt-1 mb-4">
              Add your first client to reuse their details across invoices and quotations.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Client</span>
            </button>
          </div>
        )}
      </div>

      {/* Client Detail Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/65 backdrop-blur-xs">
          <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900 dark:text-white">
                  {selectedClient.companyName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedClient.contactPerson || '—'} · {[selectedClient.city, selectedClient.state].filter(Boolean).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const c = selectedClient;
                    setSelectedClient(null);
                    onCreateInvoiceForClient(c);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Invoice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = selectedClient;
                    setSelectedClient(null);
                    onCreateQuoteForClient(c);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 rounded-lg flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Quotation</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-navy-800 hover:bg-slate-200 dark:hover:bg-navy-700 rounded-lg flex items-center gap-1.5"
                >
                  <FolderGit2 className="w-3.5 h-3.5" />
                  <span>Add Project</span>
                </button>
              </div>

              <div className="bg-slate-50 dark:bg-navy-800/50 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">GSTIN</span>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedClient.gstin || 'Unregistered'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Phone</span>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedClient.phone || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Payment Terms</span>
                  <p className="font-medium text-slate-900 dark:text-white mt-0.5">
                    Net {selectedClient.paymentTermsDays || 15} Days
                  </p>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Billing Address</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                    {[
                      selectedClient.billingAddress,
                      selectedClient.city,
                      selectedClient.state,
                      selectedClient.pincode,
                      selectedClient.country || 'India',
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-navy-900 dark:text-white uppercase tracking-wider mb-2">
                  Invoice History
                </h4>
                <div className="border border-slate-200 dark:border-navy-800 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-50 dark:bg-navy-800/60 border-b border-slate-200 dark:border-navy-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      <tr>
                        <th className="py-2 px-3">Invoice #</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-navy-800">
                      {invoices
                        .filter((inv) => inv.clientId === selectedClient.id)
                        .map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2 px-3 font-mono">{inv.invoiceNumber}</td>
                            <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{inv.date}</td>
                            <td className="py-2 px-3 text-right font-mono font-medium tabular-nums">
                              {formatINR(inv.grandTotal)}
                            </td>
                            <td className="py-2 px-3 text-center capitalize text-[11px]">
                              {inv.status.replace('_', ' ')}
                            </td>
                          </tr>
                        ))}
                      {invoices.filter((inv) => inv.clientId === selectedClient.id).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400 italic">
                            No invoices created for this client yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Client Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/65 backdrop-blur-xs">
          <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between bg-slate-50 dark:bg-navy-800/60">
              <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                {formData.id && clients.some((c) => c.id === formData.id) ? 'Edit Client' : 'Add New Client'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client or Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.companyName || ''}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={formData.contactPerson || ''}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GSTIN (optional)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={formData.gstin || ''}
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
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Billing Address
                  </label>
                  <input
                    type="text"
                    value={formData.billingAddress || ''}
                    onChange={(e) => setFormData({ ...formData, billingAddress: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={formData.city || ''}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    State
                  </label>
                  <select
                    value={formData.state || 'Tamil Nadu'}
                    onChange={(e) => handleStateChange(e.target.value)}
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
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    PIN Code
                  </label>
                  <input
                    type="text"
                    value={formData.pincode || ''}
                    onChange={(e) => setFormData({ ...formData, pincode: e.target.value })}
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
                    Payment Terms (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formData.paymentTermsDays ?? 15}
                    onChange={(e) => setFormData({ ...formData, paymentTermsDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={formData.status || 'active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as Client['status'] })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  >
                    <option value="active">Active</option>
                    <option value="lead">Lead</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-navy-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-navy-800 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-navy-900 hover:bg-navy-800 dark:bg-gold-500 dark:text-navy-950 rounded-lg"
                >
                  Save Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Project Modal */}
      {isProjectModalOpen && selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/65 backdrop-blur-xs">
          <div className="bg-white dark:bg-navy-900 border border-slate-200 dark:border-navy-700 rounded-xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-navy-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                Add Project — {selectedClient.companyName}
              </h3>
              <button
                type="button"
                onClick={() => setIsProjectModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddProject} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  value={projectForm.name || ''}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={projectForm.description || ''}
                  onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Budget (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={projectForm.budget ?? 0}
                    onChange={(e) => setProjectForm({ ...projectForm, budget: Number(e.target.value) })}
                    className="w-full px-3 py-2 font-mono border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={projectForm.status || 'in-progress'}
                    onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value as ClientProject['status'] })}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-navy-700 rounded-lg bg-white dark:bg-navy-800 text-slate-900 dark:text-white"
                  >
                    <option value="in-progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="on-hold">On Hold</option>
                  </select>
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-navy-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-navy-900 dark:bg-gold-500 dark:text-navy-950 rounded-lg"
                >
                  Save Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
