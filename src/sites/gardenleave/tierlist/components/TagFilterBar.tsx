import React from 'react';
import { Tag } from 'lucide-react';
import { ExperienceTagOption } from '../storeUtils';

interface TagFilterBarProps {
  options: readonly ExperienceTagOption[];
  selectedTag: string | null;
  totalCount: number;
  onSelectTag: (nextTag: string | null) => void;
}

export const TagFilterBar: React.FC<TagFilterBarProps> = ({
  options,
  selectedTag,
  totalCount,
  onSelectTag,
}) => {
  if (options.length === 0) return null;

  return (
    <section
      data-testid="experience-tag-filter"
      aria-label="Filter experiences by tag"
      className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
    >
      <Tag className="h-3.5 w-3.5 text-slate-500 shrink-0 mr-0.5" aria-hidden="true" />

      <button
        type="button"
        aria-pressed={selectedTag === null}
        onClick={() => onSelectTag(null)}
        className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
          selectedTag === null
            ? 'bg-sky-500/20 text-sky-200 border-sky-500/45 shadow-sm'
            : 'bg-slate-900/75 text-slate-400 border-slate-800/90 hover:text-slate-200 hover:bg-slate-800/80'
        }`}
      >
        <span>All</span>
        <span className="font-mono text-[11px] opacity-75 tabular-nums">{totalCount}</span>
      </button>

      {options.map((opt) => {
        const isSelected = selectedTag === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelectTag(isSelected ? null : opt.value)}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
              isSelected
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/45 shadow-sm'
                : 'bg-slate-900/75 text-slate-400 border-slate-800/90 hover:text-slate-200 hover:bg-slate-800/80'
            }`}
          >
            <span>{opt.label}</span>
            <span className="font-mono text-[11px] opacity-75 tabular-nums">{opt.count}</span>
          </button>
        );
      })}
    </section>
  );
};
