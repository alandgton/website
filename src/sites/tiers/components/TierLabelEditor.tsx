import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCcw, Tags } from 'lucide-react';
import { getDefaultLabelsForCount, resolveTierLabels } from '../core/tierDistributions';

interface TierLabelEditorProps {
  tierCount: number;
  customLabels?: string[];
  onChangeLabels: (labels: string[] | undefined) => void;
}

export const TierLabelEditor: React.FC<TierLabelEditorProps> = ({
  tierCount,
  customLabels,
  onChangeLabels,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const defaults = getDefaultLabelsForCount(tierCount);
  const resolved = resolveTierLabels(tierCount, customLabels);

  useLayoutEffect(() => {
    if (!isOpen || !panelRef.current || !popoverRef.current) return;
    const panel = panelRef.current;
    const anchor = popoverRef.current.getBoundingClientRect();
    const panelW = panel.offsetWidth || 240;
    const viewportW = window.innerWidth;
    const edgePad = 12;
    // Default right-aligned with anchor; clamp shift so it never clips left or right
    let offsetLeft = anchor.width - panelW;
    const absLeft = anchor.left + offsetLeft;
    if (absLeft < edgePad) {
      offsetLeft += edgePad - absLeft;
    } else if (absLeft + panelW > viewportW - edgePad) {
      offsetLeft -= absLeft + panelW - (viewportW - edgePad);
    }
    panel.style.left = `${offsetLeft}px`;
    panel.style.right = 'auto';
  }, [isOpen, tierCount]);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const handleLabelChange = (idx: number, val: string) => {
    const next = [...resolved];
    next[idx] = val;
    onChangeLabels(next);
  };

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
          isOpen || (customLabels && customLabels.length > 0)
            ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
            : 'border-slate-700/90 bg-slate-950 text-slate-300 hover:text-white hover:bg-slate-800'
        }`}
      >
        <Tags className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Labels</span>
      </button>

      {isOpen && (
        <div
          ref={panelRef}
          className="absolute left-0 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-800 bg-slate-900/95 p-3 shadow-2xl backdrop-blur-md z-40 space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Customize Tier Labels</span>
            <button
              type="button"
              onClick={() => onChangeLabels(undefined)}
              title="Reset to default S/A/B/C labels"
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-sky-300 transition"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <div className="space-y-1.5">
            {defaults.map((def, idx) => (
              <label key={`${tierCount}-${idx}`} className="flex items-center gap-2 text-xs">
                <span className="w-7 font-mono text-slate-400 text-right shrink-0">{def}</span>
                <input
                  type="text"
                  maxLength={24}
                  value={customLabels?.[idx] ?? def}
                  onChange={(e) => handleLabelChange(idx, e.target.value)}
                  placeholder={def}
                  className="flex-1 min-w-0 rounded-lg border border-slate-700/90 bg-slate-950 px-2 py-1 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                />
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
