export type DistributionId = 'normal' | 'uniform' | 'pyramid' | 'generous' | 'harsh';

export interface RankedItem {
  id: string;
  title: string;
  details?: string;
  image?: string;
  date?: string;
  city?: string;
  country?: string;
  createdAt: number;
  /** Optional display enhancements used by Travel Tier List views */
  flag?: string;
  tag?: string;
  subtitle?: string;
  nights?: number;
  sourceId?: string;
}

export interface TierConfig {
  tierCount: number; // 3..7
  distribution: DistributionId;
  /** Normal distribution spread half-width z in [1.2, 2.8], default 2.0 */
  spreadZ: number;
  /** Pyramid growth ratio r in [1.3, 2.5], default 1.75 */
  pyramidRatio: number;
  /** Optional user-customized labels for each tier index (0..tierCount-1) */
  customLabels?: string[];
}

export interface TierStyleToken {
  labelKey: string;
  railBg: string;
  railText: string;
  badgeBg: string;
  badgeText: string;
  borderAccent: string;
  hex: string;
  hexText: string;
}

export interface TierAssignment<T extends RankedItem = RankedItem> {
  item: T;
  /** 1-based rank (#1..#N) */
  rank: number;
  /** 0-based index (0..N-1) */
  index: number;
  /** 0-based tier index (0..K-1) */
  tierIndex: number;
  /** Resolved display label (e.g. 'S', 'A', or custom label) */
  tierLabel: string;
  /** Visual style token for the tier */
  style: TierStyleToken;
}

export interface TierBucket<T extends RankedItem = RankedItem> {
  tierIndex: number;
  label: string;
  defaultLabel: string;
  style: TierStyleToken;
  count: number;
  percentage: number;
  items: TierAssignment<T>[];
}

export interface TierComputationResult<T extends RankedItem = RankedItem> {
  buckets: TierBucket<T>[];
  assignments: TierAssignment<T>[];
  labels: string[];
  counts: number[];
  total: number;
}
