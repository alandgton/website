import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Download,
  LayoutGrid,
  ListOrdered,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Trophy,
} from 'lucide-react';
import {
  BackLink,
  FloatingHeaderShell,
  HeaderDivider,
  MainBackLink,
} from '../../shared/FloatingHeader';
import { useToast } from '../../shared/hooks';
import {
  exportAssignmentsToJson,
  generateItemId,
  triggerTextDownload,
} from '../../tiers/core/csvJsonCodec';
import { exportTierBoardPng } from '../../tiers/core/exportPng';
import { ItemFormModal, ItemFormValues } from '../../tiers/core/ItemFormModal';
import { LiveRankedList } from '../../tiers/core/LiveRankedList';
import {
  MethodologyFooterButton,
  MethodologyModal,
} from '../../tiers/core/MethodologyModal';
import { DistributionControls, QuotaStrip } from '../../tiers/core/QuotaStrip';
import { TierBoard } from '../../tiers/core/TierBoard';
import {
  assignItemsToTiers,
  DISTRIBUTION_META,
  getMiddleInsertIndex,
} from '../../tiers/core/tierDistributions';
import { TierLabelEditor } from '../../tiers/core/TierLabelEditor';
import { RankedItem, TierConfig } from '../../tiers/core/types';
import {
  fetchCategoryRevisions,
  fetchTierLists,
  lockEditMode,
  saveTierListCategory,
  TierListApiError,
  unlockEditMode,
} from './api';
import { EditModeToolbar } from './components/EditModeToolbar';
import { InspectItemSheet } from './components/InspectItemSheet';
import { RevisionsModal } from './components/RevisionsModal';
import { TagFilterBar } from './components/TagFilterBar';
import { UnlockModal } from './components/UnlockModal';
import {
  categoriesEqual,
  CATEGORY_TABS,
  cloneCategoryData,
  cloneStore,
  cloneTierConfig,
  configsEqual,
  createEmptyStore,
  deriveExperienceTagOptions,
  matchesExperienceTag,
  readInitialCategory,
  readInitialTag,
  resolveExperienceTagFilter,
  slugifyTagForFilename,
  UNTAGGED_TAG_FILTER,
} from './storeUtils';
import {
  DEFAULT_CATEGORY_CONFIGS,
  TIERLIST_CATEGORIES,
  TierListCategory,
  TierListCategoryData,
  TierListRevision,
} from './types';

