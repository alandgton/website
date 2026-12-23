import {
  DistributionId,
  RankedItem,
  TierAssignment,
  TierBucket,
  TierComputationResult,
  TierConfig,
  TierStyleToken,
} from './types';

export const MIN_TIER_COUNT = 3;
export const MAX_TIER_COUNT = 7;

export const DEFAULT_TIER_CONFIG: TierConfig = {
  tierCount: 5,
  distribution: 'normal',
  spreadZ: 2.0,
  pyramidRatio: 1.75,
};

export const DEFAULT_TIER_LABELS: Record<number, string[]> = {
  3: ['S', 'A', 'B'],
  4: ['S', 'A', 'B', 'C'],
  5: ['S', 'A', 'B', 'C', 'D'],
  6: ['S', 'A', 'B', 'C', 'D', 'F'],
  7: ['S+', 'S', 'A', 'B', 'C', 'D', 'F'],
};

export interface DistributionMeta {
  id: DistributionId;
  label: string;
  shortLabel: string;
  description: string;
  param?: {
    key: 'spreadZ' | 'pyramidRatio';
    label: string;
    min: number;
    max: number;
    step: number;
    defaultValue: number;
  };
}

export const DISTRIBUTION_META: Record<DistributionId, DistributionMeta> = {
  normal: {
    id: 'normal',
    label: 'Bell Curve',
    shortLabel: 'Normal',
    description:
      'Clusters most items in the middle tiers while keeping the top and bottom tiers rare.',
    param: {
      key: 'spreadZ',
      label: 'Spread z',
      min: 1.2,
      max: 2.8,
      step: 0.1,
      defaultValue: 2.0,
    },
  },
  uniform: {
    id: 'uniform',
    label: 'Uniform',
    shortLabel: 'Uniform',
    description:
      'Splits the ranked list evenly so every tier holds roughly the same number of items.',
  },
  pyramid: {
    id: 'pyramid',
    label: 'Pyramid',
    shortLabel: 'Pyramid',
    description:
      'Keeps the top tier ultra-exclusive while widening each lower tier exponentially.',
    param: {
      key: 'pyramidRatio',
      label: 'Steepness r',
      min: 1.3,
      max: 2.5,
      step: 0.05,
      defaultValue: 1.75,
    },
  },
  generous: {
    id: 'generous',
    label: 'Generous',
    shortLabel: 'Generous',
    description:
      'Skews upward into A and B tiers with only a small tail at the bottom.',
  },
  harsh: {
    id: 'harsh',
    label: 'Harsh',
    shortLabel: 'Harsh',
    description:
      'Skews downward into C and D tiers, making S and A tiers hard to earn.',
  },
};

export const DISTRIBUTION_LIST: DistributionMeta[] = [
  DISTRIBUTION_META.normal,
  DISTRIBUTION_META.uniform,
  DISTRIBUTION_META.pyramid,
  DISTRIBUTION_META.generous,
  DISTRIBUTION_META.harsh,
];

const TIER_STYLE_BY_KEY: Record<string, TierStyleToken> = {
  'S+': {
    labelKey: 'S+',
    railBg: 'bg-fuchsia-500',
    railText: 'text-white',
    badgeBg: 'bg-fuchsia-500/20',
    badgeText: 'text-fuchsia-300',
    borderAccent: 'border-fuchsia-500/40',
    hex: '#d946ef',
    hexText: '#ffffff',
  },
  S: {
    labelKey: 'S',
    railBg: 'bg-amber-400',
    railText: 'text-slate-950',
    badgeBg: 'bg-amber-400/20',
    badgeText: 'text-amber-300',
    borderAccent: 'border-amber-400/40',
    hex: '#fbbf24',
    hexText: '#060913',
  },
  A: {
    labelKey: 'A',
    railBg: 'bg-rose-500',
    railText: 'text-white',
    badgeBg: 'bg-rose-500/20',
    badgeText: 'text-rose-300',
    borderAccent: 'border-rose-500/40',
    hex: '#f43f5e',
    hexText: '#ffffff',
  },
  B: {
    labelKey: 'B',
    railBg: 'bg-sky-500',
    railText: 'text-slate-950',
    badgeBg: 'bg-sky-500/20',
    badgeText: 'text-sky-300',
    borderAccent: 'border-sky-500/40',
    hex: '#38bdf8',
    hexText: '#060913',
  },
  C: {
    labelKey: 'C',
    railBg: 'bg-emerald-500',
    railText: 'text-slate-950',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    borderAccent: 'border-emerald-500/40',
    hex: '#10b981',
    hexText: '#060913',
  },
  D: {
    labelKey: 'D',
    railBg: 'bg-indigo-500',
    railText: 'text-white',
    badgeBg: 'bg-indigo-500/20',
    badgeText: 'text-indigo-300',
    borderAccent: 'border-indigo-500/40',
    hex: '#6366f1',
    hexText: '#ffffff',
  },
  F: {
    labelKey: 'F',
    railBg: 'bg-slate-600',
    railText: 'text-slate-100',
    badgeBg: 'bg-slate-600/30',
    badgeText: 'text-slate-300',
    borderAccent: 'border-slate-600/50',
    hex: '#475569',
    hexText: '#f1f5f9',
  },
};

