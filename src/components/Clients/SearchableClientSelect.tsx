import React, { useState, useRef, useEffect } from 'react';
import { Search, Plus, Check, ChevronDown, Building2, User, MapPin, X } from 'lucide-react';
import { Client } from '../../types';
import { QuickAddClientModal } from './QuickAddClientModal';

interface SearchableClientSelectProps {
  clients: Client[];
  selectedClientId?: string;
  onSelectClient: (client: Client) => void;
  onSaveClient: (client: Client) => void;
  label?: string;
  required?: boolean;
}

export const SearchableClientSelect: React.FC<SearchableClientSelectProps> = ({
  clients,
  selectedClientId,
  onSelectClient,
  onSaveClient,
  label = 'Select Client *',
  required = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedClient = clients.find((c) => c.id === selectedClientId);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Focus search input when dropdown opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
    }
  }, [isOpen]);

  const filteredClients = clients.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.companyName.toLowerCase().includes(q) ||
      c.contactPerson.toLowerCase().includes(q) ||
      (c.gstin && c.gstin.toLowerCase().includes(q)) ||
      c.city.toLowerCase().includes(q) ||
      c.state.toLowerCase().includes(q)
    );
  });

  const handleClientPick = (client: Client) => {
    onSelectClient(client);
    setIsOpen(false);
  };

  const handleClientCreated = (newClient: Client) => {
    onSelectClient(newClient);
    setIsOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
        <label className="block font-medium text-slate-700 dark:text-slate-300 text-xs">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
        <button
          type="button"
          onClick={() => setIsQuickAddOpen(true)}
          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3 h-3" />
          <span>Add New Client</span>
        </button>
      </div>

      {/* Trigger Button */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`flex-1 flex items-center justify-between px-3 py-2 text-xs border rounded-lg bg-white dark:bg-slate-800 text-left transition-all ${
            isOpen
              ? 'border-blue-600 ring-1 ring-blue-600'
              : 'border-slate-300 dark:border-slate-700 hover:border-slate-400'
          }`}
        >
          {selectedClient ? (
            <div className="min-w-0 pr-2">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-semibold text-slate-900 dark:text-white truncate">
                  {selectedClient.companyName}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded shrink-0">
                  {selectedClient.stateCode} · {selectedClient.state}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {selectedClient.contactPerson}
                {selectedClient.gstin ? ` · GSTIN: ${selectedClient.gstin}` : ' · Unregistered'}
              </p>
            </div>
          ) : (
            <span className="text-slate-400 italic">Select or search client...</span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
              isOpen ? 'rotate-180 text-blue-600' : ''
            }`}
          />
        </button>

        <button
          type="button"
          onClick={() => setIsQuickAddOpen(true)}
          className="px-2.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg shadow-xs transition-colors flex items-center gap-1 shrink-0"
          title="Onboard New Client Instantly"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">New</span>
        </button>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden animate-in fade-in duration-100">
          {/* Search Bar inside Dropdown */}
          <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search clients by name, contact, GSTIN, city..."
                className="w-full pl-8 pr-7 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Quick Add Action Banner */}
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 bg-blue-50/50 dark:bg-blue-950/20 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-blue-700 dark:text-blue-300 font-medium">
              Client not found in directory?
            </span>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsQuickAddOpen(true);
              }}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md shadow-xs flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>+ Add New Client</span>
            </button>
          </div>

          {/* Client List */}
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
            {filteredClients.map((client) => {
              const isSelected = client.id === selectedClientId;
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => handleClientPick(client)}
                  className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between transition-colors ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs truncate">{client.companyName}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 rounded shrink-0">
                        {client.stateCode}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {client.contactPerson} · {client.city}, {client.state}
                      {client.gstin ? ` · GST: ${client.gstin}` : ' · Non-GST'}
                    </p>
                  </div>

                  {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                </button>
              );
            })}

            {filteredClients.length === 0 && (
              <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                <Building2 className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600 mb-1.5" />
                <p className="text-xs font-medium">No clients matching "{searchQuery}"</p>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    setIsQuickAddOpen(true);
                  }}
                  className="mt-2 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 rounded-lg inline-flex items-center gap-1 hover:bg-blue-100 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                  <span>Create "{searchQuery}" as new client</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Quick Add Client Modal */}
      <QuickAddClientModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        onSaveClient={onSaveClient}
        onClientCreated={handleClientCreated}
      />
    </div>
  );
};