type ShowcaseViewMode = 'board' | 'list';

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
  const [selectedTag, setSelectedTag] = useState<string | null>(() =>
    readInitialTag(readInitialCategory())
  );
  const [viewMode, setViewMode] = useState<ShowcaseViewMode>('board');
  const [showCurveExplorer, setShowCurveExplorer] = useState<boolean>(false);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [inspectedItemId, setInspectedItemId] = useState<string | null>(null);
  const [isMethodologyOpen, setIsMethodologyOpen] = useState<boolean>(false);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isUnlockOpen, setIsUnlockOpen] = useState<boolean>(false);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [isItemModalOpen, setIsItemModalOpen] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<RankedItem | null>(null);
  const [highlightItemId, setHighlightItemId] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { toast, showToast, dismissToast } = useToast(3600);

  const [isRevisionsOpen, setIsRevisionsOpen] = useState<boolean>(false);
  const [revisions, setRevisions] = useState<TierListRevision[]>([]);
  const [isLoadingRevisions, setIsLoadingRevisions] = useState<boolean>(false);
  const [revisionsError, setRevisionsError] = useState<string | null>(null);

  const [previewConfigs, setPreviewConfigs] = useState<Record<TierListCategory, TierConfig>>(
    () => ({
      cities: { ...DEFAULT_CATEGORY_CONFIGS.cities },
      countries: { ...DEFAULT_CATEGORY_CONFIGS.countries },
      experiences: { ...DEFAULT_CATEGORY_CONFIGS.experiences },
    })
  );

  const revisionsReqSeqRef = useRef<number>(0);

  const loadFromD1 = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await fetchTierLists();
      const nextSaved = cloneStore(data.categories);
      setSavedStore(nextSaved);
      setDraftStore(cloneStore(data.categories));
      setPreviewConfigs({
        cities: cloneTierConfig(nextSaved.cities.tierConfig),
        countries: cloneTierConfig(nextSaved.countries.tierConfig),
        experiences: cloneTierConfig(nextSaved.experiences.tierConfig),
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

  const dirtyByCategory = useMemo(
    () => ({
      cities: !categoriesEqual(draftStore.cities, savedStore.cities),
      countries: !categoriesEqual(draftStore.countries, savedStore.countries),
      experiences: !categoriesEqual(draftStore.experiences, savedStore.experiences),
    }),
    [draftStore, savedStore]
  );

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

  const activeSaved = savedStore[activeCategory];
  const activeDraft = draftStore[activeCategory];
  const activeItems = isEditMode ? activeDraft.items : activeSaved.items;
  const activeConfig = isEditMode ? activeDraft.tierConfig : previewConfigs[activeCategory];
  const isModifiedPreviewCurve =
    !isEditMode && !configsEqual(activeConfig, activeSaved.tierConfig);
  const isActiveDirty = isEditMode && dirtyByCategory[activeCategory];

  const experienceTagOptions = useMemo(
    () =>
      activeCategory === 'experiences' && !isEditMode
        ? deriveExperienceTagOptions(activeSaved.items)
        : [],
    [activeCategory, activeSaved.items, isEditMode]
  );

  const activeTagOption = useMemo(() => {
    if (activeCategory !== 'experiences' || isEditMode || !selectedTag) return null;
    const resolved = resolveExperienceTagFilter(selectedTag, experienceTagOptions);
    if (!resolved) return null;
    return experienceTagOptions.find((opt) => opt.value === resolved) ?? null;
  }, [activeCategory, experienceTagOptions, isEditMode, selectedTag]);

  const effectiveTag = activeTagOption?.value ?? null;
  const activeTagLabel = activeTagOption?.label ?? null;

  const visibleItems = useMemo(
    () =>
      effectiveTag
        ? activeItems.filter((item) => matchesExperienceTag(item, effectiveTag))
        : activeItems,
    [activeItems, effectiveTag]
  );

  const computed = useMemo(
    () => assignItemsToTiers(visibleItems, activeConfig),
    [activeConfig, visibleItems]
  );

  const syncUrlState = useCallback((nextCat: TierListCategory, nextTag: string | null) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (nextCat === 'cities') {
      url.searchParams.delete('tab');
    } else {
      url.searchParams.set('tab', nextCat);
    }
    if (nextCat === 'experiences' && nextTag) {
      url.searchParams.set('tag', nextTag === UNTAGGED_TAG_FILTER ? 'untagged' : nextTag);
    } else {
      url.searchParams.delete('tag');
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  useEffect(() => {
    if (isLoading || loadError || !selectedTag) return;
    if (activeCategory !== 'experiences' || isEditMode) {
      setSelectedTag(null);
      syncUrlState(activeCategory, null);
      return;
    }
    const resolved = resolveExperienceTagFilter(selectedTag, experienceTagOptions);
    if (resolved !== selectedTag) {
      setSelectedTag(resolved);
      syncUrlState(activeCategory, resolved);
    }
  }, [
    activeCategory,
    experienceTagOptions,
    isEditMode,
    isLoading,
    loadError,
    selectedTag,
    syncUrlState,
  ]);

  const inspectedIndex = useMemo(
    () =>
      inspectedItemId
        ? computed.assignments.findIndex((a) => a.item.id === inspectedItemId)
        : -1,
    [computed.assignments, inspectedItemId]
  );

  useEffect(() => {
    if (inspectedItemId && inspectedIndex < 0) {
      setInspectedItemId(null);
    }
  }, [inspectedIndex, inspectedItemId]);

  const activeCategoryLabel =
    CATEGORY_TABS.find((t) => t.id === activeCategory)?.label ?? activeCategory;

  const handleSelectCategory = (nextCat: TierListCategory) => {
    setActiveCategory(nextCat);
    setSelectedTag(null);
    setInspectedItemId(null);
    setHighlightItemId(null);
    setSaveError(null);
    syncUrlState(nextCat, null);
  };

  const handleSelectTag = (nextTag: string | null) => {
    setSelectedTag(nextTag);
    setInspectedItemId(null);
    syncUrlState(activeCategory, nextTag);
  };

  const handleUpdateConfig = (next: TierConfig) => {
    if (isEditMode) {
      setDraftStore((prev) => ({
        ...prev,
        [activeCategory]: { ...prev[activeCategory], tierConfig: next },
      }));
      return;
    }
    setPreviewConfigs((prev) => ({ ...prev, [activeCategory]: next }));
  };

  const handleResetPreviewCurve = () => {
    setPreviewConfigs((prev) => ({
      ...prev,
      [activeCategory]: cloneTierConfig(activeSaved.tierConfig),
    }));
  };

  const handleOpenEditTrigger = () => {
    if (isEditMode) {
      setIsEditMode(false);
      return;
    }
    if (isAuthenticated) {
      if (!anyDirty) {
        setDraftStore(cloneStore(savedStore));
      }
      setSelectedTag(null);
      syncUrlState(activeCategory, null);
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
      setSelectedTag(null);
      syncUrlState(activeCategory, null);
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

  const handleSaveItemForm = (values: ItemFormValues) => {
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
        [activeCategory]: { ...prev[activeCategory], items: next },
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
          [activeCategory]: { ...prev[activeCategory], items: next },
        };
      });
      setHighlightItemId(null);
    },
    [activeCategory]
  );

  const handleDeleteItem = useCallback(
    (itemId: string) => {
      const targetCategory = activeCategory;
      const currentList = draftStore[targetCategory].items;
      const restoreIdx = currentList.findIndex((item) => item.id === itemId);
      if (restoreIdx === -1) return;
      const snapshot = currentList[restoreIdx];

      setDraftStore((prev) => ({
        ...prev,
        [targetCategory]: {
          ...prev[targetCategory],
          items: prev[targetCategory].items.filter((item) => item.id !== itemId),
        },
      }));
      setHighlightItemId(null);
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
              [targetCategory]: { ...prev[targetCategory], items: next },
            };
          });
          dismissToast();
        },
      });
    },
    [activeCategory, dismissToast, draftStore, showToast]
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
      showToast(`Saved ${targetLabel} to D1`);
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
    showToast('Loaded snapshot into draft — click Save Changes to publish');
  };

  const handleDownloadJsonBackup = () => {
    const fullComputed = assignItemsToTiers(activeItems, activeConfig);
    const content = exportAssignmentsToJson(fullComputed.assignments, activeConfig);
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
      const titleSuffix = activeTagLabel ? ` (${activeTagLabel})` : '';
      const countSummary = activeTagLabel
        ? `${computed.total} of ${activeItems.length} ranked`
        : `${computed.total} ranked`;
      const filenameSlug = activeTagLabel
        ? `${activeCategory}-${slugifyTagForFilename(activeTagLabel)}`
        : activeCategory;
      await exportTierBoardPng({
        title: `Garden Leave · ${activeCategoryLabel}${titleSuffix} Tier List`,
        subtitle: `${countSummary} · ${distLabel} curve (${activeConfig.tierCount} tiers)`,
        filename: `garden-leave-${filenameSlug}-tierlist.png`,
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
      <FloatingHeaderShell innerClassName="w-full max-w-[390px] sm:w-auto sm:max-w-none flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-4">
        <div className="w-full flex items-center justify-between sm:justify-center sm:w-auto gap-2 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <MainBackLink className="hidden sm:flex" gapClassName="gap-1.5" />
            <HeaderDivider />
            <BackLink
              href="/gardenleave/"
              label="Garden Leave"
              title="Back to Garden Leave"
              gapClassName="gap-1"
            />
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
      </FloatingHeaderShell>

      <main
        className={`w-full max-w-5xl mx-auto px-3 sm:px-6 pt-3 sm:pt-5 ${
          isEditMode ? 'pb-28 sm:pb-14' : 'pb-14'
        } space-y-3 sm:space-y-4 flex-1`}
      >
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
                onClick={dismissToast}
                className="text-sky-300 hover:text-white text-xs"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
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

        {!isLoading &&
          !loadError &&
          activeCategory === 'experiences' &&
          !isEditMode &&
          experienceTagOptions.length > 0 && (
            <TagFilterBar
              options={experienceTagOptions}
              selectedTag={effectiveTag}
              totalCount={activeItems.length}
              onSelectTag={handleSelectTag}
            />
          )}

        {isEditMode && (
          <EditModeToolbar
            isDirty={isActiveDirty}
            isSaving={isSaving}
            onAddItem={() => {
              setEditingItem(null);
              setIsItemModalOpen(true);
            }}
            onSave={handlePersistCategory}
            onDiscard={handleDiscardCategory}
            onOpenHistory={handleOpenRevisions}
            onDownloadJson={handleDownloadJsonBackup}
            onLock={handleLock}
          />
        )}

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

        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-2.5 sm:p-3.5 space-y-2 sm:space-y-3 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-400">
              <span className="font-mono text-slate-200 font-semibold">
                {(DISTRIBUTION_META[activeConfig.distribution] ?? DISTRIBUTION_META.normal).label}
              </span>
              <span>·</span>
              <span className="font-mono">{activeConfig.tierCount} tiers</span>
              <span>·</span>
              <span className="font-mono">
                {activeTagLabel
                  ? `${computed.total} of ${activeItems.length} ranked`
                  : `${computed.total} ranked`}
              </span>
              {activeTagLabel && (
                <span className="rounded-md bg-sky-500/15 border border-sky-400/35 px-1.5 py-0.5 text-[11px] text-sky-200 font-mono">
                  {activeTagLabel}
                </span>
              )}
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
            {!isLoading &&
          !loadError &&
          activeCategory === 'experiences' &&
          !isEditMode &&
          experienceTagOptions.length > 0 && (
            <TagFilterBar
              options={experienceTagOptions}
              selectedTag={effectiveTag}
              totalCount={activeItems.length}
              onSelectTag={handleSelectTag}
            />
          )}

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
        ) : (
          <LiveRankedList
            assignments={computed.assignments}
            readOnly={!isEditMode}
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
            onDeleteItem={isEditMode ? handleDeleteItem : undefined}
          />
        )}

        <MethodologyFooterButton onClick={() => setIsMethodologyOpen(true)} />
      </main>

      <InspectItemSheet
        assignments={computed.assignments}
        inspectedIndex={inspectedIndex}
        contextLabel={activeTagLabel}
        disableKeyboardNav={
          isItemModalOpen || isUnlockOpen || isRevisionsOpen || isMethodologyOpen
        }
        onSelectId={setInspectedItemId}
      />

      <MethodologyModal
        isOpen={isMethodologyOpen}
        onClose={() => setIsMethodologyOpen(false)}
      />

      <UnlockModal
        isOpen={isUnlockOpen}
        isSubmitting={isUnlocking}
        error={unlockError}
        onClose={() => setIsUnlockOpen(false)}
        onSubmit={handleUnlockSubmit}
      />

      <ItemFormModal
        isOpen={isItemModalOpen}
        category={activeCategory}
        imageMode="url-only"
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