export function clampTierCount(k: number): number {
  return Math.max(MIN_TIER_COUNT, Math.min(MAX_TIER_COUNT, Math.round(k)));
}

export function getDefaultLabelsForCount(k: number): string[] {
  const clamped = clampTierCount(k);
  return [...(DEFAULT_TIER_LABELS[clamped] ?? DEFAULT_TIER_LABELS[5])];
}

export function resolveTierLabels(k: number, customLabels?: string[]): string[] {
  const defaults = getDefaultLabelsForCount(k);
  if (!customLabels || customLabels.length === 0) return defaults;
  return defaults.map((def, i) => {
    const candidate = customLabels[i]?.trim();
    return candidate ? candidate : def;
  });
}

export function getTierStyle(defaultLabel: string): TierStyleToken {
  return TIER_STYLE_BY_KEY[defaultLabel] ?? TIER_STYLE_BY_KEY.C;
}

/**
 * Abramowitz & Stegun 7.1.26 error function approximation (max error ~1.5e-7).
 */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t);
  return sign * (1 - poly * Math.exp(-ax * ax));
}

/** Standard normal cumulative distribution function Φ(x). */
export function normalCdf(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

/**
 * Computes raw non-negative tier weights for K tiers under the selected statistical distribution.
 */
export function computeDistributionWeights(
  k: number,
  distribution: DistributionId,
  spreadZ: number = DEFAULT_TIER_CONFIG.spreadZ,
  pyramidRatio: number = DEFAULT_TIER_CONFIG.pyramidRatio
): number[] {
  const count = clampTierCount(k);
  const safeZ = Math.max(0.5, Math.min(4.0, Number.isFinite(spreadZ) ? spreadZ : 2.0));
  const safeR = Math.max(1.05, Math.min(4.0, Number.isFinite(pyramidRatio) ? pyramidRatio : 1.75));

  const weights: number[] = [];
  for (let i = 0; i < count; i++) {
    switch (distribution) {
      case 'normal': {
        const a = -safeZ + (2 * safeZ * i) / count;
        const b = -safeZ + (2 * safeZ * (i + 1)) / count;
        weights.push(Math.max(1e-9, normalCdf(b) - normalCdf(a)));
        break;
      }
      case 'uniform': {
        weights.push(1 / count);
        break;
      }
      case 'pyramid': {
        weights.push(Math.pow(safeR, i));
        break;
      }
      case 'generous': {
        // Beta-like PDF peaking in upper-middle tiers (A/B) with rare bottom tail
        const u = (i + 0.5) / count;
        weights.push(Math.max(1e-9, Math.pow(u, 1.1) * Math.pow(1 - u, 2.6)));
        break;
      }
      case 'harsh': {
        // Mirror image of generous: peaks in lower-middle tiers (C/D), rare S/A
        const u = 1 - (i + 0.5) / count;
        weights.push(Math.max(1e-9, Math.pow(u, 1.1) * Math.pow(1 - u, 2.6)));
        break;
      }
      default: {
        weights.push(1 / count);
      }
    }
  }

  return weights;
}

/**
 * Maps N ordered items across K tiers using the Largest Remainder (Hamilton) method.
 * Guarantee: sum(counts) === N for every N >= 0 and 3 <= K <= 7.
 */
export function apportionTierCounts(
  n: number,
  k: number,
  distribution: DistributionId,
  spreadZ: number = DEFAULT_TIER_CONFIG.spreadZ,
  pyramidRatio: number = DEFAULT_TIER_CONFIG.pyramidRatio
): number[] {
  const tierCount = clampTierCount(k);
  const itemCount = Math.max(0, Math.floor(n));
  if (itemCount === 0) {
    return new Array<number>(tierCount).fill(0);
  }

  const weights = computeDistributionWeights(tierCount, distribution, spreadZ, pyramidRatio);
  const sumW = weights.reduce((acc, w) => acc + w, 0);
  const exact = weights.map((w) => (w / sumW) * itemCount);
  const counts = exact.map((val) => Math.floor(val));
  const remainder = itemCount - counts.reduce((acc, c) => acc + c, 0);

  const center = (tierCount - 1) / 2;
  const isSymmetric = distribution === 'normal' || distribution === 'uniform';

  const order = Array.from({ length: tierCount }, (_, idx) => idx).sort((a, b) => {
    const fracDiff = exact[b] - counts[b] - (exact[a] - counts[a]);
    if (Math.abs(fracDiff) > 1e-10) {
      return fracDiff;
    }
    if (isSymmetric) {
      const distDiff = Math.abs(a - center) - Math.abs(b - center);
      if (Math.abs(distDiff) > 1e-10) return distDiff;
    }
    return a - b;
  });

  for (let i = 0; i < remainder; i++) {
    counts[order[i % tierCount]] += 1;
  }

  return counts;
}

/**
 * Assigns an ordered array of items (#1..#N) into statistical tier buckets.
 */
export function assignItemsToTiers<T extends RankedItem>(
  items: readonly T[],
  config: Partial<TierConfig> = {}
): TierComputationResult<T> {
  const tierCount = clampTierCount(config.tierCount ?? DEFAULT_TIER_CONFIG.tierCount);
  const distribution = config.distribution ?? DEFAULT_TIER_CONFIG.distribution;
  const spreadZ = config.spreadZ ?? DEFAULT_TIER_CONFIG.spreadZ;
  const pyramidRatio = config.pyramidRatio ?? DEFAULT_TIER_CONFIG.pyramidRatio;

  const defaultLabels = getDefaultLabelsForCount(tierCount);
  const labels = resolveTierLabels(tierCount, config.customLabels);
  const counts = apportionTierCounts(items.length, tierCount, distribution, spreadZ, pyramidRatio);

  const assignments: TierAssignment<T>[] = [];
  const buckets: TierBucket<T>[] = [];
  let cursor = 0;

  for (let t = 0; t < tierCount; t++) {
    const bucketCount = counts[t];
    const style = getTierStyle(defaultLabels[t]);
    const bucketItems: TierAssignment<T>[] = [];

    for (let c = 0; c < bucketCount; c++) {
      const item = items[cursor];
      if (!item) break;
      const entry: TierAssignment<T> = {
        item,
        rank: cursor + 1,
        index: cursor,
        tierIndex: t,
        tierLabel: labels[t],
        style,
      };
      assignments.push(entry);
      bucketItems.push(entry);
      cursor += 1;
    }

    buckets.push({
      tierIndex: t,
      label: labels[t],
      defaultLabel: defaultLabels[t],
      style,
      count: bucketItems.length,
      percentage: items.length > 0 ? Math.round((bucketItems.length / items.length) * 100) : 0,
      items: bucketItems,
    });
  }

  return {
    buckets,
    assignments,
    labels,
    counts,
    total: items.length,
  };
}

/**
 * Computes the middle insertion index `Math.floor(N / 2)` per SPEC.md §3.2.
 */
export function getMiddleInsertIndex(length: number): number {
  return Math.floor(Math.max(0, length) / 2);
}
