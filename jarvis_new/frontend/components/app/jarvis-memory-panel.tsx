'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Database,
  Download,
  Edit3,
  FileText,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { type Conversation, type Memory } from '@/lib/memory-db';
import { cn } from '@/lib/shadcn/utils';

export interface JarvisMemoryPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onActionSound?: (type: 'directive' | 'success' | 'error' | 'click') => void;
  className?: string;
}

type MemoryTab = 'memories' | 'conversations' | 'backup';
const CATEGORIES = [
  'All',
  'Preference',
  'Instruction',
  'Personal',
  'Work',
  'Technical',
  'General',
  'Sensitive',
] as const;
const PERMANENCE_TYPES = ['All', 'permanent', 'long_term', 'temporary'] as const;

export function JarvisMemoryPanel({
  isOpen,
  onClose,
  onActionSound,
  className,
}: JarvisMemoryPanelProps) {
  const [activeTab, setActiveTab] = useState<MemoryTab>('memories');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Memories State
  const [memories, setMemories] = useState<Memory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedPermanence, setSelectedPermanence] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Conversations State
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [conversationSearch, setConversationSearch] = useState('');
  const [convLoading, setConvLoading] = useState(false);

  // Modals & Safety confirmation
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingMemory, setEditingMemory] = useState<Memory | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [clearConvConfirm, setClearConvConfirm] = useState(false);

  // Backup & Restore state
  const [restoreMergeMode, setRestoreMergeMode] = useState<'merge' | 'replace'>('merge');
  const [restoreStatus, setRestoreStatus] = useState<string | null>(null);
  const [restoreLoading, setRestoreLoading] = useState(false);

  // Form State for Add / Edit Memory
  const [formKey, setFormKey] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState<Memory['category']>('General');
  const [formPermanence, setFormPermanence] = useState<Memory['permanence']>('permanent');
  const [formImportance, setFormImportance] = useState<Memory['importance']>('Medium');
  const [formIsSensitive, setFormIsSensitive] = useState(false);
  const [formTags, setFormTags] = useState('');

  // 1. Fetch Memories
  const fetchMemories = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (selectedPermanence !== 'All') params.set('permanence', selectedPermanence);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/memory?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to retrieve neural memories.');
      const data = await res.json();
      if (data.ok && Array.isArray(data.memories)) {
        setMemories(data.memories);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedPermanence, searchQuery]);

  // 2. Fetch Conversations
  const fetchConversations = useCallback(async () => {
    try {
      setConvLoading(true);
      const params = new URLSearchParams();
      if (conversationSearch.trim()) params.set('search', conversationSearch.trim());

      const res = await fetch(`/api/conversations?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load past conversation sessions.');
      const data = await res.json();
      if (data.ok && Array.isArray(data.conversations)) {
        setConversations(data.conversations);
      }
    } catch (err: unknown) {
      console.error(err);
    } finally {
      setConvLoading(false);
    }
  }, [conversationSearch]);

  useEffect(() => {
    if (isOpen) {
      if (activeTab === 'memories') fetchMemories();
      else if (activeTab === 'conversations') fetchConversations();
    }
  }, [isOpen, activeTab, fetchMemories, fetchConversations]);

  // Load Detailed Conversation
  const loadConversationDetails = async (id: string) => {
    try {
      setConvLoading(true);
      const res = await fetch(`/api/conversations/${id}`);
      if (!res.ok) throw new Error('Failed loading transcript.');
      const data = await res.json();
      if (data.ok && data.conversation) {
        setSelectedConversation(data.conversation);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setConvLoading(false);
    }
  };

  // Summarize Conversation
  const handleSummarizeConv = async (id: string) => {
    try {
      setConvLoading(true);
      const conv = selectedConversation;
      if (!conv || !conv.messages) return;

      const summaryText = `Session with ${conv.messages.length} exchanges. Inquiries covered: ${
        conv.messages
          .filter((m) => m.role === 'user')
          .slice(0, 3)
          .map((m) => m.content)
          .join(', ') || 'N/A'
      }.`;

      const res = await fetch(`/api/conversations/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ summary: summaryText }),
      });
      if (res.ok) {
        onActionSound?.('success');
        setSelectedConversation((prev) => (prev ? { ...prev, summary: summaryText } : null));
        fetchConversations();
      }
    } catch (err) {
      console.error(err);
    } finally {
      setConvLoading(false);
    }
  };

  // Delete Conversation
  const handleDeleteConversation = async (id: string) => {
    try {
      const res = await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
      if (res.ok) {
        onActionSound?.('click');
        setSelectedConversation(null);
        fetchConversations();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Clear All Conversations
  const handleClearAllConversations = async () => {
    try {
      const res = await fetch('/api/conversations', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (res.ok) {
        onActionSound?.('directive');
        setClearConvConfirm(false);
        setSelectedConversation(null);
        fetchConversations();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Save / Edit Memory
  const handleSaveMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKey.trim() || !formContent.trim()) return;

    try {
      setLoading(true);
      const tagsList = formTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      if (editingMemory) {
        // Update
        const res = await fetch(`/api/memory/${editingMemory.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key: formKey.trim(),
            content: formContent.trim(),
            category: formCategory,
            permanence: formPermanence,
            importance: formImportance,
            is_sensitive: formIsSensitive,
            tags: tagsList,
          }),
        });
        if (!res.ok) throw new Error('Failed to update memory.');
        onActionSound?.('success');
      } else {
        // Create
        const res = await fetch('/api/memory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            key: formKey.trim(),
            content: formContent.trim(),
            category: formCategory,
            permanence: formPermanence,
            importance: formImportance,
            is_sensitive: formIsSensitive,
            tags: tagsList,
          }),
        });
        if (!res.ok) throw new Error('Failed to store memory.');
        onActionSound?.('directive');
      }

      setShowAddModal(false);
      setEditingMemory(null);
      resetForm();
      fetchMemories();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormKey('');
    setFormContent('');
    setFormCategory('General');
    setFormPermanence('permanent');
    setFormImportance('Medium');
    setFormIsSensitive(false);
    setFormTags('');
  };

  const openEditModal = (mem: Memory) => {
    setEditingMemory(mem);
    setFormKey(mem.key);
    setFormContent(mem.content);
    setFormCategory(mem.category);
    setFormPermanence(mem.permanence);
    setFormImportance(mem.importance);
    setFormIsSensitive(mem.is_sensitive);
    setFormTags(mem.tags.join(', '));
    setShowAddModal(true);
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      const res = await fetch(`/api/memory/${id}`, { method: 'DELETE' });
      if (res.ok) {
        onActionSound?.('click');
        setDeleteConfirmId(null);
        fetchMemories();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Restore file handler
  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setRestoreLoading(true);
      setRestoreStatus(null);
      const text = await file.text();
      const json = JSON.parse(text);

      const res = await fetch('/api/memory/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          backup_data: json,
          merge_mode: restoreMergeMode,
        }),
      });

      const data = await res.json();
      if (data.ok) {
        onActionSound?.('success');
        setRestoreStatus(
          `Restored successfully: ${data.restored_memories} memories, ${data.restored_conversations} sessions.`
        );
        fetchMemories();
        fetchConversations();
      } else {
        throw new Error(data.error || 'Failed restoring backup.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setRestoreStatus(`Error: ${msg}`);
      onActionSound?.('error');
    } finally {
      setRestoreLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="JARVIS Neural Memory Bank"
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6',
        'animate-in fade-in bg-black/75 backdrop-blur-md duration-200',
        className
      )}
    >
      <div
        className={cn(
          'relative flex h-full max-h-[92vh] w-full max-w-5xl flex-col rounded-2xl',
          'border border-cyan-500/30 bg-black/90 text-cyan-100 shadow-[0_0_50px_rgba(0,240,255,0.18)]',
          'overflow-hidden backdrop-blur-2xl'
        )}
      >
        {/* Top Holographic Header */}
        <div className="flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/20 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-950/40 shadow-[0_0_15px_rgba(0,240,255,0.25)]">
              <Brain className="size-5 animate-pulse text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold tracking-wider text-cyan-300">
                  NEURAL MEMORY CORE
                </span>
                <span className="rounded border border-cyan-500/30 bg-cyan-950/60 px-2 py-0.5 font-mono text-[10px] text-cyan-400">
                  PERSISTENT
                </span>
              </div>
              <p className="font-mono text-[11px] text-slate-400">
                User Preferences • Learned Knowledge • Contextual Recall
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                fetchMemories();
                fetchConversations();
                onActionSound?.('click');
              }}
              title="Refresh Neural Core"
              className="flex size-8 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/20 text-cyan-400 transition-all hover:border-cyan-400 hover:bg-cyan-900/30"
            >
              <RefreshCw className={cn('size-3.5', loading || convLoading ? 'animate-spin' : '')} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close memory bank"
              className="flex size-8 items-center justify-center rounded-lg border border-slate-700 bg-black/40 text-slate-400 transition-all hover:border-red-400 hover:text-red-300"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="flex items-center justify-between border-b border-cyan-500/15 bg-black/40 px-6 py-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('memories');
                onActionSound?.('click');
              }}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all',
                activeTab === 'memories'
                  ? 'border border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-cyan-300'
              )}
            >
              <Brain className="size-3.5 text-cyan-400" />
              <span>MEMORY BANK ({memories.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('conversations');
                onActionSound?.('click');
              }}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all',
                activeTab === 'conversations'
                  ? 'border border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-cyan-300'
              )}
            >
              <MessageSquare className="size-3.5 text-cyan-400" />
              <span>CONVERSATION VAULT ({conversations.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('backup');
                onActionSound?.('click');
              }}
              className={cn(
                'flex items-center gap-2 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold transition-all',
                activeTab === 'backup'
                  ? 'border border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_10px_rgba(0,240,255,0.3)]'
                  : 'text-slate-400 hover:text-cyan-300'
              )}
            >
              <Database className="size-3.5 text-cyan-400" />
              <span>BACKUP & EXPORT</span>
            </button>
          </div>

          {activeTab === 'memories' && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setEditingMemory(null);
                setShowAddModal(true);
                onActionSound?.('click');
              }}
              className="flex items-center gap-1.5 rounded-lg border border-cyan-400 bg-cyan-500/20 px-3 py-1 font-mono text-xs font-semibold text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.25)] transition-all hover:bg-cyan-500/30"
            >
              <Plus className="size-3.5" />
              <span>REMEMBER NEW</span>
            </button>
          )}
        </div>

        {/* Error Alert Banner */}
        {error && (
          <div className="flex items-center gap-2 border-b border-red-500/30 bg-red-950/40 px-6 py-2 font-mono text-xs text-red-300">
            <AlertTriangle className="size-3.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Tab 1: Memory Bank */}
        {activeTab === 'memories' && (
          <div className="flex flex-1 flex-col space-y-4 overflow-hidden p-6">
            {/* Search & Category Filter */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-md flex-1">
                <Search className="absolute top-2.5 left-3 size-3.5 text-cyan-400" />
                <input
                  type="text"
                  placeholder="Search stored memories or tags..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-cyan-500/25 bg-black/60 py-1.5 pr-3 pl-9 font-mono text-xs text-cyan-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              {/* Permanence Filter */}
              <div className="flex items-center gap-2 font-mono text-xs">
                <span className="text-slate-400">Permanence:</span>
                <select
                  value={selectedPermanence}
                  onChange={(e) => setSelectedPermanence(e.target.value)}
                  className="rounded-lg border border-cyan-500/30 bg-black/60 px-2 py-1 text-cyan-300 focus:border-cyan-400 focus:outline-none"
                >
                  {PERMANENCE_TYPES.map((p) => (
                    <option key={p} value={p}>
                      {p.replace('_', ' ').toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Category Pills */}
            <div className="flex scrollbar-none items-center gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    onActionSound?.('click');
                  }}
                  className={cn(
                    'rounded-full px-3 py-1 font-mono text-[11px] whitespace-nowrap transition-all',
                    selectedCategory === cat
                      ? 'border border-cyan-400 bg-cyan-950/60 font-semibold text-cyan-200 shadow-[0_0_8px_rgba(0,240,255,0.3)]'
                      : 'border border-cyan-500/15 bg-black/40 text-slate-400 hover:text-cyan-300'
                  )}
                >
                  {cat === 'Sensitive' ? '🔒 SENSITIVE' : cat.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Memories Grid */}
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {loading && memories.length === 0 ? (
                <div className="flex h-48 items-center justify-center gap-2 font-mono text-xs text-cyan-400">
                  <Loader2 className="size-4 animate-spin" />
                  <span>Accessing neural synaptic records...</span>
                </div>
              ) : memories.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center gap-2 text-center">
                  <Brain className="size-10 text-cyan-500/30" />
                  <p className="font-mono text-xs text-slate-400">
                    No memories found matching the specified parameters.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowAddModal(true);
                    }}
                    className="mt-2 rounded-lg border border-cyan-500/30 px-3 py-1 font-mono text-xs text-cyan-300 hover:border-cyan-400"
                  >
                    + Record First Memory
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {memories.map((mem) => (
                    <div
                      key={mem.id}
                      className={cn(
                        'relative flex flex-col justify-between rounded-xl border p-4 transition-all duration-200',
                        mem.is_sensitive
                          ? 'border-amber-500/30 bg-amber-950/10 shadow-[0_0_12px_rgba(245,158,11,0.08)]'
                          : 'border-cyan-500/20 bg-cyan-950/15 hover:border-cyan-400/50 hover:bg-cyan-950/25'
                      )}
                    >
                      <div>
                        {/* Header Badges */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'rounded px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide',
                                mem.category === 'Preference' &&
                                  'border border-cyan-400/40 bg-cyan-950/60 text-cyan-300',
                                mem.category === 'Instruction' &&
                                  'border border-purple-400/40 bg-purple-950/60 text-purple-300',
                                mem.category === 'Technical' &&
                                  'border border-emerald-400/40 bg-emerald-950/60 text-emerald-300',
                                mem.category === 'Sensitive' &&
                                  'border border-amber-400/40 bg-amber-950/60 text-amber-300',
                                !['Preference', 'Instruction', 'Technical', 'Sensitive'].includes(
                                  mem.category
                                ) && 'border border-slate-600 bg-slate-900/60 text-slate-300'
                              )}
                            >
                              {mem.category}
                            </span>

                            <span className="rounded border border-slate-700 bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-slate-400">
                              {mem.permanence}
                            </span>

                            {mem.importance === 'Critical' && (
                              <span className="rounded border border-red-500/40 bg-red-950/50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-red-400">
                                CRITICAL
                              </span>
                            )}

                            {mem.is_sensitive && (
                              <span className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-950/60 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
                                <Lock className="size-2.5" />
                                SENSITIVE
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(mem)}
                              title="Edit memory"
                              className="rounded p-1 text-slate-400 transition-all hover:bg-cyan-950/40 hover:text-cyan-300"
                            >
                              <Edit3 className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(mem.id)}
                              title="Delete memory"
                              className="rounded p-1 text-slate-400 transition-all hover:bg-red-950/40 hover:text-red-400"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Title / Key */}
                        <h4 className="mt-2.5 font-mono text-sm font-bold tracking-wide text-cyan-200">
                          {mem.key}
                        </h4>

                        {/* Content */}
                        <p className="mt-1 font-sans text-xs leading-relaxed text-slate-300">
                          {mem.content}
                        </p>

                        {/* Tags */}
                        {mem.tags.length > 0 && (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1">
                            {mem.tags.map((t) => (
                              <span
                                key={t}
                                className="flex items-center gap-1 rounded-full border border-cyan-500/20 bg-cyan-950/30 px-2 py-0.5 font-mono text-[9px] text-cyan-400"
                              >
                                <Tag className="size-2" />
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Footer telemetry */}
                      <div className="mt-3 flex items-center justify-between border-t border-cyan-500/10 pt-2 font-mono text-[10px] text-slate-500">
                        <span>Recalled: {mem.access_count}x</span>
                        <span>Updated: {new Date(mem.updated_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Conversation Vault */}
        {activeTab === 'conversations' && (
          <div className="flex flex-1 flex-col space-y-4 overflow-hidden p-6">
            <div className="flex items-center justify-between gap-3">
              <div className="relative max-w-md flex-1">
                <Search className="absolute top-2.5 left-3 size-3.5 text-cyan-400" />
                <input
                  type="text"
                  placeholder="Search previous chat transcripts..."
                  value={conversationSearch}
                  onChange={(e) => setConversationSearch(e.target.value)}
                  className="w-full rounded-lg border border-cyan-500/25 bg-black/60 py-1.5 pr-3 pl-9 font-mono text-xs text-cyan-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setClearConvConfirm(true)}
                className="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-950/20 px-3 py-1.5 font-mono text-xs text-red-300 transition-all hover:border-red-400 hover:bg-red-950/40"
              >
                <Trash2 className="size-3.5" />
                <span>CLEAR ALL SESSIONS</span>
              </button>
            </div>

            {/* Conversation List / Detail Split */}
            <div className="flex flex-1 gap-4 overflow-hidden">
              {/* Sessions List */}
              <div className="w-1/2 space-y-2.5 overflow-y-auto border-r border-cyan-500/15 pr-1">
                {convLoading && conversations.length === 0 ? (
                  <div className="flex h-48 items-center justify-center gap-2 font-mono text-xs text-cyan-400">
                    <Loader2 className="size-4 animate-spin" />
                    <span>Loading conversation records...</span>
                  </div>
                ) : conversations.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center gap-2 text-center text-slate-400">
                    <MessageSquare className="size-8 text-cyan-500/30" />
                    <p className="font-mono text-xs">No saved conversation sessions.</p>
                  </div>
                ) : (
                  conversations.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => loadConversationDetails(c.id)}
                      className={cn(
                        'w-full rounded-xl border p-3.5 text-left transition-all duration-200',
                        selectedConversation?.id === c.id
                          ? 'border-cyan-400 bg-cyan-950/50 shadow-[0_0_12px_rgba(0,240,255,0.2)]'
                          : 'border-cyan-500/20 bg-black/40 hover:border-cyan-400/40 hover:bg-cyan-950/20'
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="truncate font-mono text-xs font-bold text-cyan-200">
                          {c.title}
                        </span>
                        <span className="rounded border border-cyan-500/30 bg-cyan-950/60 px-1.5 py-0.5 font-mono text-[9px] text-cyan-300">
                          {c.message_count} msgs
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 font-sans text-[11px] text-slate-400">
                        {c.summary || 'No summary generated yet.'}
                      </p>
                      <div className="mt-2 flex items-center justify-between font-mono text-[9px] text-slate-500">
                        <span>Topic: {c.topic}</span>
                        <span>{new Date(c.updated_at).toLocaleDateString()}</span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Message Transcript Viewer */}
              <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-cyan-500/20 bg-black/40 p-4">
                {selectedConversation ? (
                  <div className="flex h-full flex-col">
                    <div className="flex items-center justify-between border-b border-cyan-500/15 pb-2.5">
                      <div>
                        <h4 className="font-mono text-xs font-bold text-cyan-300">
                          {selectedConversation.title}
                        </h4>
                        <span className="font-mono text-[10px] text-slate-400">
                          {selectedConversation.messages?.length || 0} messages • Topic:{' '}
                          {selectedConversation.topic}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSummarizeConv(selectedConversation.id)}
                          className="flex items-center gap-1 rounded border border-cyan-500/30 px-2 py-1 font-mono text-[10px] text-cyan-300 hover:border-cyan-400"
                        >
                          <Sparkles className="size-3" />
                          <span>Summarize</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteConversation(selectedConversation.id)}
                          className="flex items-center gap-1 rounded border border-red-500/30 px-2 py-1 font-mono text-[10px] text-red-300 hover:border-red-400"
                        >
                          <Trash2 className="size-3" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>

                    {/* Messages Body */}
                    <div className="flex-1 space-y-3 overflow-y-auto py-3 pr-1">
                      {selectedConversation.messages?.map((m) => (
                        <div
                          key={m.id}
                          className={cn(
                            'rounded-lg p-3 text-xs leading-relaxed',
                            m.role === 'user'
                              ? 'ml-6 border border-cyan-500/20 bg-cyan-950/30 text-cyan-100'
                              : 'mr-6 border border-slate-800 bg-slate-900/60 text-slate-200'
                          )}
                        >
                          <div className="mb-1 flex items-center justify-between font-mono text-[10px] text-slate-500">
                            <span className="font-bold text-cyan-400">
                              {m.role === 'user' ? 'USER' : 'JARVIS'}
                            </span>
                            <span>{new Date(m.created_at).toLocaleTimeString()}</span>
                          </div>
                          <p className="font-sans whitespace-pre-wrap">{m.content}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center text-center font-mono text-xs text-slate-500">
                    <MessageSquare className="mb-2 size-8 text-cyan-500/20" />
                    <span>Select a session on the left to inspect its messages.</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Backup & Export */}
        {activeTab === 'backup' && (
          <div className="flex flex-1 flex-col space-y-6 overflow-y-auto p-6">
            {/* Export Section */}
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/15 p-5">
              <div className="flex items-center gap-2">
                <Download className="size-4 text-cyan-400" />
                <h4 className="font-mono text-sm font-bold text-cyan-200">
                  EXPORT NEURAL MEMORIES
                </h4>
              </div>
              <p className="mt-1 font-sans text-xs text-slate-300">
                Download your complete long-term memory database for offline inspection or
                documentation.
              </p>
              <div className="mt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/memory/export?format=json');
                    const blob = await res.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'jarvis-memory-export.json';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                    onActionSound?.('success');
                  }}
                  className="flex items-center gap-2 rounded-lg border border-cyan-400 bg-cyan-950/60 px-4 py-2 font-mono text-xs font-semibold text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.2)] transition-all hover:bg-cyan-900/50"
                >
                  <FileText className="size-3.5" />
                  <span>Download JSON</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/memory/export?format=markdown');
                    const blob = await res.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'jarvis-memory-export.md';
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                    onActionSound?.('success');
                  }}
                  className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-black/40 px-4 py-2 font-mono text-xs font-semibold text-cyan-300 transition-all hover:border-cyan-400"
                >
                  <FileText className="size-3.5" />
                  <span>Download Markdown</span>
                </button>
              </div>
            </div>

            {/* Full System Backup Section */}
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-950/15 p-5">
              <div className="flex items-center gap-2">
                <Database className="size-4 text-cyan-400" />
                <h4 className="font-mono text-sm font-bold text-cyan-200">
                  FULL SYSTEM BACKUP ARCHIVE
                </h4>
              </div>
              <p className="mt-1 font-sans text-xs text-slate-300">
                Creates a comprehensive backup containing all memories, conversation sessions,
                transcripts, and metadata.
              </p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch('/api/memory/backup');
                    const blob = await res.blob();
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `jarvis-backup-${Date.now()}.json`;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    window.URL.revokeObjectURL(url);
                    onActionSound?.('success');
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-emerald-400 bg-emerald-950/40 px-4 py-2 font-mono text-xs font-semibold text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.2)] transition-all hover:bg-emerald-900/40"
                >
                  <Download className="size-3.5" />
                  <span>Generate Full Backup (.json)</span>
                </button>
              </div>
            </div>

            {/* Restore Section */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/10 p-5">
              <div className="flex items-center gap-2">
                <Upload className="size-4 text-amber-400" />
                <h4 className="font-mono text-sm font-bold text-amber-200">RESTORE FROM BACKUP</h4>
              </div>
              <p className="mt-1 font-sans text-xs text-slate-300">
                Load a previously generated JARVIS backup JSON file into the database.
              </p>

              <div className="mt-3 flex items-center gap-4 font-mono text-xs">
                <label className="flex cursor-pointer items-center gap-1.5 text-slate-300">
                  <input
                    type="radio"
                    name="mergeMode"
                    value="merge"
                    checked={restoreMergeMode === 'merge'}
                    onChange={() => setRestoreMergeMode('merge')}
                    className="accent-cyan-400"
                  />
                  <span>Merge with existing memories</span>
                </label>
                <label className="flex cursor-pointer items-center gap-1.5 text-amber-300">
                  <input
                    type="radio"
                    name="mergeMode"
                    value="replace"
                    checked={restoreMergeMode === 'replace'}
                    onChange={() => setRestoreMergeMode('replace')}
                    className="accent-amber-400"
                  />
                  <span>Wipe & Replace all existing records</span>
                </label>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-950/30 px-4 py-2 font-mono text-xs font-semibold text-amber-200 transition-all hover:bg-amber-900/40">
                  <Upload className="size-3.5" />
                  <span>Select Backup File...</span>
                  <input
                    type="file"
                    accept=".json"
                    onChange={handleRestoreFile}
                    className="hidden"
                  />
                </label>
                {restoreLoading && (
                  <span className="flex items-center gap-1.5 font-mono text-xs text-amber-400">
                    <Loader2 className="size-3.5 animate-spin" />
                    Restoring data...
                  </span>
                )}
              </div>

              {restoreStatus && (
                <div className="mt-3 rounded-lg border border-cyan-500/30 bg-black/60 p-3 font-mono text-xs text-cyan-200">
                  {restoreStatus}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Modal: Add or Edit Memory */}
        {showAddModal && (
          <div className="animate-in fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/40 bg-black/95 p-6 shadow-[0_0_40px_rgba(0,240,255,0.25)]">
              <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
                <div className="flex items-center gap-2">
                  <Brain className="size-4 text-cyan-400" />
                  <h3 className="font-mono text-sm font-bold text-cyan-200">
                    {editingMemory ? 'UPDATE MEMORY RECORD' : 'STORE NEW MEMORY'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded p-1 text-slate-400 hover:text-red-400"
                >
                  <X className="size-4" />
                </button>
              </div>

              <form onSubmit={handleSaveMemory} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block font-mono text-[11px] text-cyan-300">
                    TOPIC / KEY IDENTIFIER
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Preferred Coding Style, Sister Birthday, Coffee"
                    value={formKey}
                    onChange={(e) => setFormKey(e.target.value)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-2 font-mono text-xs text-cyan-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] text-cyan-300">
                    MEMORY CONTENT & DETAILS
                  </label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Enter the detailed preference, instruction, or knowledge to remember..."
                    value={formContent}
                    onChange={(e) => setFormContent(e.target.value)}
                    className="w-full rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3 py-2 font-sans text-xs text-cyan-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-mono text-[11px] text-slate-300">
                      CATEGORY
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as Memory['category'])}
                      className="w-full rounded-lg border border-cyan-500/30 bg-black px-2.5 py-1.5 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                    >
                      {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[11px] text-slate-300">
                      PERMANENCE
                    </label>
                    <select
                      value={formPermanence}
                      onChange={(e) => setFormPermanence(e.target.value as Memory['permanence'])}
                      className="w-full rounded-lg border border-cyan-500/30 bg-black px-2.5 py-1.5 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                    >
                      <option value="permanent">Permanent Preference</option>
                      <option value="long_term">Long-Term (Current Phase)</option>
                      <option value="temporary">Temporary Context</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-mono text-[11px] text-slate-300">
                      IMPORTANCE LEVEL
                    </label>
                    <select
                      value={formImportance}
                      onChange={(e) => setFormImportance(e.target.value as Memory['importance'])}
                      className="w-full rounded-lg border border-cyan-500/30 bg-black px-2.5 py-1.5 font-mono text-xs text-cyan-200 focus:border-cyan-400 focus:outline-none"
                    >
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-mono text-[11px] text-slate-300">
                      TAGS (comma-separated)
                    </label>
                    <input
                      type="text"
                      placeholder="code, style, personal"
                      value={formTags}
                      onChange={(e) => setFormTags(e.target.value)}
                      className="w-full rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-2.5 py-1.5 font-mono text-xs text-cyan-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="isSensitiveToggle"
                    checked={formIsSensitive}
                    onChange={(e) => setFormIsSensitive(e.target.checked)}
                    className="size-4 rounded accent-amber-400"
                  />
                  <label
                    htmlFor="isSensitiveToggle"
                    className="cursor-pointer font-mono text-xs text-amber-300"
                  >
                    Flag as Sensitive / Private Information
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2.5 border-t border-cyan-500/20 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="rounded-lg border border-slate-700 px-3.5 py-1.5 font-mono text-xs text-slate-400 hover:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg border border-cyan-400 bg-cyan-500/30 px-4 py-1.5 font-mono text-xs font-semibold text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.3)] hover:bg-cyan-500/40"
                  >
                    {editingMemory ? 'Update Memory' : 'Commit Memory'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Delete Confirmation */}
        {deleteConfirmId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-red-500/40 bg-black/95 p-5 text-center shadow-[0_0_30px_rgba(239,68,68,0.25)]">
              <AlertTriangle className="mx-auto mb-2 size-8 text-red-400" />
              <h4 className="font-mono text-sm font-bold text-red-200">CONFIRM DELETION</h4>
              <p className="mt-1 font-sans text-xs text-slate-300">
                Sir, are you certain you wish to delete this memory record? This operation is
                permanent.
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(null)}
                  className="rounded-lg border border-slate-700 px-3 py-1 font-mono text-xs text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteMemory(deleteConfirmId)}
                  className="rounded-lg border border-red-500 bg-red-950/60 px-4 py-1 font-mono text-xs font-bold text-red-200 hover:bg-red-900/60"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Clear All Conversations Confirmation */}
        {clearConvConfirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-xl border border-red-500/40 bg-black/95 p-5 text-center shadow-[0_0_30px_rgba(239,68,68,0.25)]">
              <AlertTriangle className="mx-auto mb-2 size-8 text-red-400" />
              <h4 className="font-mono text-sm font-bold text-red-200">PURGE CONVERSATION VAULT</h4>
              <p className="mt-1 font-sans text-xs text-slate-300">
                This will permanently delete all session transcripts and historical messages across
                application restarts. Continue?
              </p>
              <div className="mt-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setClearConvConfirm(false)}
                  className="rounded-lg border border-slate-700 px-3 py-1 font-mono text-xs text-slate-400"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleClearAllConversations}
                  className="rounded-lg border border-red-500 bg-red-950/60 px-4 py-1 font-mono text-xs font-bold text-red-200 hover:bg-red-900/60"
                >
                  Purge All Sessions
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
