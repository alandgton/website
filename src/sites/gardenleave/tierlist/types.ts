import { RankedItem, TierConfig } from '../../tiers/core/types';

export type TierListCategory = 'cities' | 'countries' | 'experiences';

export const TIERLIST_CATEGORIES: readonly TierListCategory[] = [
  'cities',
  'countries',
  'experiences',
] as const;

export const DEFAULT_CATEGORY_CONFIGS: Record<TierListCategory, TierConfig> = {
  cities: {
    tierCount: 5,
    distribution: 'normal',
    spreadZ: 2.0,
    pyramidRatio: 1.75,
  },
  countries: {
    tierCount: 5,
    distribution: 'normal',
    spreadZ: 2.0,
    pyramidRatio: 1.75,
  },
  experiences: {
    tierCount: 5,
    distribution: 'pyramid',
    spreadZ: 2.0,
    pyramidRatio: 1.65,
  },
};

export interface TierListCategoryData {
  category: TierListCategory;
  tierConfig: TierConfig;
  items: RankedItem[];
  version: number;
  updatedAt: string;
}

export interface TierListApiResponse {
  categories: Record<TierListCategory, TierListCategoryData>;
  authenticated: boolean;
}

export interface SaveTierListRequest {
  category: TierListCategory;
  expectedVersion: number;
  tierConfig: TierConfig;
  items: RankedItem[];
}

export interface SaveTierListResponse {
  ok: true;
  category: TierListCategory;
  version: number;
  updatedAt: string;
  tierConfig: TierConfig;
  items: RankedItem[];
}

export interface TierListRevision {
  id: number;
  category: TierListCategory;
  version: number;
  tierConfig: TierConfig;
  items: RankedItem[];
  createdAt: string;
}
