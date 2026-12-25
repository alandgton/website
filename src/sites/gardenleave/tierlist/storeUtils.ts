import React from 'react';
import { Globe, MapPin, Sparkles } from 'lucide-react';
import { normalizeDistributionId } from '../../tiers/core/tierDistributions';
import { EXPERIENCE_TAGS, RankedItem, TierConfig } from '../../tiers/core/types';
import {
  DEFAULT_CATEGORY_CONFIGS,
  TierListCategory,
  TierListCategoryData,
} from './types';

export const CATEGORY_TABS: Array<{
  id: TierListCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'cities', label: 'Cities', icon: MapPin },
  { id: 'countries', label: 'Countries', icon: Globe },
  { id: 'experiences', label: 'Experiences', icon: Sparkles },
];

export function createEmptyStore(): Record<TierListCategory, TierListCategoryData> {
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

export function cloneTierConfig(cfg: TierConfig): TierConfig {
  return {
    ...cfg,
    distribution: normalizeDistributionId(cfg.distribution),
    ...(cfg.customLabels ? { customLabels: [...cfg.customLabels] } : {}),
  };
}

export function cloneCategoryData(data: TierListCategoryData): TierListCategoryData {
  return {
    ...data,
    tierConfig: cloneTierConfig(data.tierConfig),
    items: data.items.map((item) => ({ ...item })),
  };
}

export function cloneStore(
  store: Record<TierListCategory, TierListCategoryData>
): Record<TierListCategory, TierListCategoryData> {
  return {
    cities: cloneCategoryData(store.cities),
    countries: cloneCategoryData(store.countries),
    experiences: cloneCategoryData(store.experiences),
  };
}

export function configsEqual(a: TierConfig, b: TierConfig): boolean {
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

export function itemsEqual(a: RankedItem[], b: RankedItem[]): boolean {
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

export function categoriesEqual(a: TierListCategoryData, b: TierListCategoryData): boolean {
  if (!configsEqual(a.tierConfig, b.tierConfig)) return false;
  return itemsEqual(a.items, b.items);
}

export const UNTAGGED_TAG_FILTER = '__untagged__';

export interface ExperienceTagOption {
  value: string;
  label: string;
  count: number;
}

export function deriveExperienceTagOptions(items: readonly RankedItem[]): ExperienceTagOption[] {
  const counts = new Map<string, number>();
  let untaggedCount = 0;

  for (const item of items) {
    const normalized = item.tag?.trim() ?? '';
    if (normalized) {
      counts.set(normalized, (counts.get(normalized) ?? 0) + 1);
    } else {
      untaggedCount += 1;
    }
  }

  if (counts.size === 0) {
    return [];
  }

  const options: ExperienceTagOption[] = [];
  const added = new Set<string>();

  for (const preset of EXPERIENCE_TAGS) {
    const count = counts.get(preset);
    if (count) {
      options.push({ value: preset, label: preset, count });
      added.add(preset);
    }
  }

  const customTags = Array.from(counts.keys())
    .filter((tag) => !added.has(tag))
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

  for (const custom of customTags) {
    options.push({ value: custom, label: custom, count: counts.get(custom) ?? 0 });
  }

  if (untaggedCount > 0) {
    options.push({ value: UNTAGGED_TAG_FILTER, label: 'Untagged', count: untaggedCount });
  }

  return options;
}

export function matchesExperienceTag(item: RankedItem, selectedTag: string | null): boolean {
  if (!selectedTag) return true;
  const normalized = item.tag?.trim() ?? '';
  if (selectedTag === UNTAGGED_TAG_FILTER) {
    return normalized.length === 0;
  }
  return normalized === selectedTag;
}

export function resolveExperienceTagFilter(
  candidate: string | null,
  options: readonly ExperienceTagOption[]
): string | null {
  if (!candidate || options.length === 0) return null;
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const match = options.find(
    (opt) => opt.value.toLowerCase() === lower || opt.label.toLowerCase() === lower
  );
  return match ? match.value : null;
}

export function slugifyTagForFilename(label: string): string {
  const slug = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'filtered';
}

export function readInitialCategory(): TierListCategory {
  if (typeof window === 'undefined') return 'cities';
  const param = new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase();
  if (param === 'countries' || param === 'experiences' || param === 'cities') {
    return param;
  }
  return 'cities';
}

export function readInitialTag(initialCategory: TierListCategory): string | null {
  if (typeof window === 'undefined' || initialCategory !== 'experiences') return null;
  const param = new URLSearchParams(window.location.search).get('tag')?.trim();
  return param || null;
}
