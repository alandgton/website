import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Download,
  FileJson,
  Globe,
  History,
  LayoutGrid,
  ListOrdered,
  Lock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  FLOATING_ISLAND_BASE_CLASS,
  HeaderDivider,
  MainBackLink,
} from '../../shared/FloatingHeader';
import { LiveRankedList } from '../../tiers/components/LiveRankedList';
import { TierLabelEditor } from '../../tiers/components/TierLabelEditor';
import {
  exportAssignmentsToJson,
  generateItemId,
  triggerTextDownload,
} from '../../tiers/core/csvJsonCodec';
import { exportTierBoardPng } from '../../tiers/core/exportPng';
import { DistributionControls, QuotaStrip } from '../../tiers/core/QuotaStrip';
import { TierBoard } from '../../tiers/core/TierBoard';
import {
  assignItemsToTiers,
  DISTRIBUTION_META,
  getMiddleInsertIndex,
  normalizeDistributionId,
} from '../../tiers/core/tierDistributions';
import { RankedItem, TierAssignment, TierConfig } from '../../tiers/core/types';
import {
  fetchCategoryRevisions,
  fetchTierLists,
  lockEditMode,
  saveTierListCategory,
  TierListApiError,
  unlockEditMode,
} from './api';
import { RevisionsModal } from './components/RevisionsModal';
import {
  TierListEditModal,
  TierListItemFormValues,
} from './components/TierListEditModal';
import { UnlockModal } from './components/UnlockModal';
import {
  DEFAULT_CATEGORY_CONFIGS,
  TIERLIST_CATEGORIES,
  TierListCategory,
  TierListCategoryData,
  TierListRevision,
} from './types';

type ShowcaseViewMode = 'board' | 'list';

const CATEGORY_TABS: Array<{
  id: TierListCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'cities', label: 'Cities', icon: MapPin },
  { id: 'countries', label: 'Countries', icon: Globe },
  { id: 'experiences', label: 'Experiences', icon: Sparkles },
];

function createEmptyStore(): Record<TierListCategory, TierListCategoryData> {
  return {
    cities: {
      category: 'cities',
      tierConfig: { ...DEFAULT_CATEGORY_CONFIGS.cities },
      items: [],
      version: 0,
      updatedAt: '',
    },
    countries: {
      category: 'countries',
      tierConfig: { ...DEFAULT_CATEGORY_CONFIGS.countries },
      items: [],
      version: 0,
      updatedAt: '',
    },
    experiences: {
      category: 'experiences',
      tierConfig: { ...DEFAULT_CATEGORY_CONFIGS.experiences },
      items: [],
      version: 0,
      updatedAt: '',
    },
  };
}

function cloneCategoryData(data: TierListCategoryData): TierListCategoryData {
  return {
    ...data,
    tierConfig: {
      ...data.tierConfig,
      distribution: normalizeDistributionId(data.tierConfig.distribution),
      ...(data.tierConfig.customLabels
        ? { customLabels: [...data.tierConfig.customLabels] }
        : {}),
    },
    items: data.items.map((item) => ({ ...item })),
  };
}

function cloneStore(
  store: Record<TierListCategory, TierListCategoryData>
): Record<TierListCategory, TierListCategoryData> {
  return {
    cities: cloneCategoryData(store.cities),
    countries: cloneCategoryData(store.countries),
    experiences: cloneCategoryData(store.experiences),
  };
}

function configsEqual(a: TierConfig, b: TierConfig): boolean {
  const labelsA = a.customLabels ?? [];
  const labelsB = b.customLabels ?? [];
  const sameLabels =
    labelsA.length === labelsB.length && labelsA.every((v, idx) => v === labelsB[idx]);
  return (
    a.tierCount === b.tierCount &&
    a.distribution === b.distribution &&
    Math.abs(a.spreadZ - b.spreadZ) < 0.001 &&
    Math.abs(a.pyramidRatio - b.pyramidRatio) < 0.001 &&
    sameLabels
  );
}

