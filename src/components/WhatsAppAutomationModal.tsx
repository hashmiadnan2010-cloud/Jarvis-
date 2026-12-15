import React, { useEffect, useState } from 'react';
import {
  Send,
  Phone,
  User,
  Check,
  CheckCheck,
  ExternalLink,
  Plus,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { Contact } from '../types/jarvis';
import { jarvisAudio } from '../utils/audioFx';
import {
  getAndroidBackgroundStatus,
  requestAccessibilityAutoSendPermission,
} from '../utils/androidBridge';

function makeWhatsAppContactAvatar(name: string): string {
  const initials = (name || 'C')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'C';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="#1e293b"/><text x="64" y="74" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="44" font-weight="700">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface WhatsAppAutomationModalProps {
  contacts: Contact[];
  onAddContact: (contact: Contact) => void;
  activeDraft?: {
    recipientName: string;
    recipientPhone: string;
    message: string;
  } | null;
  onClearDraft?: () => void;
  onDispatchMessage: (phone: string, text: string, contactName: string) => void;
  onCallContact?: (phone: string, contactName: string) => void;
}

export const WhatsAppAutomationModal: React.FC<WhatsAppAutomationModalProps> = ({
  contacts,
  onAddContact,
  activeDraft,
  onClearDraft,
  onDispatchMessage,
  onCallContact,
}) => {
  const [selectedContact, setSelectedContact] = useState<Contact>(
    contacts.find((c) => c.relation.toLowerCase() === 'mother') ||
      contacts[0] || {
        id: 'c-fallback',
        name: 'Mother',
        relation: 'Mother',
        phone: '+919876543210',
        avatar: '',
        status: 'online',
      }
  );
  const [messageText, setMessageText] = useState<string>('');
  const [sentHistory, setSentHistory] = useState<
    { id: string; contact: string; phone: string; message: string; timestamp: string; status: 'sent' | 'delivered' }[]
  >([]);
  const [showAddContact, setShowAddContact] = useState<boolean>(false);
  const [newContactName, setNewContactName] = useState<string>('');
  const [newContactRelation, setNewContactRelation] = useState<string>('');
  const [newContactPhone, setNewContactPhone] = useState<string>('');
  const bgStatus = getAndroidBackgroundStatus();

  useEffect(() => {
    if (contacts.length > 0 && !contacts.some((c) => c.id === selectedContact.id)) {
      setSelectedContact(contacts.find((c) => c.relation.toLowerCase() === 'mother') || contacts[0]);
    }
  }, [contacts, selectedContact.id]);

  // Sync draft if provided by Jarvis voice command
  useEffect(() => {
    if (activeDraft) {
      const match = contacts.find(
        (c) =>
          c.relation.toLowerCase() === activeDraft.recipientName.toLowerCase() ||
          c.name.toLowerCase() === activeDraft.recipientName.toLowerCase()
      );
      if (match) {
        setSelectedContact(match);
      }
      setMessageText(activeDraft.message);
    }
  }, [activeDraft, contacts]);

  const handleSend = () => {
    if (!messageText.trim()) return;

    jarvisAudio.playWhatsAppDispatch();

    const newRecord = {
      id: `wa-${Date.now()}`,
      contact: selectedContact.name || selectedContact.relation,
      phone: selectedContact.phone,
      message: messageText.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      status: 'sent' as const,
    };

    setSentHistory((prev) => [newRecord, ...prev]);

    onDispatchMessage(
      selectedContact.phone,
      messageText.trim(),
      selectedContact.name || selectedContact.relation
    );

    setTimeout(() => {
      setSentHistory((prev) =>
        prev.map((item) => (item.id === newRecord.id ? { ...item, status: 'delivered' } : item))
      );
    }, 1200);

    setMessageText('');
    onClearDraft?.();
  };

  const handleAddNewContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;

    const contact: Contact = {
      id: `c-${Date.now()}`,
      name: newContactName.trim(),
      relation: newContactRelation.trim() || newContactName.trim(),
      phone: newContactPhone.trim(),
      avatar: makeWhatsAppContactAvatar(newContactName.trim()),
      status: 'online',
    };

    onAddContact(contact);
    setSelectedContact(contact);
    setShowAddContact(false);
    setNewContactName('');
    setNewContactRelation('');
    setNewContactPhone('');
  };

  return (
    <div className="space-y-4">
      {/* Header & Automation Status */}
      <div className="glass-silver-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">WhatsApp Automation</h2>
            <p className="text-xs text-slate-400">
              Voice messaging (&quot;Hey Jarvis WhatsApp Mom: ...&quot;) &amp; busy-call follow-up
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`min-h-[38px] px-3 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
              bgStatus.autoWhatsAppAfterBusyCall
                ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                : 'border-white/15 bg-black/45 text-slate-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Busy Call WA: {bgStatus.autoWhatsAppAfterBusyCall ? 'ON' : 'OFF'}</span>
          </span>

          {bgStatus.isNativeAndroid && (
            <button
              type="button"
              onClick={() => {
                jarvisAudio.playTerminalTick();
                requestAccessibilityAutoSendPermission();
              }}
              className={`min-h-[44px] text-xs flex items-center gap-1.5 px-3.5 rounded-xl border cursor-pointer font-semibold ${
                bgStatus.accessibilityEnabled
                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-950/30 text-amber-200'
              }`}
            >
              <span>{bgStatus.accessibilityEnabled ? 'Auto-Send Active' : 'Enable Auto-Send'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAddContact(!showAddContact)}
            className="min-h-[44px] text-xs flex items-center gap-1.5 px-3.5 rounded-xl border border-white/20 bg-white/8 hover:bg-white/14 text-white font-semibold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Contact</span>
          </button>
        </div>
      </div>

      {/* Add Contact Drawer */}
      {showAddContact && (
        <form onSubmit={handleAddNewContact} className="glass-silver-card p-4 rounded-2xl space-y-3">
          <div className="text-xs font-bold text-white">Add Contact</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="Name (e.g. Martha)"
              value={newContactName}
              onChange={(e) => setNewContactName(e.target.value)}
              className="min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              required
            />
            <input
              type="text"
              placeholder="Voice alias (e.g. Mother, Brother)"
              value={newContactRelation}
              onChange={(e) => setNewContactRelation(e.target.value)}
              className="min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
            />
            <input
              type="text"
              placeholder="Phone (e.g. +919876543210)"
              value={newContactPhone}
              onChange={(e) => setNewContactPhone(e.target.value)}
              className="min-h-[44px] bg-black/55 border border-white/15 text-xs text-white px-3 rounded-xl focus:outline-none focus:border-white/40"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddContact(false)}
              className="min-h-[40px] text-xs px-4 rounded-xl text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[40px] text-xs px-4 bg-white hover:bg-slate-200 text-black font-bold rounded-xl cursor-pointer"
            >
              Save Contact
            </button>
          </div>
        </form>
      )}

      {/* Contacts Strip */}
      <div className="glass-silver-card rounded-2xl p-4 space-y-2.5">
        <div className="text-xs text-slate-400 flex items-center justify-between">
          <span>Select Contact</span>
          <span>{contacts.length} Contacts</span>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {contacts.slice(0, 40).map((contact) => {
            const isSelected = selectedContact.id === contact.id;
            return (
              <button
                key={contact.id}
                type="button"
                onClick={() => {
                  setSelectedContact(contact);
                  jarvisAudio.playTerminalTick();
                }}
                className={`min-h-[52px] flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left shrink-0 transition-all cursor-pointer ${
                  isSelected
                    ? 'border-emerald-400 bg-emerald-950/45 text-white'
                    : 'border-white/12 bg-black/45 hover:border-white/30 text-slate-300'
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-white/10 border border-white/15 flex items-center justify-center font-bold text-xs text-white shrink-0">
                  {(contact.name || contact.relation || 'C').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">{contact.name || contact.relation}</div>
                  <div className="text-[11px] font-mono text-slate-400">{contact.phone}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Composer */}
      <div className="glass-silver-card p-4 rounded-2xl space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-slate-300" />
            To: <strong className="text-white">{selectedContact.name || selectedContact.relation}</strong> ({selectedContact.phone})
          </span>
        </div>

        <textarea
          rows={3}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          placeholder={`Speak "Jarvis WhatsApp ${selectedContact.relation || selectedContact.name}: ..." or type here...`}
          className="w-full bg-black/55 border border-white/15 rounded-xl p-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {['On my way home', 'Call me when free', 'Busy right now, call later'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMessageText(preset)}
                className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-white/12 border border-white/12 text-slate-200 cursor-pointer"
              >
                + {preset}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {onCallContact && (
              <button
                type="button"
                onClick={() => onCallContact(selectedContact.phone, selectedContact.name || selectedContact.relation)}
                className="min-h-[44px] flex items-center gap-1.5 px-4 rounded-xl font-bold text-xs border border-white/25 bg-white/10 hover:bg-white/18 text-white cursor-pointer"
              >
                <Phone className="w-4 h-4" />
                <span>Call</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSend}
              disabled={!messageText.trim()}
              className="min-h-[44px] flex items-center gap-2 px-5 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send WhatsApp</span>
            </button>
          </div>
        </div>
      </div>

      {/* Dispatch History */}
      {sentHistory.length > 0 && (
        <div className="glass-silver-card rounded-2xl p-4 space-y-2 max-h-52 overflow-y-auto">
          <div className="text-xs font-semibold text-slate-400">Sent From This Panel</div>
          {sentHistory.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-xl border border-white/10 bg-black/45 flex items-start justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="font-bold text-emerald-400">{item.contact}</span>
                  <span className="text-slate-400">{item.phone}</span>
                  <span className="text-slate-500">{item.timestamp}</span>
                </div>
                <p className="text-slate-200">{item.message}</p>
              </div>
              <div className="shrink-0 flex items-center gap-1.5 text-[11px]">
                {item.status === 'sent' ? (
                  <span className="text-slate-400 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Dispatched
                  </span>
                ) : (
                  <span className="text-emerald-300 flex items-center gap-1">
                    <CheckCheck className="w-3.5 h-3.5" /> Sent
                  </span>
                )}
                <a
                  href={`https://wa.me/${item.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(item.message)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-white p-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
