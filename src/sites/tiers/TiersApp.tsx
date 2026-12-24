import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  ListOrdered,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BulkInsertMode, BulkUploadModal } from './components/BulkUploadModal';
import { ItemFormValues, ItemModal } from './components/ItemModal';
import { LiveRankedList } from './components/LiveRankedList';
import { TierLabelEditor } from './components/TierLabelEditor';
import {
  exportAssignmentsToCsv,
  exportAssignmentsToJson,
  generateItemId,
  triggerTextDownload,
} from './core/csvJsonCodec';
import { exportTierBoardPng } from './core/exportPng';
import { DistributionControls, QuotaStrip } from './core/QuotaStrip';
import { TierBoard } from './core/TierBoard';
import {
  assignItemsToTiers,
  DEFAULT_TIER_CONFIG,
  DISTRIBUTION_META,
  getMiddleInsertIndex,
} from './core/tierDistributions';
import { RankedItem, TierConfig } from './core/types';
import { createGardenLeavePreset, createSampleItems } from './utils/sampleData';
import {
  clearTierSession,
  loadTierSession,
  saveTierSession,
} from './utils/sessionStorage';

export const TiersApp: React.FC = () => {
  const [items, setItems] = useState<RankedItem[]>([]);
  const [config, setConfig] = useState<TierConfig>({ ...DEFAULT_TIER_CONFIG });
  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [isHydrated, setIsHydrated] = useState(false);

  const [highlightItemId, setHighlightItemId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);

  // Modals
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RankedItem | null>(null);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  // Hydrate draft from IndexedDB / sessionStorage on mount
  useEffect(() => {
    let active = true;
    loadTierSession().then((saved) => {
      if (!active) return;
      if (saved) {
        setItems(saved.items);
        setConfig(saved.config);
        setViewMode(saved.viewMode);
      }
      setIsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist changes to IndexedDB for accidental mobile refresh safety
  useEffect(() => {
    if (!isHydrated) return;
    saveTierSession({
      items,
      config,
      viewMode,
      updatedAt: Date.now(),
    });
  }, [config, isHydrated, items, viewMode]);

  useEffect(() => {
    if (!isExportMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsExportMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isExportMenuOpen]);

  const computed = useMemo(
    () => assignItemsToTiers(items, config),
    [config, items]
  );

  const scrollToItemId = (id: string) => {
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-item-id="${id}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  // Single-item Add (Middle Insertion: Math.floor(N / 2)) or Edit (in-place)
  const handleSaveItem = (values: ItemFormValues) => {
    if (editingItem) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === editingItem.id
            ? {
                ...item,
                title: values.title,
                details: values.details,
                image: values.image,
                date: values.date,
                city: values.city,
                country: values.country,
              }
            : item
        )
      );
      setHighlightItemId(null);
      setEditingItem(null);
      setIsItemModalOpen(false);
      showToast(`Updated "${values.title}"`);
      return;
    }

    const newItem: RankedItem = {
      id: generateItemId(),
      title: values.title,
      details: values.details,
      image: values.image,
      date: values.date,
      city: values.city,
      country: values.country,
      createdAt: Date.now(),
    };

    const insertIdx = getMiddleInsertIndex(items.length);
    setItems((prev) => {
      const next = [...prev];
      next.splice(getMiddleInsertIndex(prev.length), 0, newItem);
      return next;
    });
    setHighlightItemId(newItem.id);
    setIsItemModalOpen(false);
    showToast(`Added "${newItem.title}" at median rank #${insertIdx + 1}`);
    scrollToItemId(newItem.id);
  };

  const handleBulkImport = (
    imported: RankedItem[],
    mode: BulkInsertMode,
    skippedCount: number
  ) => {
    setItems((prev) => {
      if (prev.length === 0 || mode === 'replace') {
        return imported;
      }
      if (mode === 'bottom') {
        return [...prev, ...imported];
      }
      const next = [...prev];
      next.splice(getMiddleInsertIndex(prev.length), 0, ...imported);
      return next;
    });
    setHighlightItemId(imported[0]?.id ?? null);

    const skippedSuffix =
      skippedCount > 0
        ? ` (${skippedCount} ${skippedCount === 1 ? 'row' : 'rows'} skipped: missing title)`
        : '';
    showToast(
      `Imported ${imported.length} ${imported.length === 1 ? 'item' : 'items'}${skippedSuffix}`
    );
  };

  const handleMoveItem = useCallback((fromIndex: number, toIndex: number) => {
    setItems((prev) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= prev.length ||
        toIndex >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setHighlightItemId(null);
  }, []);

  const handleDeleteItem = useCallback((itemId: string) => {
    setItems((prev) => prev.filter((item) => item.id !== itemId));
    setHighlightItemId(null);
  }, []);

  const handleResetSession = async () => {
    setItems([]);
    setConfig({ ...DEFAULT_TIER_CONFIG });
    setViewMode('list');
    setHighlightItemId(null);
    await clearTierSession();
    showToast('Session cleared');
  };

  const handleLoadSamples = () => {
    const sample = createSampleItems();
    setItems(sample);
    setHighlightItemId(null);
    showToast(`Loaded ${sample.length} sample items`);
  };

  const handleLoadGardenLeavePreset = (category: 'cities' | 'countries') => {
    const preset = createGardenLeavePreset(category);
    setItems(preset);
    setHighlightItemId(null);
    showToast(`Loaded ${preset.length} Garden Leave ${category}`);
  };

  const handleExportJson = () => {
    setIsExportMenuOpen(false);
    const content = exportAssignmentsToJson(computed.assignments, config);
    triggerTextDownload(content, 'tierlist-session.json', 'application/json;charset=utf-8');
    showToast('Exported JSON session');
  };

  const handleExportCsv = () => {
    setIsExportMenuOpen(false);
    const content = exportAssignmentsToCsv(computed.assignments);
    triggerTextDownload(content, 'tierlist-session.csv', 'text/csv;charset=utf-8');
    showToast('Exported CSV session');
  };

  const handleCopyRankedIds = async () => {
    setIsExportMenuOpen(false);
    const entries = computed.assignments.map((a) => ({
      id: a.item.sourceId || a.item.title,
      ...(a.item.details ? { description: a.item.details } : {}),
    }));
    const snippet = JSON.stringify(entries, null, 2);
    try {
      await navigator.clipboard.writeText(snippet);
      showToast('Copied ranked items for tierlist.config.ts');
    } catch {
      triggerTextDownload(snippet, 'ranked-items.json', 'application/json;charset=utf-8');
      showToast('Downloaded ranked items JSON');
    }
  };

  const handleExportPng = async () => {
    setIsExportMenuOpen(false);
    if (isExportingPng || computed.total === 0) return;
    setIsExportingPng(true);
    try {
      const distLabel = DISTRIBUTION_META[config.distribution].label;
      await exportTierBoardPng({
        title: 'Statistical Tier List',
        subtitle: `${computed.total} ranked · ${distLabel} (${config.tierCount} tiers)`,
        filename: 'tierlist-board.png',
        buckets: computed.buckets,
      });
      showToast('Downloaded 2× PNG tier board');
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col">
      {/* Standalone Unlisted Tool Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/85 bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-7 w-7 rounded-lg bg-sky-500/15 border border-sky-500/35 flex items-center justify-center text-sky-400 shrink-0">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
              Tier List Ranker
            </h1>
            <span
              data-testid="item-count-badge"
              className="rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-xs font-mono text-slate-300 tabular-nums shrink-0"
            >
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingItem(null);
                setIsItemModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-2.5 sm:px-3 py-1.5 text-xs transition"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Item</span>
            </button>

            <button
              type="button"
              onClick={() => setIsBulkModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-700/90 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium px-2.5 py-1.5 text-xs transition"
            >
              <Upload className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              <span>Bulk Upload</span>
            </button>

            {/* Export Menu */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                disabled={items.length === 0}
                aria-expanded={isExportMenuOpen}
                onClick={() => setIsExportMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700/90 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium px-2.5 py-1.5 text-xs transition disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Export</span>
                <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
              </button>

              {isExportMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-800 bg-slate-900/95 p-1 shadow-2xl backdrop-blur-md z-50 text-xs space-y-0.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-slate-800 transition"
                  >
                    <FileJson className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-slate-800 transition"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-200 hover:bg-slate-800 transition"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span>Export Tier Board PNG (2×)</span>
                  </button>
                  <div className="my-1 h-px bg-slate-800" />
                  <button
                    type="button"
                    onClick={handleCopyRankedIds}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-slate-300 hover:bg-slate-800 transition"
                  >
                    <Check className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>Copy Ranked Items (Config)</span>
                  </button>
                </div>
              )}
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={handleResetSession}
                title="Reset Session"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-rose-500/40 hover:text-rose-300 text-slate-400 px-2.5 py-1.5 text-xs transition"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Reset</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-16 space-y-4 flex-1">
        {/* Status Toast Banner */}
        {toastMessage && (
          <div
            role="status"
            data-testid="status-toast"
            className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-200 font-medium flex items-center justify-between gap-2"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="text-sky-300 hover:text-white text-xs"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Statistical Distribution Controls + Live Quota Strip + View Toggle */}
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3.5 sm:p-4 space-y-3 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/80">
            {/* Option A Default: Live List <-> Tier Board */}
            <div
              role="group"
              aria-label="Ranking view mode"
              className="inline-flex items-center rounded-xl border border-slate-800 bg-slate-950 p-1 text-xs"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  viewMode === 'list'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Live List</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition ${
                  viewMode === 'board'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tier Board</span>
              </button>
            </div>

            <span className="text-xs text-slate-400 hidden md:inline">
              Drag <span className="font-mono text-slate-300">⋮⋮</span> to rank #1–#{Math.max(1, items.length)} · Tiers compute dynamically
            </span>
          </div>

          <DistributionControls
            config={config}
            onChange={setConfig}
            extraActions={
              <TierLabelEditor
                tierCount={config.tierCount}
                customLabels={config.customLabels}
                onChangeLabels={(customLabels) => setConfig((prev) => ({ ...prev, customLabels }))}
              />
            }
          />

          <QuotaStrip buckets={computed.buckets} total={computed.total} />
        </section>

        {/* Empty State or Active View */}
        {items.length === 0 ? (
          <section
            data-testid="empty-state"
            className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-5 py-10 text-center space-y-5"
          >
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-base font-bold text-white">Start Ranking Anything</h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                Add items one by one (each new item inserts at the median so you can drag it up or
                down), bulk upload a CSV/JSON file, or load a preset dataset. Everything stays
                100% local in your browser.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-4 py-2 text-xs transition"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Item</span>
              </button>

              <button
                type="button"
                onClick={() => setIsBulkModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium px-3.5 py-2 text-xs transition"
              >
                <Upload className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>Bulk Upload (JSON/CSV)</span>
              </button>

              <button
                type="button"
                onClick={handleLoadSamples}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium px-3.5 py-2 text-xs transition"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                <span>Load Sample Items</span>
              </button>
            </div>

            <div className="pt-3 border-t border-slate-800/70 flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="text-slate-500">Or seed from Garden Leave:</span>
              <button
                type="button"
                onClick={() => handleLoadGardenLeavePreset('cities')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 hover:bg-slate-800 px-2.5 py-1 text-slate-300 transition"
              >
                <MapPin className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Visited Cities</span>
              </button>
              <button
                type="button"
                onClick={() => handleLoadGardenLeavePreset('countries')}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950/70 hover:bg-slate-800 px-2.5 py-1 text-slate-300 transition"
              >
                <Globe className="h-3 w-3 text-sky-400" aria-hidden="true" />
                <span>Visited Countries</span>
              </button>
            </div>
          </section>
        ) : viewMode === 'list' ? (
          <LiveRankedList
            assignments={computed.assignments}
            highlightItemId={highlightItemId}
            onMoveItem={handleMoveItem}
            onEditItem={(item) => {
              setEditingItem(item);
              setIsItemModalOpen(true);
            }}
            onDeleteItem={handleDeleteItem}
          />
        ) : (
          <TierBoard
            buckets={computed.buckets}
            interactive
            highlightItemId={highlightItemId}
            onMoveItem={handleMoveItem}
            onEditItem={(item) => {
              setEditingItem(item);
              setIsItemModalOpen(true);
            }}
          />
        )}
      </main>

      {/* Modals */}
      <ItemModal
        isOpen={isItemModalOpen}
        editingItem={editingItem}
        currentListLength={items.length}
        onClose={() => {
          setIsItemModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
      />

      <BulkUploadModal
        isOpen={isBulkModalOpen}
        currentListLength={items.length}
        onClose={() => setIsBulkModalOpen(false)}
        onImport={handleBulkImport}
      />
    </div>
  );
};