function categoriesEqual(a: TierListCategoryData, b: TierListCategoryData): boolean {
  if (!configsEqual(a.tierConfig, b.tierConfig)) return false;
  if (a.items.length !== b.items.length) return false;
  return JSON.stringify(a.items) === JSON.stringify(b.items);
}

function readInitialCategory(): TierListCategory {
  if (typeof window === 'undefined') return 'cities';
  const param = new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase();
  if (param === 'countries' || param === 'experiences' || param === 'cities') {
    return param;
  }
  return 'cities';
}

export const TierListPage: React.FC = () => {
  const [savedStore, setSavedStore] = useState<Record<TierListCategory, TierListCategoryData>>(
    createEmptyStore
  );
  const [draftStore, setDraftStore] = useState<Record<TierListCategory, TierListCategoryData>>(
    createEmptyStore
  );
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<TierListCategory>(readInitialCategory);
  const [viewMode, setViewMode] = useState<ShowcaseViewMode>('board');
  const [showCurveExplorer, setShowCurveExplorer] = useState<boolean>(false);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [inspectedEntry, setInspectedEntry] = useState<TierAssignment<RankedItem> | null>(null);

  // Auth & Inline Edit Mode state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isUnlockOpen, setIsUnlockOpen] = useState<boolean>(false);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Item CRUD modal state
  const [isItemModalOpen, setIsItemModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<RankedItem | null>(null);
  const [highlightItemId, setHighlightItemId] = useState<string | null>(null);

  // Save & Revision History state
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isRevisionsOpen, setIsRevisionsOpen] = useState<boolean>(false);
  const [revisions, setRevisions] = useState<TierListRevision[]>([]);
  const [isLoadingRevisions, setIsLoadingRevisions] = useState<boolean>(false);
  const [revisionsError, setRevisionsError] = useState<string | null>(null);

  // Per-category ephemeral curve preview state (used only when read-only)
  const [previewConfigs, setPreviewConfigs] = useState<Record<TierListCategory, TierConfig>>(
    () => ({
      cities: { ...DEFAULT_CATEGORY_CONFIGS.cities },
      countries: { ...DEFAULT_CATEGORY_CONFIGS.countries },
      experiences: { ...DEFAULT_CATEGORY_CONFIGS.experiences },
    })
  );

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

  const loadFromD1 = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchTierLists();
      const nextSaved = cloneStore(data.categories);
      setSavedStore(nextSaved);
      setDraftStore(cloneStore(data.categories));
      setPreviewConfigs({
        cities: { ...nextSaved.cities.tierConfig },
        countries: { ...nextSaved.countries.tierConfig },
        experiences: { ...nextSaved.experiences.tierConfig },
      });
      setIsAuthenticated(Boolean(data.authenticated));
      setSaveError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load tier lists.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFromD1();
  }, [loadFromD1]);

  const dirtyByCategory = useMemo(() => {
    return {
      cities: !categoriesEqual(draftStore.cities, savedStore.cities),
      countries: !categoriesEqual(draftStore.countries, savedStore.countries),
      experiences: !categoriesEqual(draftStore.experiences, savedStore.experiences),
    };
  }, [draftStore, savedStore]);

  const anyDirty =
    isEditMode &&
    TIERLIST_CATEGORIES.some((cat) => dirtyByCategory[cat]);

  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [anyDirty]);

  useEffect(() => {
    if (!inspectedEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedEntry(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedEntry]);

  const activeSaved = savedStore[activeCategory];
  const activeDraft = draftStore[activeCategory];
  const activeItems = isEditMode ? activeDraft.items : activeSaved.items;
  const activeConfig = isEditMode ? activeDraft.tierConfig : previewConfigs[activeCategory];
  const isModifiedPreviewCurve =
    !isEditMode && !configsEqual(activeConfig, activeSaved.tierConfig);
  const isActiveDirty = isEditMode && dirtyByCategory[activeCategory];

  const computed = useMemo(
    () => assignItemsToTiers(activeItems, activeConfig),
    [activeConfig, activeItems]
  );

  const activeCategoryLabel =
    CATEGORY_TABS.find((t) => t.id === activeCategory)?.label ?? activeCategory;

  const handleSelectCategory = (nextCat: TierListCategory) => {
    setActiveCategory(nextCat);
    setInspectedEntry(null);
    setHighlightItemId(null);
    setSaveError(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (nextCat === 'cities') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', nextCat);
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const handleUpdateConfig = (next: TierConfig) => {
    if (isEditMode) {
      setDraftStore((prev) => ({
        ...prev,
        [activeCategory]: {
          ...prev[activeCategory],
          tierConfig: next,
        },
      }));
      return;
    }
    setPreviewConfigs((prev) => ({
      ...prev,
      [activeCategory]: next,
    }));
  };

  const handleResetPreviewCurve = () => {
    setPreviewConfigs((prev) => ({
      ...prev,
      [activeCategory]: { ...activeSaved.tierConfig },
    }));
  };

  const handleOpenEditTrigger = () => {
    if (isEditMode) {
      setIsEditMode(false);
      return;
    }
    if (isAuthenticated) {
      setDraftStore(cloneStore(savedStore));
      setIsEditMode(true);
      setViewMode('list');
      return;
    }
    setUnlockError(null);
    setIsUnlockOpen(true);
  };

  const handleUnlockSubmit = async (passphrase: string) => {
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      await unlockEditMode(passphrase);
      setIsAuthenticated(true);
      setIsUnlockOpen(false);
      // Re-fetch uncached latest state right after unlocking
      const latest = await fetchTierLists();
      const nextSaved = cloneStore(latest.categories);
      setSavedStore(nextSaved);
      setDraftStore(cloneStore(latest.categories));
      setPreviewConfigs({
        cities: { ...nextSaved.cities.tierConfig },
        countries: { ...nextSaved.countries.tierConfig },
        experiences: { ...nextSaved.experiences.tierConfig },
      });
      setIsEditMode(true);
      setViewMode('list');
      showToast('Edit Mode unlocked');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Failed to unlock.');
    } finally {
      setIsUnlocking(false);
    }
  };

  const handleLock = async () => {
    try {
      await lockEditMode();
    } catch {
      // Clear local edit mode regardless of network failure
    }
    setIsAuthenticated(false);
    setIsEditMode(false);
    setDraftStore(cloneStore(savedStore));
    setHighlightItemId(null);
    setSaveError(null);
    showToast('Edit Mode locked');
  };

  const scrollToItemId = (id: string) => {
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-item-id="${CSS.escape(id)}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleSaveItemForm = (values: TierListItemFormValues) => {
    if (editingItem) {
      setDraftStore((prev) => ({
        ...prev,
        [activeCategory]: {
          ...prev[activeCategory],
          items: prev[activeCategory].items.map((item) =>
            item.id === editingItem.id
              ? {
                  ...item,
                  title: values.title,
                  details: values.details,
                  flag: values.flag,
                  tag: values.tag,
                  subtitle: values.tag || values.city || values.country || undefined,
                  city: values.city,
                  country: values.country,
                  date: values.date,
                  image: values.image,
                }
              : item
          ),
        },
      }));
      setEditingItem(null);
      setIsItemModalOpen(false);
      setHighlightItemId(null);
      showToast(`Updated "${values.title}" (unsaved)`);
      return;
    }

    const newItem: RankedItem = {
      id: generateItemId(),
      title: values.title,
      createdAt: Date.now(),
      ...(values.details ? { details: values.details } : {}),
      ...(values.flag ? { flag: values.flag } : {}),
      ...(values.tag ? { tag: values.tag, subtitle: values.tag } : {}),
      ...(values.city ? { city: values.city } : {}),
      ...(values.country ? { country: values.country } : {}),
      ...(values.date ? { date: values.date } : {}),
      ...(values.image ? { image: values.image } : {}),
    };

    const insertIdx = getMiddleInsertIndex(activeDraft.items.length);
    setDraftStore((prev) => {
      const current = prev[activeCategory].items;
      const next = [...current];
      next.splice(getMiddleInsertIndex(current.length), 0, newItem);
      return {
        ...prev,
        [activeCategory]: {
          ...prev[activeCategory],
          items: next,
        },
      };
    });
    setHighlightItemId(newItem.id);
    setIsItemModalOpen(false);
    showToast(`Added "${newItem.title}" at median rank #${insertIdx + 1} (unsaved)`);
    scrollToItemId(newItem.id);
  };

  const handleMoveItem = useCallback(
    (fromIndex: number, toIndex: number) => {
      setDraftStore((prev) => {
        const list = prev[activeCategory].items;
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= list.length ||
          toIndex >= list.length
        ) {
          return prev;
        }
        const next = [...list];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return {
          ...prev,
          [activeCategory]: {
            ...prev[activeCategory],
            items: next,
          },
        };
      });
      setHighlightItemId(null);
    },
    [activeCategory]
  );

  const handleDeleteItem = useCallback(
    (itemId: string) => {
      setDraftStore((prev) => ({
        ...prev,
        [activeCategory]: {
          ...prev[activeCategory],
          items: prev[activeCategory].items.filter((item) => item.id !== itemId),
        },
      }));
      setHighlightItemId(null);
    },
    [activeCategory]
  );

  const handleDiscardCategory = () => {
    setDraftStore((prev) => ({
      ...prev,
      [activeCategory]: cloneCategoryData(savedStore[activeCategory]),
    }));
    setHighlightItemId(null);
    setSaveError(null);
    showToast(`Discarded unsaved ${activeCategoryLabel} changes`);
  };

  const handlePersistCategory = async () => {
    if (isSaving || !isActiveDirty) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await saveTierListCategory({
        category: activeCategory,
        expectedVersion: savedStore[activeCategory].version,
        tierConfig: activeDraft.tierConfig,
        items: activeDraft.items,
      });

      const committed: TierListCategoryData = {
        category: activeCategory,
        tierConfig: {
          ...activeDraft.tierConfig,
          ...(activeDraft.tierConfig.customLabels
            ? { customLabels: [...activeDraft.tierConfig.customLabels] }
            : {}),
        },
        items: activeDraft.items.map((item) => ({ ...item })),
        version: res.version,
        updatedAt: res.updatedAt,
      };

      setSavedStore((prev) => ({ ...prev, [activeCategory]: committed }));
      setDraftStore((prev) => ({ ...prev, [activeCategory]: cloneCategoryData(committed) }));
      setPreviewConfigs((prev) => ({ ...prev, [activeCategory]: { ...committed.tierConfig } }));
      setHighlightItemId(null);
      showToast(`Saved ${activeCategoryLabel} to D1 (v${res.version})`);
    } catch (err) {
      if (err instanceof TierListApiError && err.status === 401) {
        setIsAuthenticated(false);
        setUnlockError('Session expired. Unlock again to save your draft.');
        setIsUnlockOpen(true);
      } else {
        setSaveError(err instanceof Error ? err.message : 'Failed to save changes.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenRevisions = async () => {
    setIsRevisionsOpen(true);
    setIsLoadingRevisions(true);
    setRevisionsError(null);
    try {
      const list = await fetchCategoryRevisions(activeCategory);
      setRevisions(list);
    } catch (err) {
      setRevisionsError(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      setIsLoadingRevisions(false);
    }
  };

  const handleRestoreRevision = (rev: TierListRevision) => {
    setDraftStore((prev) => ({
      ...prev,
      [activeCategory]: {
        ...prev[activeCategory],
        tierConfig: {
          ...rev.tierConfig,
          distribution: normalizeDistributionId(rev.tierConfig.distribution),
        },
        items: rev.items.map((item) => ({ ...item })),
      },
    }));
    setIsRevisionsOpen(false);
    showToast(`Loaded v${rev.version} into draft — click Save Changes to publish`);
  };

  const handleDownloadJsonBackup = () => {
    const content = exportAssignmentsToJson(computed.assignments, activeConfig);
    triggerTextDownload(
      content,
      `garden-leave-${activeCategory}-v${activeSaved.version || 0}.json`,
      'application/json;charset=utf-8'
    );
    showToast(`Downloaded ${activeCategoryLabel} JSON backup`);
  };

  const handleExportPng = async () => {
    if (isExportingPng || computed.total === 0) return;
    setIsExportingPng(true);
    try {
      const distLabel = (DISTRIBUTION_META[activeConfig.distribution] ?? DISTRIBUTION_META.normal).label;
      await exportTierBoardPng({
        title: `Garden Leave · ${activeCategoryLabel} Tier List`,
        subtitle: `${computed.total} ranked · ${distLabel} curve (${activeConfig.tierCount} tiers)`,
        filename: `garden-leave-${activeCategory}-tierlist.png`,
        buckets: computed.buckets,
        showMeta: activeCategory === 'experiences',
      });
    } finally {
      setIsExportingPng(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-slate-100 flex flex-col">
      {/* Sticky Centered Floating Island Header */}
      <header className="pointer-events-none sticky top-0 z-20 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4">
        <div
          className={`${FLOATING_ISLAND_BASE_CLASS} w-full max-w-[390px] sm:w-auto sm:max-w-none flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4`}
        >
          {/* Row 1 (Mobile 3-col / Desktop Single Row) */}
          <div className="w-full flex items-center justify-between sm:justify-center sm:w-auto gap-2 min-w-0">
            <div className="flex items-center gap-2 shrink-0">
              <MainBackLink className="hidden sm:flex" gapClassName="gap-1.5" />
              <HeaderDivider />
              <a
                href="/gardenleave/"
                title="Back to Garden Leave"
                className="shrink-0 inline-flex items-center gap-1 text-slate-300 hover:text-sky-300 font-semibold transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Garden Leave</span>
              </a>
            </div>

            <HeaderDivider />

            <h1 className="flex items-center gap-1.5 font-bold tracking-tight text-white whitespace-nowrap shrink-0">
              <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>Tier List</span>
            </h1>

            <a
              href="/tiers/"
              title="Open interactive stack-ranker & CSV/JSON tool"
              className="sm:hidden shrink-0 inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:text-sky-300 hover:border-sky-500/40 transition whitespace-nowrap"
            >
              <Compass className="h-3 w-3 text-sky-400" aria-hidden="true" />
              <span>Ranker</span>
            </a>
          </div>

          <HeaderDivider />

          <a
            href="/tiers/"
            title="Open interactive stack-ranker & CSV/JSON tool"
            className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs font-medium text-slate-200 hover:text-sky-300 hover:border-sky-500/40 transition"
          >
            <Compass className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>Ranker Tool</span>
          </a>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full max-w-5xl mx-auto px-3 sm:px-6 pt-5 pb-14 space-y-4 flex-1">
        {/* Toast Banner */}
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

        {/* Top Control Row: Category Tabs + Board/List Toggle + Curve Explorer, PNG & Edit */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Category Tabs */}
          <div
            role="tablist"
            aria-label="Tier list categories"
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {CATEGORY_TABS.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeCategory === tab.id;
              const count = isEditMode
                ? draftStore[tab.id].items.length
                : savedStore[tab.id].items.length;
              const tabDirty = isEditMode && dirtyByCategory[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectCategory(tab.id)}
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition ${
                    isSelected
                      ? 'bg-sky-500/20 text-sky-200 border-sky-500/45 shadow-sm'
                      : 'bg-slate-900/80 text-slate-400 border-slate-800/90 hover:text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span className="font-mono text-[11px] opacity-75 tabular-nums">{count}</span>
                  {tabDirty && (
                    <span
                      title="Unsaved changes"
                      className="h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Display mode"
              className="inline-flex items-center rounded-xl border border-slate-800/90 bg-slate-900/85 p-1 text-xs"
            >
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
                <span>Ranked List</span>
              </button>
            </div>

            <button
              type="button"
              aria-expanded={showCurveExplorer}
              onClick={() => setShowCurveExplorer((open) => !open)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                showCurveExplorer || isModifiedPreviewCurve
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800/90 bg-slate-900/85 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isEditMode ? 'Curve' : 'Explore Curves'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPng}
              disabled={isExportingPng || computed.total === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/85 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isExportingPng ? 'Exporting…' : 'PNG'}</span>
            </button>

            <button
              type="button"
              data-testid="edit-mode-toggle"
              aria-pressed={isEditMode}
              title={isEditMode ? 'Exit Edit Mode' : 'Unlock Edit Mode'}
              onClick={handleOpenEditTrigger}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                isEditMode
                  ? 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/20'
                  : 'border-slate-800/90 bg-slate-900/85 text-slate-400 hover:text-slate-100 hover:bg-slate-800'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isEditMode ? 'Editing' : 'Edit'}</span>
            </button>
          </div>
        </section>

        {/* Inline Edit Mode Action Bar */}
        {isEditMode && (
          <section
            data-testid="edit-mode-toolbar"
            className="rounded-2xl border border-sky-500/35 bg-sky-950/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-3 py-1.5 transition"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Item</span>
              </button>

              <button
                type="button"
                disabled={!isActiveDirty || isSaving}
                onClick={handlePersistCategory}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3 py-1.5 transition disabled:opacity-40"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
              </button>

              {isActiveDirty && (
                <button
                  type="button"
                  onClick={handleDiscardCategory}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-slate-300 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discard</span>
                </button>
              )}

              <span className="font-mono text-[11px] text-slate-400">
                v{activeSaved.version || 0}
                {isActiveDirty ? ' · unsaved changes' : ' · synced'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={handleOpenRevisions}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-slate-300 transition"
              >
                <History className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                <span>History</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-slate-300 transition"
              >
                <FileJson className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-900/80 hover:border-rose-500/40 hover:text-rose-200 px-2.5 py-1.5 text-slate-300 transition"
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lock</span>
              </button>
            </div>
          </section>
        )}

        {/* Save Conflict / Error Banner */}
        {saveError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/45 bg-rose-950/60 px-3.5 py-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
              <span>{saveError}</span>
            </span>
            <button
              type="button"
              onClick={loadFromD1}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-900/60 px-2.5 py-1 font-medium text-rose-100 hover:bg-rose-900 transition"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Reload Latest</span>
            </button>
          </div>
        )}

        {/* Quota Summary Bar + Curve Controls */}
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3.5 space-y-3 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-400">
              <span className="font-mono text-slate-200 font-semibold">
                {(DISTRIBUTION_META[activeConfig.distribution] ?? DISTRIBUTION_META.normal).label}
              </span>
              <span>·</span>
              <span className="font-mono">{activeConfig.tierCount} tiers</span>
              <span>·</span>
              <span className="font-mono">{computed.total} ranked</span>
              {isModifiedPreviewCurve && (
                <span className="rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 text-[11px] text-amber-200 font-mono">
                  Previewing custom curve
                </span>
              )}
            </div>

            {isModifiedPreviewCurve && (
              <button
                type="button"
                onClick={handleResetPreviewCurve}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-xs font-medium text-slate-200 hover:text-sky-300 transition"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Reset to Default</span>
              </button>
            )}
          </div>

          {showCurveExplorer && (
            <div
              data-testid="curve-explorer-panel"
              className="pt-2 border-t border-slate-800/80"
            >
              <DistributionControls
                config={activeConfig}
                onChange={handleUpdateConfig}
                showCurveGuide={!isEditMode}
                extraActions={
                  isEditMode ? (
                    <TierLabelEditor
                      tierCount={activeConfig.tierCount}
                      customLabels={activeConfig.customLabels}
                      onChangeLabels={(customLabels) =>
                        handleUpdateConfig({ ...activeConfig, customLabels })
                      }
                    />
                  ) : undefined
                }
              />
            </div>
          )}

          <QuotaStrip buckets={computed.buckets} total={computed.total} />
        </section>

        {/* Main Content: Loading / Error / Empty / Board / List */}
        {isLoading ? (
          <div
            data-testid="tierlist-loading"
            className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-6 space-y-3 animate-pulse"
          >
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 rounded-xl bg-slate-800/60" />
            ))}
          </div>
        ) : loadError ? (
          <div
            role="alert"
            data-testid="tierlist-load-error"
            className="rounded-2xl border border-rose-500/35 bg-rose-950/35 p-6 text-center space-y-3"
          >
            <p className="text-sm font-semibold text-rose-200">Could not load tier lists</p>
            <p className="text-xs text-rose-200/80 max-w-md mx-auto">{loadError}</p>
            <button
              type="button"
              onClick={loadFromD1}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-100 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : computed.total === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-200">
              No {activeCategoryLabel.toLowerCase()} ranked yet
            </p>
            <p className="text-xs text-slate-400">
              {isEditMode
                ? 'Click Add Item above to create your first entry.'
                : 'Unlock Edit Mode to add and rank items.'}
            </p>
            {isEditMode && (
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-3.5 py-2 text-xs transition"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add First Item</span>
              </button>
            )}
          </div>
        ) : viewMode === 'board' ? (
          <TierBoard
            buckets={computed.buckets}
            interactive={isEditMode}
            showMeta={activeCategory === 'experiences'}
            highlightItemId={isEditMode ? highlightItemId : null}
            onMoveItem={isEditMode ? handleMoveItem : undefined}
            onEditItem={
              isEditMode
                ? (item) => {
                    setEditingItem(item);
                    setIsItemModalOpen(true);
                  }
                : undefined
            }
            onSelectItem={(entry) => setInspectedEntry(entry)}
          />
        ) : isEditMode ? (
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
          <div data-testid="showcase-ranked-list" className="space-y-1.5">
            {computed.assignments.map((entry, idx) => {
              const prevTier = idx > 0 ? computed.assignments[idx - 1].tierLabel : null;
              const showDivider = entry.tierLabel !== prevTier;
              const { item } = entry;
              const metaParts = [
                item.city && item.city !== item.title ? item.city : null,
                item.country && item.country !== item.title ? item.country : null,
                item.date,
                item.subtitle && item.subtitle !== item.date && item.subtitle !== item.tag
                  ? item.subtitle
                  : null,
              ].filter(Boolean);

              return (
                <React.Fragment key={item.id}>
                  {showDivider && (
                    <div className="flex items-center gap-2.5 pt-2.5 pb-1 px-1">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-bold ${entry.style.railBg} ${entry.style.railText}`}
                      >
                        Tier {entry.tierLabel}
                      </span>
                      <span className="flex-1 h-px bg-slate-800/90" aria-hidden="true" />
                    </div>
                  )}

                  <div
                    data-testid="showcase-list-row"
                    data-tier={entry.tierLabel}
                    className="rounded-xl border border-slate-800/90 bg-slate-900/80 px-3 py-2.5 flex items-center gap-3 hover:border-slate-700 transition"
                  >
                    <div
                      className={`h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${entry.style.railBg} ${entry.style.railText}`}
                    >
                      {entry.tierLabel}
                    </div>
                    <span className="font-mono text-xs text-slate-400 w-7 text-right tabular-nums shrink-0">
                      #{entry.rank}
                    </span>

                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        loading="lazy"
                        className="h-10 w-10 rounded-lg object-cover border border-slate-800 shrink-0"
                      />
                    ) : item.flag ? (
                      <span
                        className="h-9 w-9 rounded-lg border border-slate-800 bg-slate-950/90 flex items-center justify-center text-lg shrink-0 select-none"
                        aria-hidden="true"
                      >
                        {item.flag}
                      </span>
                    ) : null}

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-slate-100 truncate">
                          {item.title}
                        </span>
                        {item.tag && (
                          <span className="rounded-md border border-slate-700/80 bg-slate-800/70 px-1.5 py-0.5 text-[11px] font-mono text-slate-300">
                            {item.tag}
                          </span>
                        )}
                      </div>
                      {metaParts.length > 0 && (
                        <div className="text-xs font-mono text-slate-400 truncate mt-0.5">
                          {metaParts.join(' · ')}
                        </div>
                      )}
                      {item.details && (
                        <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
                          {item.details}
                        </p>
                      )}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </main>

      {/* Lightweight Card Inspection Modal */}
      {inspectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspectedEntry.item.title}
          onClick={() => setInspectedEntry(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`h-9 w-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${inspectedEntry.style.railBg} ${inspectedEntry.style.railText}`}
                >
                  {inspectedEntry.tierLabel}
                </span>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate flex items-center gap-1.5">
                    {inspectedEntry.item.flag && (
                      <span aria-hidden="true">{inspectedEntry.item.flag}</span>
                    )}
                    <span className="truncate">{inspectedEntry.item.title}</span>
                  </h3>
                  <p className="text-xs font-mono text-slate-400">
                    Rank #{inspectedEntry.rank} of {computed.total}
                    {inspectedEntry.item.date ? ` · ${inspectedEntry.item.date}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setInspectedEntry(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {inspectedEntry.item.image && (
              <img
                src={inspectedEntry.item.image}
                alt={inspectedEntry.item.title}
                className="w-full aspect-[16/10] object-cover rounded-xl border border-slate-800 bg-slate-950"
              />
            )}

            <div className="space-y-1.5 text-xs">
              {(inspectedEntry.item.city || inspectedEntry.item.country) && (
                <div className="font-mono text-slate-400">
                  {[inspectedEntry.item.city, inspectedEntry.item.country]
                    .filter((v, i, arr) => v && arr.indexOf(v) === i)
                    .join(', ')}
                  {inspectedEntry.item.subtitle &&
                  inspectedEntry.item.subtitle !== inspectedEntry.item.city &&
                  inspectedEntry.item.subtitle !== inspectedEntry.item.country
                    ? ` · ${inspectedEntry.item.subtitle}`
                    : ''}
                </div>
              )}
              {inspectedEntry.item.details && (
                <p className="text-sm text-slate-200 leading-relaxed">
                  {inspectedEntry.item.details}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unlock Edit Mode Passphrase Modal */}
      <UnlockModal
        isOpen={isUnlockOpen}
        isSubmitting={isUnlocking}
        error={unlockError}
        onClose={() => setIsUnlockOpen(false)}
        onSubmit={handleUnlockSubmit}
      />

      {/* Add / Edit Item Modal (URL/Emoji only — Option 3A) */}
      <TierListEditModal
        isOpen={isItemModalOpen}
        category={activeCategory}
        editingItem={editingItem}
        currentListLength={activeDraft.items.length}
        onClose={() => {
          setIsItemModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItemForm}
      />

      {/* D1 Revision History Modal */}
      <RevisionsModal
        isOpen={isRevisionsOpen}
        categoryLabel={activeCategoryLabel}
        revisions={revisions}
        isLoading={isLoadingRevisions}
        error={revisionsError}
        onClose={() => setIsRevisionsOpen(false)}
        onRestore={handleRestoreRevision}
      />
    </div>
  );
};
