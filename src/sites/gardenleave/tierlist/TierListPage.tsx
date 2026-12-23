import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Compass,
  Download,
  Globe,
  LayoutGrid,
  ListOrdered,
  MapPin,
  RotateCcw,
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
import { GardenLeaveTierCategory } from '../config/tierlist.config';
import { exportTierBoardPng } from '../../tiers/core/exportPng';
import { DistributionControls, QuotaStrip } from '../../tiers/core/QuotaStrip';
import { TierBoard } from '../../tiers/core/TierBoard';
import { assignItemsToTiers, DISTRIBUTION_META } from '../../tiers/core/tierDistributions';
import { RankedItem, TierAssignment, TierConfig } from '../../tiers/core/types';
import { resolveGardenLeaveTiers } from './utils/resolveTravelTiers';

type ShowcaseViewMode = 'board' | 'list';

const CATEGORY_TABS: Array<{
  id: GardenLeaveTierCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'cities', label: 'Cities', icon: MapPin },
  { id: 'countries', label: 'Countries', icon: Globe },
  { id: 'experiences', label: 'Experiences', icon: Sparkles },
];

function configsEqual(a: TierConfig, b: TierConfig): boolean {
  return (
    a.tierCount === b.tierCount &&
    a.distribution === b.distribution &&
    Math.abs(a.spreadZ - b.spreadZ) < 0.001 &&
    Math.abs(a.pyramidRatio - b.pyramidRatio) < 0.001
  );
}

function readInitialCategory(): GardenLeaveTierCategory {
  if (typeof window === 'undefined') return 'cities';
  const param = new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase();
  if (param === 'countries' || param === 'experiences' || param === 'cities') {
    return param;
  }
  return 'cities';
}

export const TierListPage: React.FC = () => {
  const pools = useMemo(() => resolveGardenLeaveTiers(), []);

  const [activeCategory, setActiveCategory] = useState<GardenLeaveTierCategory>(
    readInitialCategory
  );
  const [viewMode, setViewMode] = useState<ShowcaseViewMode>('board');
  const [showCurveExplorer, setShowCurveExplorer] = useState<boolean>(false);
  const [isExportingPng, setIsExportingPng] = useState<boolean>(false);
  const [inspectedEntry, setInspectedEntry] = useState<TierAssignment<RankedItem> | null>(null);

  // Per-category ephemeral curve preview state (initialized from Alan's git-configured defaults)
  const [curveOverrides, setCurveOverrides] = useState<Record<GardenLeaveTierCategory, TierConfig>>(
    () => ({
      cities: { ...pools.cities.defaultTierConfig },
      countries: { ...pools.countries.defaultTierConfig },
      experiences: { ...pools.experiences.defaultTierConfig },
    })
  );

  const activePool = pools[activeCategory];
  const activeConfig = curveOverrides[activeCategory];
  const isModifiedCurve = !configsEqual(activeConfig, activePool.defaultTierConfig);

  const computed = useMemo(
    () => assignItemsToTiers(activePool.rankedItems, activeConfig),
    [activeConfig, activePool.rankedItems]
  );

  useEffect(() => {
    if (!inspectedEntry) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedEntry(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedEntry]);

  const handleSelectCategory = (nextCat: GardenLeaveTierCategory) => {
    setActiveCategory(nextCat);
    setInspectedEntry(null);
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
    setCurveOverrides((prev) => ({
      ...prev,
      [activeCategory]: next,
    }));
  };

  const handleResetCurve = () => {
    setCurveOverrides((prev) => ({
      ...prev,
      [activeCategory]: { ...activePool.defaultTierConfig },
    }));
  };

  const handleExportPng = async () => {
    if (isExportingPng || computed.total === 0) return;
    setIsExportingPng(true);
    try {
      const catLabel =
        CATEGORY_TABS.find((t) => t.id === activeCategory)?.label ?? activeCategory;
      const distLabel = DISTRIBUTION_META[activeConfig.distribution].label;
      await exportTierBoardPng({
        title: `Garden Leave · ${catLabel} Tier List`,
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
        {/* Top Control Row: Category Tabs + Board/List Toggle + Curve Explorer & PNG */}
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
              const count = pools[tab.id].rankedItems.length;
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
                </button>
              );
            })}
          </div>

          {/* Right Controls: Board/List Switcher + Curve Explorer + Export PNG */}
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
                showCurveExplorer || isModifiedCurve
                  ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                  : 'border-slate-800/90 bg-slate-900/85 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Explore Curves</span>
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
          </div>
        </section>

        {/* Quota Summary Bar + Optional Ephemeral Curve Explorer */}
        <section className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-3.5 space-y-3 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-400">
              <span className="font-mono text-slate-200 font-semibold">
                {DISTRIBUTION_META[activeConfig.distribution].label}
              </span>
              <span>·</span>
              <span className="font-mono">{activeConfig.tierCount} tiers</span>
              <span>·</span>
              <span className="font-mono">{computed.total} ranked</span>
              {isModifiedCurve && (
                <span className="rounded-md bg-amber-500/15 border border-amber-400/35 px-1.5 py-0.5 text-[11px] text-amber-200 font-mono">
                  Previewing custom curve
                </span>
              )}
            </div>

            {isModifiedCurve && (
              <button
                type="button"
                onClick={handleResetCurve}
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
                showCurveGuide
              />
            </div>
          )}

          <QuotaStrip buckets={computed.buckets} total={computed.total} />
        </section>

        {/* Main Showcase Content: Tier Board (Default) or Ranked List */}
        {computed.total === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-200">No visited items yet</p>
            <p className="text-xs text-slate-400">
              Stops automatically appear here once their travel dates begin.
            </p>
          </div>
        ) : viewMode === 'board' ? (
          <TierBoard
            buckets={computed.buckets}
            showMeta={activeCategory === 'experiences'}
            onSelectItem={(entry) => setInspectedEntry(entry)}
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
                item.subtitle && item.subtitle !== item.date ? item.subtitle : null,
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

        {/* Upcoming / Unranked Bench (Booked/TBD stops with startDate > today) */}
        {activePool.upcomingItems.length > 0 && (
          <section
            data-testid="upcoming-bench"
            className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Upcoming / Unranked Bench</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Future itinerary stops not yet visited — automatically promoted once completed.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                {activePool.upcomingItems.length} upcoming
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {activePool.upcomingItems.map((up) => (
                <div
                  key={up.id}
                  data-testid="upcoming-bench-item"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-1.5 text-xs"
                >
                  <span aria-hidden="true">{up.flag}</span>
                  <span className="font-medium text-slate-200">{up.title}</span>
                  <span className="font-mono text-[11px] text-slate-400">{up.dateRange}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                      up.status === 'booked'
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {up.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Lightweight Card Inspection Modal (when clicking a card on Tier Board) */}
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
                  {inspectedEntry.item.subtitle ? ` · ${inspectedEntry.item.subtitle}` : ''}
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
    </div>
  );
};
