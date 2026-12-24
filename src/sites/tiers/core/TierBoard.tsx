import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { RankedItem, TierAssignment, TierBucket } from './types';

export function getTierCardSubtitle(item: Pick<RankedItem, 'title' | 'city'>, showMeta = true): string {
  return showMeta && item.city && item.city !== item.title ? item.city : '';
}

interface TierBoardProps<T extends RankedItem> {
  buckets: readonly TierBucket<T>[];
  interactive?: boolean;
  showMeta?: boolean;
  highlightItemId?: string | null;
  onMoveItem?: (fromIndex: number, toIndex: number) => void;
  onSelectItem?: (assignment: TierAssignment<T>) => void;
  onEditItem?: (item: T) => void;
}

export function TierBoard<T extends RankedItem>({
  buckets,
  interactive = false,
  showMeta = true,
  highlightItemId = null,
  onMoveItem,
  onSelectItem,
  onEditItem,
}: TierBoardProps<T>) {
  const totalItems = buckets.reduce((acc, b) => acc + b.count, 0);

  return (
    <div
      data-testid="tier-board"
      className="rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-2xl backdrop-blur-md overflow-hidden divide-y divide-slate-800/90"
    >
      {buckets.map((bucket) => (
        <div
          key={`${bucket.tierIndex}-${bucket.defaultLabel}`}
          data-testid={`tier-row-${bucket.defaultLabel}`}
          className="flex items-stretch min-h-[82px]"
        >
          {/* Colored Tier Rail */}
          <div
            className={`w-14 sm:w-20 shrink-0 flex flex-col items-center justify-center px-1.5 py-2 text-center select-none ${bucket.style.railBg} ${bucket.style.railText}`}
            title={`Tier ${bucket.label} (${bucket.count} items)`}
          >
            <span className="font-bold text-base sm:text-lg leading-tight break-words max-w-full">
              {bucket.label}
            </span>
          </div>

          {/* Horizontal Visual Cards */}
          <div className="flex-1 min-w-0 p-2.5 sm:p-3 flex flex-wrap items-center gap-2 bg-slate-950/55">
            {bucket.items.length === 0 ? (
              <span className="text-xs italic text-slate-500 px-1.5">
                No items in this tier
              </span>
            ) : (
              bucket.items.map((entry) => {
                const { item, rank, index } = entry;
                const isNew = highlightItemId === item.id;
                const metaLabel = getTierCardSubtitle(item, showMeta);

                return (
                  <div
                    key={item.id}
                    data-testid="tier-board-card"
                    data-item-id={item.id}
                    data-rank={rank}
                    data-tier={bucket.label}
                    className={`group relative flex items-center gap-2 rounded-xl border bg-slate-900/90 px-2.5 py-2 text-xs transition ${
                      isNew
                        ? 'border-sky-400 ring-2 ring-sky-400/40'
                        : `${bucket.style.borderAccent} hover:border-slate-600`
                    } ${onSelectItem ? 'hover:bg-slate-800/90' : ''} max-w-full`}
                  >
                    <div
                      onClick={onSelectItem ? () => onSelectItem(entry) : undefined}
                      role={onSelectItem ? 'button' : undefined}
                      tabIndex={onSelectItem ? 0 : undefined}
                      onKeyDown={
                        onSelectItem
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onSelectItem(entry);
                              }
                            }
                          : undefined
                      }
                      className={`flex items-center gap-2 min-w-0 ${
                        onSelectItem ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 rounded-lg' : ''
                      }`}
                    >
                      {item.image ? (
                        <img
                          src={item.image}
                          alt={item.title}
                          loading="lazy"
                          className="h-10 w-10 rounded-lg object-cover border border-slate-800 shrink-0 bg-slate-950"
                        />
                      ) : item.flag ? (
                        <span
                          className="h-9 w-9 rounded-lg border border-slate-800 bg-slate-950/90 flex items-center justify-center text-lg shrink-0 select-none"
                          aria-hidden="true"
                        >
                          {item.flag}
                        </span>
                      ) : null}

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-slate-100 truncate max-w-[160px] sm:max-w-[190px]">
                            {item.title}
                          </span>
                        </div>
                        {(metaLabel || isNew) && (
                          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-400 truncate max-w-[195px]">
                            {metaLabel && <span className="truncate font-mono">{metaLabel}</span>}
                            {isNew && (
                              <span className="px-1 py-0.5 rounded bg-sky-500/20 text-sky-300 font-mono text-[10px]">
                                NEW
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {interactive && (
                      <div className="flex items-center gap-0.5 ml-1 shrink-0">
                        {onMoveItem && (
                          <>
                            <button
                              type="button"
                              aria-label={`Move ${item.title} higher`}
                              disabled={index === 0}
                              onClick={() => onMoveItem(index, index - 1)}
                              className="p-2 sm:p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition"
                            >
                              <ChevronLeft className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${item.title} lower`}
                              disabled={index >= totalItems - 1}
                              onClick={() => onMoveItem(index, index + 1)}
                              className="p-2 sm:p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition"
                            >
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {onEditItem && (
                          <button
                            type="button"
                            aria-label={`Edit ${item.title}`}
                            onClick={() => onEditItem(item)}
                            className="p-2 sm:p-1 rounded-md text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
