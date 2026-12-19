import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Filter,
  Building,
  Mail,
  Phone,
  MapPin,
  ExternalLink,
  Edit2,
  Trash2,
  FileText,
  Briefcase,
  X,
  Check,
  ChevronRight,
  FolderGit2,
} from 'lucide-react';
import { Client, ClientProject, Invoice, Quotation } from '../../types';
import { INDIAN_STATES } from '../../data/indianStates';
import { formatINR } from '../../services/gstCalculator';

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
  quotations,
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

  // Form state for add/edit client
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
    state: 'Karnataka',
    stateCode: '29',
    pincode: '',
    status: 'active',
    currency: 'INR',
    paymentTermsDays: 15,
  });

  // Project form state
  const [projectForm, setProjectForm] = useState<Partial<ClientProject>>({
    name: '',
    description: '',
    status: 'in-progress',
    budget: 100000,
    startDate: new Date().toISOString().split('T')[0],
    techStack: ['React', 'TypeScript', 'Cloud'],
  });

  const openCreateModal = () => {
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
      state: 'Karnataka',
      stateCode: '29',
      pincode: '',
      status: 'active',
      currency: 'INR',
      paymentTermsDays: 15,
      createdAt: new Date().toISOString(),
      projects: [],
    });
    setIsModalOpen(true);
  };

  const openEditModal = (client: Client) => {
    setFormData({ ...client });
    setIsModalOpen(true);
  };

  const handleStateChange = (stateName: string) => {
    const found = INDIAN_STATES.find((s) => s.name === stateName);
    setFormData((prev) => ({
      ...prev,
      state: stateName,
      stateCode: found ? found.code : '29',
    }));
  };

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.companyName || !formData.contactPerson || !formData.email) {
      alert('Please fill company name, contact person, and email');
      return;
    }

    const clientToSave: Client = {
      id: formData.id || `client_${Date.now()}`,
      companyName: formData.companyName || '',
      contactPerson: formData.contactPerson || '',
      designation: formData.designation || '',
      email: formData.email || '',
      phone: formData.phone || '',
      gstin: formData.gstin || '',
      pan: formData.pan || '',
      billingAddress: formData.billingAddress || '',
      city: formData.city || '',
      state: formData.state || 'Karnataka',
      stateCode: formData.stateCode || '29',
      pincode: formData.pincode || '',
      status: formData.status as any || 'active',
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
    if (!selectedClient || !projectForm.name) return;

    const newProject: ClientProject = {
      id: `proj_${Date.now()}`,
      name: projectForm.name || '',
      description: projectForm.description || '',
      status: (projectForm.status as any) || 'in-progress',
      budget: Number(projectForm.budget) || 0,
      startDate: projectForm.startDate || new Date().toISOString().split('T')[0],
      techStack: typeof projectForm.techStack === 'string'
        ? (projectForm.techStack as string).split(',').map((s) => s.trim())
        : projectForm.techStack,
    };

    const updatedProjects = [...(selectedClient.projects || []), newProject];
    const updatedClient = { ...selectedClient, projects: updatedProjects };

    onSaveClient(updatedClient);
    setSelectedClient(updatedClient);
    setIsProjectModalOpen(false);
    setProjectForm({
      name: '',
      description: '',
      status: 'in-progress',
      budget: 100000,
      startDate: new Date().toISOString().split('T')[0],
      techStack: ['React', 'TypeScript'],
    });
  };

  // Filter clients
  const filteredClients = clients.filter((c) => {
    const matchesSearch =
      c.companyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.contactPerson.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.gstin && c.gstin.toLowerCase().includes(searchQuery.toLowerCase())) ||
      c.email.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus = statusFilter === 'all' ? true : c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Client financial summary
  const getClientFinancials = (clientId: string) => {
    const clientInvoices = invoices.filter((i) => i.clientId === clientId);
    const totalBilled = clientInvoices.reduce((sum, i) => sum + i.grandTotal, 0);
    const totalPaid = clientInvoices.reduce(
      (sum, i) => sum + i.payments.reduce((pSum, p) => pSum + p.amount, 0),
      0
    );
    const outstanding = Math.max(0, totalBilled - totalPaid);
    return { clientInvoices, totalBilled, totalPaid, outstanding };
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Fast Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            Client Directory & Relationship Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track IT accounts, state codes for GST compliance, active projects, and financials.
          </p>
        </div>

        <button
          onClick={openCreateModal}
          className="px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-sm transition-colors flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Client</span>
        </button>
      </div>

      {/* Search & Segmented Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by client name, GSTIN, email..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 text-slate-900 dark:text-white"
          />
        </div>

        {/* Interactive Segmented Filter Control */}
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg w-full sm:w-auto overflow-x-auto scrollbar-none">
          {(['all', 'active', 'lead', 'inactive'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {client.companyName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {client.contactPerson} {client.designation ? `· ${client.designation}` : ''}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-medium px-2 py-0.5 rounded capitalize shrink-0 ${
                      client.status === 'active'
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                        : client.status === 'lead'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {client.status}
                  </span>
                </div>

                <div className="mt-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2 truncate">
                    <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{client.email}</span>
                  </div>
                  <div className="flex items-center gap-2 truncate">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {client.city}, {client.state} (Code: {client.stateCode})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono">
                    <span className="text-slate-500">GSTIN:</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium">
                      {client.gstin || 'Unregistered / B2C'}
                    </span>
                  </div>
                </div>

                {/* Financial overview strip */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500">Total Billed</span>
                    <p className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                      {formatINR(totalBilled)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500">Outstanding</span>
                    <p
                      className={`font-mono font-medium tabular-nums ${
                        outstanding > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {formatINR(outstanding)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Bottom Card Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={() => setSelectedClient(client)}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                >
                  <span>View Details & Projects ({projectCount})</span>
                  <ChevronRight className="w-3 h-3" />
                </button>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditModal(client)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded transition-colors"
                    title="Edit Client"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Delete client ${client.companyName}?`)) {
                        onDeleteClient(client.id);
                      }
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                    title="Delete Client"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredClients.length === 0 && (
          <div className="col-span-full py-12 text-center text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
            <p className="text-sm font-medium">No clients found</p>
            <p className="text-xs text-slate-400 mt-1">Try refining your search query or add a new client.</p>
          </div>
        )}
      </div>

      {/* Client Detail Drawer / Modal */}
      {selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-3xl w-full max-h-[92dvh] flex flex-col shadow-xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {selectedClient.companyName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedClient.contactPerson} · {selectedClient.city}, {selectedClient.state} (Code: {selectedClient.stateCode})
                </p>
              </div>
              <button
                onClick={() => setSelectedClient(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-6">
              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    const c = selectedClient;
                    setSelectedClient(null);
                    onCreateInvoiceForClient(c);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Invoice</span>
                </button>
                <button
                  onClick={() => {
                    const c = selectedClient;
                    setSelectedClient(null);
                    onCreateQuoteForClient(c);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Quotation</span>
                </button>
                <button
                  onClick={() => setIsProjectModalOpen(true)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg flex items-center gap-1.5 transition-colors"
                >
                  <FolderGit2 className="w-3.5 h-3.5" />
                  <span>Log IT Project</span>
                </button>
              </div>

              {/* Client Profile Metadata Grid */}
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">GSTIN Number</span>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedClient.gstin || 'Unregistered B2C'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">PAN</span>
                  <p className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                    {selectedClient.pan || 'N/A'}
                  </p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Payment Credit Period</span>
                  <p className="font-medium text-slate-900 dark:text-white mt-0.5">
                    Net {selectedClient.paymentTermsDays || 15} Days
                  </p>
                </div>
                <div className="sm:col-span-3">
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">Billing Address</span>
                  <p className="text-slate-800 dark:text-slate-200 mt-0.5">
                    {selectedClient.billingAddress}, {selectedClient.city}, {selectedClient.state} - {selectedClient.pincode}
                  </p>
                </div>
              </div>

              {/* Projects & Deliverables */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider">
                    IT Projects & Sprints
                  </h4>
                  <button
                    onClick={() => setIsProjectModalOpen(true)}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Project</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {selectedClient.projects && selectedClient.projects.length > 0 ? (
                    selectedClient.projects.map((proj) => (
                      <div
                        key={proj.id}
                        className="p-3 border border-slate-200 dark:border-slate-800 rounded-lg text-xs"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="font-medium text-slate-900 dark:text-white">{proj.name}</p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {proj.description}
                            </p>
                          </div>
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded capitalize bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            {proj.status}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500">
                          <div className="flex items-center gap-2">
                            <span>Started: {proj.startDate}</span>
                            <span>·</span>
                            <span>Budget: <strong className="font-mono text-slate-900 dark:text-white">{formatINR(proj.budget)}</strong></span>
                          </div>
                          {proj.techStack && (
                            <div className="flex items-center gap-1">
                              {proj.techStack.map((tech, i) => (
                                <span
                                  key={i}
                                  className="px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 text-[10px] rounded text-slate-600 dark:text-slate-300 font-mono"
                                >
                                  {tech}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400 italic">No projects recorded yet for this client.</p>
                  )}
                </div>
              </div>

              {/* Linked Invoices */}
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white uppercase tracking-wider mb-2">
                  Invoice & Billing History
                </h4>
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                  <table className="w-full text-left text-xs whitespace-nowrap">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-3">Invoice #</th>
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3 text-right">Amount</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {invoices
                        .filter((inv) => inv.clientId === selectedClient.id)
                        .map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2 px-3 font-mono">{inv.invoiceNumber}</td>
                            <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{inv.date}</td>
                            <td className="py-2 px-3 text-right font-mono font-medium tabular-nums">
                              {formatINR(inv.grandTotal)}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span className="text-[10px] font-medium capitalize text-slate-600 dark:text-slate-400">
                                {inv.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      {invoices.filter((inv) => inv.clientId === selectedClient.id).length === 0 && (
                        <tr>
                          <td colSpan={4} className="py-4 text-center text-slate-400 italic">
                            No invoices generated yet for this client.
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-xl w-full max-h-[90vh] flex flex-col shadow-xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {formData.id && clients.some((c) => c.id === formData.id)
                  ? 'Edit Client Profile'
                  : 'Add New Client Profile'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.companyName || ''}
                    onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                    placeholder="e.g. ZetaFin Payments Ltd."
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.contactPerson || ''}
                    onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                    placeholder="e.g. Arjun Singhal"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Designation
                  </label>
                  <input
                    type="text"
                    value={formData.designation || ''}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                    placeholder="e.g. VP Engineering"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="client@domain.com"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Phone / Mobile
                  </label>
                  <input
                    type="text"
                    value={formData.phone || ''}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98200 12345"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    GSTIN (15 Digits)
                  </label>
                  <input
                    type="text"
                    value={formData.gstin || ''}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setFormData({ ...formData, gstin: val });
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
                    placeholder="e.g. 27AABCZ9876K1Z2"
                    className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    PAN
                  </label>
                  <input
                    type="text"
                    value={formData.pan || ''}
                    onChange={(e) => setFormData({ ...formData, pan: e.target.value.toUpperCase() })}
                    placeholder="e.g. AABCZ9876K"
                    className="w-full px-3 py-1.5 font-mono border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
                    placeholder="Office address, tech park, tower..."
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
                    placeholder="Bengaluru / Mumbai"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    State (Sets GST Split)
                  </label>
                  <select
                    value={formData.state || 'Karnataka'}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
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
                    placeholder="560103"
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Credit Terms (Days)
                  </label>
                  <input
                    type="number"
                    value={formData.paymentTermsDays || 15}
                    onChange={(e) => setFormData({ ...formData, paymentTermsDays: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Client Status
                  </label>
                  <select
                    value={formData.status || 'active'}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  >
                    <option value="active">Active Client</option>
                    <option value="lead">Sales Lead</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-sm transition-colors"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full shadow-xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Log Project for {selectedClient.companyName}
              </h3>
              <button
                onClick={() => setIsProjectModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProject} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  value={projectForm.name || ''}
                  onChange={(e) => setProjectForm({ ...projectForm, name: e.target.value })}
                  placeholder="e.g. Next.js SaaS Revamp"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Scope & Deliverables
                </label>
                <textarea
                  rows={2}
                  value={projectForm.description || ''}
                  onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                  placeholder="Summary of engineering deliverables..."
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Contract Budget (₹)
                  </label>
                  <input
                    type="number"
                    value={projectForm.budget || 0}
                    onChange={(e) => setProjectForm({ ...projectForm, budget: Number(e.target.value) })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={projectForm.status || 'in-progress'}
                    onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value as any })}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="in-progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="on-hold">On Hold</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tech Stack (comma separated)
                </label>
                <input
                  type="text"
                  value={
                    Array.isArray(projectForm.techStack)
                      ? projectForm.techStack.join(', ')
                      : projectForm.techStack || ''
                  }
                  onChange={(e) => setProjectForm({ ...projectForm, techStack: e.target.value as any })}
                  placeholder="React, Node.js, AWS, PostgreSQL"
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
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
