import React from 'react';
import { Globe, MapPin, Sparkles } from 'lucide-react';
import { normalizeDistributionId } from '../../tiers/core/tierDistributions';
import { RankedItem, TierConfig } from '../../tiers/core/types';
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

export function readInitialCategory(): TierListCategory {
  if (typeof window === 'undefined') return 'cities';
  const param = new URLSearchParams(window.location.search).get('tab')?.trim().toLowerCase();
  if (param === 'countries' || param === 'experiences' || param === 'cities') {
    return param;
  }
  return 'cities';
}
