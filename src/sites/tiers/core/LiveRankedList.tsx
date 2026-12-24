import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Pencil, Trash2 } from 'lucide-react';
import { RankedItem, TierAssignment } from './types';

interface LiveRankedListProps {
  assignments: readonly TierAssignment<RankedItem>[];
  highlightItemId?: string | null;
  readOnly?: boolean;
  onMoveItem?: (fromIndex: number, toIndex: number) => void;
  onEditItem?: (item: RankedItem) => void;
  onDeleteItem?: (itemId: string) => void;
}

interface ActiveDragState {
  itemId: string;
  title: string;
}

const EDGE_SCROLL_ZONE_PX = 84;
const MAX_SCROLL_SPEED_PX = 16;

export const LiveRankedList: React.FC<LiveRankedListProps> = ({
  assignments,
  highlightItemId = null,
  readOnly = false,
  onMoveItem,
  onEditItem,
  onDeleteItem,
}) => {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [dragState, setDragState] = useState<ActiveDragState | null>(null);

  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragIndexRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);
  const pointerYRef = useRef<number>(0);
  const autoScrollRafRef = useRef<number | null>(null);
  const assignmentsRef = useRef(assignments);
  assignmentsRef.current = assignments;

  const isDragging = !readOnly && dragState !== null;

  const setRowRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      rowRefs.current.set(id, el);
    } else {
      rowRefs.current.delete(id);
    }
  }, []);

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const evaluateReorderAtY = useCallback(
    (clientY: number) => {
      if (!onMoveItem) return;
      const activeIdx = dragIndexRef.current;
      if (activeIdx === null) return;

      const list = assignmentsRef.current;
      let targetIdx = activeIdx;

      for (let i = activeIdx - 1; i >= 0; i--) {
        const el = rowRefs.current.get(list[i].item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (clientY < rect.top + rect.height / 2) {
          targetIdx = i;
        } else {
          break;
        }
      }

      if (targetIdx === activeIdx) {
        for (let i = activeIdx + 1; i < list.length; i++) {
          const el = rowRefs.current.get(list[i].item.id);
          if (!el) continue;
          const rect = el.getBoundingClientRect();
          if (clientY > rect.top + rect.height / 2) {
            targetIdx = i;
          } else {
            break;
          }
        }
      }

      if (targetIdx !== activeIdx) {
        dragIndexRef.current = targetIdx;
        onMoveItem(activeIdx, targetIdx);
      }
    },
    [onMoveItem]
  );

  useEffect(() => {
    if (!isDragging) {
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
      return;
    }

    const tick = () => {
      const y = pointerYRef.current;
      const vh = window.innerHeight;
      let delta = 0;

      if (y < EDGE_SCROLL_ZONE_PX) {
        const ratio = Math.min(1, (EDGE_SCROLL_ZONE_PX - y) / EDGE_SCROLL_ZONE_PX);
        delta = -Math.ceil(ratio * MAX_SCROLL_SPEED_PX);
      } else if (y > vh - EDGE_SCROLL_ZONE_PX) {
        const ratio = Math.min(1, (y - (vh - EDGE_SCROLL_ZONE_PX)) / EDGE_SCROLL_ZONE_PX);
        delta = Math.ceil(ratio * MAX_SCROLL_SPEED_PX);
      }

      if (delta !== 0) {
        window.scrollBy(0, delta);
        evaluateReorderAtY(y);
      }
      autoScrollRafRef.current = window.requestAnimationFrame(tick);
    };

    autoScrollRafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (autoScrollRafRef.current !== null) {
        window.cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
    };
  }, [isDragging, evaluateReorderAtY]);

  const endDrag = useCallback((pointerId?: number) => {
    if (
      pointerId !== undefined &&
      dragPointerIdRef.current !== null &&
      pointerId !== dragPointerIdRef.current
    ) {
      return;
    }
    dragIndexRef.current = null;
    dragPointerIdRef.current = null;
    setDragState(null);
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const handlePointerMove = (e: PointerEvent) => {
      if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) {
        return;
      }
      pointerYRef.current = e.clientY;
      evaluateReorderAtY(e.clientY);
    };
    const handlePointerUp = (e: PointerEvent) => endDrag(e.pointerId);

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [isDragging, endDrag, evaluateReorderAtY]);

  const startHandleDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    entry: TierAssignment<RankedItem>
  ) => {
    if (readOnly || !onMoveItem) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (dragPointerIdRef.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events without an active pointerId
    }
    dragPointerIdRef.current = e.pointerId;
    dragIndexRef.current = entry.index;
    pointerYRef.current = e.clientY;
    setDragState({
      itemId: entry.item.id,
      title: entry.item.title,
    });
  };

  const activeDraggedEntry =
    !readOnly && dragState
      ? assignments.find((a) => a.item.id === dragState.itemId) ?? null
      : null;

  return (
    <div
      data-testid={readOnly ? 'showcase-ranked-list' : 'live-ranked-list'}
      className="space-y-1.5 relative"
    >
      {assignments.map((entry, idx) => {
        const { item, rank, index, tierIndex, tierLabel, style } = entry;
        const prevTierIndex = idx > 0 ? assignments[idx - 1].tierIndex : -1;
        const showTierDivider = tierIndex !== prevTierIndex;
        const isHighlighted = !readOnly && highlightItemId === item.id;
        const isDraggingThis = !readOnly && dragState?.itemId === item.id;
        const isExpanded = expandedIds.has(item.id);

        const locationStr = [item.city, item.country]
          .filter((v, i, arr) => Boolean(v) && v !== item.title && arr.indexOf(v) === i)
          .join(readOnly ? ' · ' : ', ');
        const metaLine = [
          locationStr,
          item.date,
          readOnly && item.subtitle && item.subtitle !== item.date && item.subtitle !== item.tag
            ? item.subtitle
            : null,
        ]
          .filter(Boolean)
          .join(' · ');

        return (
          <React.Fragment key={item.id}>
            {showTierDivider && (
              <div
                data-testid={`list-tier-divider-${tierIndex}`}
                className="flex items-center gap-2.5 pt-2.5 pb-0.5 px-1 select-none"
              >
                <span
                  className={`rounded-lg px-2 py-0.5 text-xs font-bold ${style.railBg} ${style.railText}`}
                >
                  Tier {tierLabel}
                </span>
                <span className="flex-1 h-px bg-slate-800/90" aria-hidden="true" />
              </div>
            )}

            <div
              ref={readOnly ? undefined : (el) => setRowRef(item.id, el)}
              data-testid={readOnly ? 'showcase-list-row' : 'ranked-list-row'}
              data-item-id={item.id}
              data-rank={rank}
              data-tier={tierLabel}
              tabIndex={readOnly ? undefined : 0}
              onKeyDown={
                readOnly || !onMoveItem
                  ? undefined
                  : (e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'ArrowUp' && index > 0) {
                        e.preventDefault();
                        onMoveItem(index, index - 1);
                      } else if (e.key === 'ArrowDown' && index < assignments.length - 1) {
                        e.preventDefault();
                        onMoveItem(index, index + 1);
                      }
                    }
              }
              className={`rounded-xl border ${
                readOnly
                  ? 'bg-slate-900/80 px-3 py-2.5 gap-3 border-slate-800/90 hover:border-slate-700'
                  : `bg-slate-900/85 px-2 sm:px-3 py-2 gap-2 sm:gap-2.5 focus:outline-none focus:ring-2 focus:ring-sky-500/50 ${
                      isDraggingThis
                        ? 'border-sky-400 bg-sky-950/40 ring-2 ring-sky-400/40 shadow-lg'
                        : isHighlighted
                          ? 'border-sky-400 ring-2 ring-sky-400/45 shadow-lg shadow-sky-500/10'
                          : 'border-slate-800/90 hover:border-slate-700'
                    }`
              } flex items-center transition`}
            >
              {!readOnly && onMoveItem && (
                <button
                  type="button"
                  data-testid="drag-handle"
                  aria-label={`Drag to reorder ${item.title}`}
                  title="Drag to reorder"
                  onPointerDown={(e) => startHandleDrag(e, entry)}
                  className="touch-none min-w-[44px] min-h-[44px] -ml-1 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/90 active:cursor-grabbing cursor-grab shrink-0 select-none transition"
                >
                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <div
                data-testid={readOnly ? undefined : 'row-tier-badge'}
                className={`h-8 min-w-[2rem] px-1.5 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 select-none ${style.railBg} ${style.railText}`}
              >
                {tierLabel}
              </div>

              <span
                data-testid={readOnly ? undefined : 'row-rank'}
                className="font-mono text-xs text-slate-400 w-7 text-right tabular-nums shrink-0 select-none"
              >
                #{rank}
              </span>

              {item.image ? (
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="h-10 w-10 rounded-lg object-cover border border-slate-800 bg-slate-950 shrink-0"
                />
              ) : item.flag ? (
                <span
                  className="h-9 w-9 rounded-lg border border-slate-800 bg-slate-950/90 flex items-center justify-center text-lg shrink-0 select-none"
                  aria-hidden="true"
                >
                  {item.flag}
                </span>
              ) : null}

              <div className="flex-1 min-w-0 py-0.5">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    data-testid={readOnly ? undefined : 'row-title'}
                    className="font-semibold text-sm text-slate-100 truncate"
                  >
                    {item.title}
                  </span>
                  {item.tag && (
                    <span className="rounded-md border border-slate-700/80 bg-slate-800/70 px-1.5 py-0.5 text-[11px] font-mono text-slate-300 shrink-0">
                      {item.tag}
                    </span>
                  )}
                  {isHighlighted && (
                    <span
                      data-testid="new-mid-pill"
                      className="rounded-md bg-sky-500/20 border border-sky-400/45 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-sky-300 shrink-0"
                    >
                      NEW · MID
                    </span>
                  )}
                </div>

                {metaLine && (
                  <div className="text-xs font-mono text-slate-400 truncate mt-0.5">
                    {metaLine}
                  </div>
                )}

                {item.details &&
                  (readOnly ? (
                    <p className="text-xs text-slate-300/90 mt-1 leading-relaxed">
                      {item.details}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(item.id)}
                      className="mt-1 text-left text-xs text-slate-300/90 hover:text-slate-100 block max-w-full"
                      title={isExpanded ? 'Collapse details' : 'Expand details'}
                    >
                      <span
                        className={isExpanded ? 'whitespace-pre-wrap break-words' : 'line-clamp-2'}
                      >
                        {item.details}
                      </span>
                    </button>
                  ))}
              </div>

              {!readOnly && (onMoveItem || onEditItem || onDeleteItem) && (
                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  {onMoveItem && (
                    <div className="flex flex-col sm:flex-row items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Move ${item.title} up`}
                        disabled={index === 0}
                        onClick={() => onMoveItem(index, index - 1)}
                        className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition"
                      >
                        <ChevronUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${item.title} down`}
                        disabled={index >= assignments.length - 1}
                        onClick={() => onMoveItem(index, index + 1)}
                        className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-25 transition"
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {onEditItem && (
                    <button
                      type="button"
                      aria-label={`Edit ${item.title}`}
                      onClick={() => onEditItem(item)}
                      className="p-2 sm:p-1.5 rounded-lg text-slate-400 hover:text-sky-300 hover:bg-slate-800 transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  {onDeleteItem && (
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => onDeleteItem(item.id)}
                      className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-slate-800 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}

      {dragState && activeDraggedEntry && (
        <div
          data-testid="drag-indicator-pill"
          className="pointer-events-none fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-sky-400/60 bg-slate-900/95 px-3.5 py-2 shadow-2xl backdrop-blur-md flex items-center gap-2 text-xs max-w-[calc(100vw-2rem)]"
        >
          <span className="font-mono font-bold text-sky-300">
            #{activeDraggedEntry.rank} · {activeDraggedEntry.tierLabel}
          </span>
          <span className="text-slate-100 font-semibold truncate max-w-[200px]">
            {dragState.title}
          </span>
        </div>
      )}
    </div>
  );
};
