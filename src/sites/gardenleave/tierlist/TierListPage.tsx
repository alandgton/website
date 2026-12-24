import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  FileJson,
  Globe,
  History,
  LayoutGrid,
  ListOrdered,
  Lock,
  MapPin,
  MoreHorizontal,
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
import { RankedItem, TierConfig } from '../../tiers/core/types';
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

function itemsEqual(a: RankedItem[], b: RankedItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    if (
      x.id !== y.id ||
      x.title !== y.title ||
      (x.details ?? '') !== (y.details ?? '') ||
      (x.image ?? '') !== (y.image ?? '') ||
      (x.date ?? '') !== (y.date ?? '') ||
      (x.city ?? '') !== (y.city ?? '') ||
      (x.country ?? '') !== (y.country ?? '') ||
      (x.flag ?? '') !== (y.flag ?? '') ||
      (x.tag ?? '') !== (y.tag ?? '') ||
      (x.subtitle ?? '') !== (y.subtitle ?? '')
    ) {
      return false;
    }
  }
  return true;
}

function categoriesEqual(a: TierListCategoryData, b: TierListCategoryData): boolean {
  if (!configsEqual(a.tierConfig, b.tierConfig)) return false;
  return itemsEqual(a.items, b.items);
}

function cloneTierConfig(cfg: TierConfig): TierConfig {
  return {
    ...cfg,
    distribution: normalizeDistributionId(cfg.distribution),
    ...(cfg.customLabels ? { customLabels: [...cfg.customLabels] } : {}),
  };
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
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [isMobileEditMenuOpen, setIsMobileEditMenuOpen] = useState<boolean>(false);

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
  const [toast, setToast] = useState<{
    message: string;
    action?: { label: string; onClick: () => void };
  } | null>(null);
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
  const mobileEditMenuRef = useRef<HTMLDivElement>(null);
  const revisionsReqSeqRef = useRef<number>(0);

  const showToast = useCallback(
    (message: string, action?: { label: string; onClick: () => void }) => {
      setToast({ message, action });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, action ? 5000 : 3600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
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

  const anyDirty = TIERLIST_CATEGORIES.some((cat) => dirtyByCategory[cat]);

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
    if (!isMobileEditMenuOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (mobileEditMenuRef.current && !mobileEditMenuRef.current.contains(e.target as Node)) {
        setIsMobileEditMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMobileEditMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isMobileEditMenuOpen]);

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

  const inspectedIndex = useMemo(
    () =>
      inspectedItemId
        ? computed.assignments.findIndex((a) => a.item.id === inspectedItemId)
        : -1,
    [computed.assignments, inspectedItemId]
  );
  const inspectedEntry = inspectedIndex >= 0 ? computed.assignments[inspectedIndex] : null;

  useEffect(() => {
    if (inspectedItemId && !inspectedEntry) {
      setInspectedItemId(null);
    }
  }, [inspectedEntry, inspectedItemId]);

  useEffect(() => {
    if (!inspectedItemId || isItemModalOpen || isUnlockOpen || isRevisionsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setInspectedItemId(null);
      } else if (e.key === 'ArrowLeft' && inspectedIndex > 0) {
        e.preventDefault();
        setInspectedItemId(computed.assignments[inspectedIndex - 1].item.id);
      } else if (
        e.key === 'ArrowRight' &&
        inspectedIndex >= 0 &&
        inspectedIndex < computed.assignments.length - 1
      ) {
        e.preventDefault();
        setInspectedItemId(computed.assignments[inspectedIndex + 1].item.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    computed.assignments,
    inspectedIndex,
    inspectedItemId,
    isItemModalOpen,
    isRevisionsOpen,
    isUnlockOpen,
  ]);

  const activeCategoryLabel =
    CATEGORY_TABS.find((t) => t.id === activeCategory)?.label ?? activeCategory;

  const handleSelectCategory = (nextCat: TierListCategory) => {
    setActiveCategory(nextCat);
    setInspectedItemId(null);
    setIsMobileEditMenuOpen(false);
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
      [activeCategory]: cloneTierConfig(activeSaved.tierConfig),
    }));
  };

  const handleOpenEditTrigger = () => {
    setIsMobileEditMenuOpen(false);
    if (isEditMode) {
      setIsEditMode(false);
      return;
    }
    if (isAuthenticated) {
      // Preserve any unsaved drafts when toggling Edit Mode back on
      if (!TIERLIST_CATEGORIES.some((cat) => dirtyByCategory[cat])) {
        setDraftStore(cloneStore(savedStore));
      }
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
      // Re-fetch uncached latest state right after unlocking while preserving any dirty local drafts
      const latest = await fetchTierLists();
      const nextSaved = cloneStore(latest.categories);
      setSavedStore(nextSaved);
      setDraftStore((prevDraft) => ({
        cities: dirtyByCategory.cities ? prevDraft.cities : cloneCategoryData(nextSaved.cities),
        countries: dirtyByCategory.countries
          ? prevDraft.countries
          : cloneCategoryData(nextSaved.countries),
        experiences: dirtyByCategory.experiences
          ? prevDraft.experiences
          : cloneCategoryData(nextSaved.experiences),
      }));
      setPreviewConfigs({
        cities: cloneTierConfig(nextSaved.cities.tierConfig),
        countries: cloneTierConfig(nextSaved.countries.tierConfig),
        experiences: cloneTierConfig(nextSaved.experiences.tierConfig),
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
    setIsMobileEditMenuOpen(false);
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
    const buildItemFields = (id: string, createdAt: number): RankedItem => ({
      id,
      title: values.title,
      createdAt,
      ...(values.details ? { details: values.details } : {}),
      ...(values.flag ? { flag: values.flag } : {}),
      ...(values.tag ? { tag: values.tag, subtitle: values.tag } : {}),
      ...(values.city ? { city: values.city } : {}),
      ...(values.country ? { country: values.country } : {}),
      ...(values.date ? { date: values.date } : {}),
      ...(values.image ? { image: values.image } : {}),
    });

    if (editingItem) {
      const updated = buildItemFields(editingItem.id, editingItem.createdAt);
      setDraftStore((prev) => ({
        ...prev,
        [activeCategory]: {
          ...prev[activeCategory],
          items: prev[activeCategory].items.map((item) =>
            item.id === editingItem.id ? updated : item
          ),
        },
      }));
      setEditingItem(null);
      setIsItemModalOpen(false);
      setHighlightItemId(null);
      showToast(`Updated "${values.title}" (unsaved)`);
      return;
    }

    const newItem = buildItemFields(generateItemId(), Date.now());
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
      const targetCategory = activeCategory;
      let removed: RankedItem | null = null;
      let removedIdx = -1;
      setDraftStore((prev) => {
        const list = prev[targetCategory].items;
        const idx = list.findIndex((item) => item.id === itemId);
        if (idx === -1) return prev;
        removed = list[idx];
        removedIdx = idx;
        return {
          ...prev,
          [targetCategory]: {
            ...prev[targetCategory],
            items: list.filter((item) => item.id !== itemId),
          },
        };
      });
      setHighlightItemId(null);
      if (removed && removedIdx >= 0) {
        const snapshot = removed as RankedItem;
        const restoreIdx = removedIdx;
        showToast(`Removed "${snapshot.title}" (unsaved)`, {
          label: 'Undo',
          onClick: () => {
            setDraftStore((prev) => {
              const list = prev[targetCategory].items;
              if (list.some((i) => i.id === snapshot.id)) return prev;
              const next = [...list];
              next.splice(Math.min(restoreIdx, next.length), 0, snapshot);
              return {
                ...prev,
                [targetCategory]: {
                  ...prev[targetCategory],
                  items: next,
                },
              };
            });
            setToast(null);
          },
        });
      }
    },
    [activeCategory, showToast]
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
    const targetCategory = activeCategory;
    const targetLabel = activeCategoryLabel;
    const sentDraft = cloneCategoryData(draftStore[targetCategory]);
    const expectedVersion = savedStore[targetCategory].version;

    setIsSaving(true);
    setSaveError(null);
    try {
      const res = await saveTierListCategory({
        category: targetCategory,
        expectedVersion,
        tierConfig: sentDraft.tierConfig,
        items: sentDraft.items,
      });

      const committed: TierListCategoryData = {
        category: targetCategory,
        tierConfig: cloneTierConfig(res.tierConfig ?? sentDraft.tierConfig),
        items: (res.items ?? sentDraft.items).map((item) => ({ ...item })),
        version: res.version,
        updatedAt: res.updatedAt,
      };

      setSavedStore((prev) => ({ ...prev, [targetCategory]: committed }));
      setDraftStore((prev) => {
        // Only overwrite the draft if it wasn't edited further while the PUT was in flight
        if (categoriesEqual(prev[targetCategory], sentDraft)) {
          return { ...prev, [targetCategory]: cloneCategoryData(committed) };
        }
        return {
          ...prev,
          [targetCategory]: {
            ...prev[targetCategory],
            version: committed.version,
            updatedAt: committed.updatedAt,
          },
        };
      });
      setPreviewConfigs((prev) => ({
        ...prev,
        [targetCategory]: cloneTierConfig(committed.tierConfig),
      }));
      setHighlightItemId(null);
      showToast(`Saved ${targetLabel} to D1 (v${res.version})`);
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
    const reqCategory = activeCategory;
    const seq = ++revisionsReqSeqRef.current;
    setIsRevisionsOpen(true);
    setIsLoadingRevisions(true);
    setRevisionsError(null);
    setRevisions([]);
    try {
      const list = await fetchCategoryRevisions(reqCategory);
      if (seq !== revisionsReqSeqRef.current) return;
      setRevisions(list);
    } catch (err) {
      if (seq !== revisionsReqSeqRef.current) return;
      setRevisionsError(err instanceof Error ? err.message : 'Failed to load history.');
    } finally {
      if (seq === revisionsReqSeqRef.current) {
        setIsLoadingRevisions(false);
      }
    }
  };

  const handleRestoreRevision = (rev: TierListRevision) => {
    const targetCategory = rev.category;
    setDraftStore((prev) => ({
      ...prev,
      [targetCategory]: {
        ...prev[targetCategory],
        tierConfig: cloneTierConfig(rev.tierConfig),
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
        watermark: 'alanton.at',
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
      <main
        className={`w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 ${
          isEditMode ? 'pb-28 sm:pb-14' : 'pb-14'
        } space-y-3 sm:space-y-4 flex-1`}
      >
        {/* Toast Banner (floats above sticky bottom Edit bar on mobile so feedback stays visible) */}
        {toast && (
          <div
            role="status"
            data-testid="status-toast"
            className={`${
              isEditMode
                ? 'fixed left-3 right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 shadow-xl backdrop-blur-md bg-slate-900/95 sm:static sm:z-auto sm:shadow-none sm:backdrop-blur-none sm:bg-sky-500/10'
                : 'bg-sky-500/10'
            } rounded-xl border border-sky-500/40 px-3.5 py-2 text-xs text-sky-200 font-medium flex items-center justify-between gap-2`}
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.action && (
                <button
                  type="button"
                  onClick={toast.action.onClick}
                  className="rounded-md border border-sky-400/45 bg-sky-500/20 px-2 py-0.5 text-xs font-semibold text-sky-100 hover:bg-sky-500/30 transition"
                >
                  {toast.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-sky-300 hover:text-white text-xs"
              >
                Dismiss
              </button>
            </div>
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
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Display mode"
              className="inline-flex items-center rounded-xl border border-slate-800/90 bg-slate-900/85 p-1 text-xs"
            >
              <button
                type="button"
                aria-label="Tier Board"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1 font-medium transition ${
                  viewMode === 'board'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  <span className="hidden sm:inline">Tier </span>Board
                </span>
              </button>
              <button
                type="button"
                aria-label="Ranked List"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 sm:px-2.5 py-1 font-medium transition ${
                  viewMode === 'list'
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  <span className="hidden sm:inline">Ranked </span>List
                </span>
              </button>
            </div>

            <button
              type="button"
              aria-label={isEditMode ? 'Curve' : 'Explore Curves'}
              aria-expanded={showCurveExplorer}
              onClick={() => setShowCurveExplorer((open) => !open)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition ${
                showCurveExplorer || isModifiedPreviewCurve
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800/90 bg-slate-900/85 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                <span className="hidden sm:inline">{isEditMode ? '' : 'Explore '}</span>
                {isEditMode ? 'Curve' : 'Curves'}
              </span>
            </button>

            <button
              type="button"
              aria-label="PNG"
              title="Export Tier Board PNG"
              onClick={handleExportPng}
              disabled={isExportingPng || computed.total === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800/90 bg-slate-900/85 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 transition"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{isExportingPng ? 'Exporting…' : 'PNG'}</span>
            </button>

            <button
              type="button"
              data-testid="edit-mode-toggle"
              aria-pressed={isEditMode}
              title={isEditMode ? 'Exit Edit Mode' : 'Unlock Edit Mode'}
              onClick={handleOpenEditTrigger}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2 sm:px-2.5 py-1.5 text-xs font-medium transition ${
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

        {/* Edit Mode Action Bar (Sticky bottom bar on mobile, inline top bar on desktop) */}
        {isEditMode && (
          <section
            data-testid="edit-mode-toolbar"
            className="fixed bottom-0 inset-x-0 z-30 border-t border-sky-500/35 bg-slate-900/95 backdrop-blur-md px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.45)] sm:static sm:z-auto sm:rounded-2xl sm:border sm:bg-sky-950/25 sm:px-3.5 sm:py-2.5 sm:shadow-none flex items-center justify-between gap-2 sm:gap-2.5 sm:flex-wrap"
          >
            <div className="flex flex-1 sm:flex-none sm:flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEditingItem(null);
                  setIsItemModalOpen(true);
                }}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 transition whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Item</span>
              </button>

              <button
                type="button"
                disabled={!isActiveDirty || isSaving}
                onClick={handlePersistCategory}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-0 transition disabled:opacity-40 whitespace-nowrap"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
                {isActiveDirty && !isSaving && (
                  <span
                    className="sm:hidden h-1.5 w-1.5 rounded-full bg-amber-950 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </button>

              {isActiveDirty && (
                <button
                  type="button"
                  onClick={handleDiscardCategory}
                  className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900/80 hover:bg-slate-800 px-2.5 py-1.5 text-slate-300 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discard</span>
                </button>
              )}

              <span className="hidden sm:inline font-mono text-[11px] text-slate-400">
                v{activeSaved.version || 0}
                {isActiveDirty ? ' · unsaved changes' : ' · synced'}
              </span>
            </div>

            {/* Mobile overflow menu for secondary Edit actions */}
            <div ref={mobileEditMenuRef} className="relative sm:hidden shrink-0">
              <button
                type="button"
                aria-label="More edit actions"
                aria-expanded={isMobileEditMenuOpen}
                onClick={() => setIsMobileEditMenuOpen((open) => !open)}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-700/90 bg-slate-800/80 text-slate-200 hover:bg-slate-800 transition"
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>

              {isMobileEditMenuOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-48 rounded-2xl border border-slate-800 bg-slate-900/95 p-1.5 shadow-2xl backdrop-blur-md z-50 text-xs space-y-0.5">
                  <div className="px-2.5 py-1.5 font-mono text-[11px] text-slate-400 border-b border-slate-800 mb-1">
                    v{activeSaved.version || 0}
                    {isActiveDirty ? ' · unsaved' : ' · synced'}
                  </div>
                  {isActiveDirty && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileEditMenuOpen(false);
                        handleDiscardCategory();
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-amber-200 hover:bg-slate-800 transition"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Discard Changes</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileEditMenuOpen(false);
                      handleOpenRevisions();
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-slate-200 hover:bg-slate-800 transition"
                  >
                    <History className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                    <span>History</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileEditMenuOpen(false);
                      handleDownloadJsonBackup();
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-slate-200 hover:bg-slate-800 transition"
                  >
                    <FileJson className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span>JSON Backup</span>
                  </button>
                  <div className="my-1 h-px bg-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileEditMenuOpen(false);
                      handleLock();
                    }}
                    className="w-full flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-rose-200 hover:bg-slate-800 transition"
                  >
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Lock</span>
                  </button>
                </div>
              )}
            </div>

            {/* Desktop secondary Edit actions */}
            <div className="hidden sm:flex flex-wrap items-center gap-1.5 text-xs">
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
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-2.5 sm:p-3.5 space-y-2 sm:space-y-3 backdrop-blur-md">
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
            onSelectItem={(entry) => setInspectedItemId(entry.item.id)}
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
              const prevTierIndex = idx > 0 ? computed.assignments[idx - 1].tierIndex : -1;
              const showDivider = entry.tierIndex !== prevTierIndex;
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

      {/* Lightweight Card Inspection Modal (Bottom Sheet on Mobile) */}
      {inspectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspectedEntry.item.title}
          onClick={() => setInspectedItemId(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-800 bg-slate-900 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-4 shadow-2xl space-y-3 max-h-[88dvh] overflow-y-auto"
          >
            <div
              className="sm:hidden mx-auto h-1 w-10 rounded-full bg-slate-700/80"
              aria-hidden="true"
            />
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
                onClick={() => setInspectedItemId(null)}
                className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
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

            {computed.assignments.length > 1 && (
              <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/90 text-xs">
                <button
                  type="button"
                  aria-label="Previous item"
                  disabled={inspectedIndex <= 0}
                  onClick={() =>
                    setInspectedItemId(computed.assignments[inspectedIndex - 1].item.id)
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 min-h-[44px] sm:min-h-0 font-medium text-slate-200 disabled:opacity-35 transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <span className="font-mono text-slate-400 tabular-nums">
                  #{inspectedEntry.rank} / {computed.total}
                </span>
                <button
                  type="button"
                  aria-label="Next item"
                  disabled={inspectedIndex >= computed.assignments.length - 1}
                  onClick={() =>
                    setInspectedItemId(computed.assignments[inspectedIndex + 1].item.id)
                  }
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700/80 bg-slate-800/70 hover:bg-slate-800 px-3 py-2 min-h-[44px] sm:min-h-0 font-medium text-slate-200 disabled:opacity-35 transition"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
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
        onDelete={(itemId) => {
          handleDeleteItem(itemId);
          setIsItemModalOpen(false);
          setEditingItem(null);
        }}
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
