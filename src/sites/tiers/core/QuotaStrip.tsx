import React from 'react';
import {
  DISTRIBUTION_LIST,
  DISTRIBUTION_META,
  MAX_TIER_COUNT,
  MIN_TIER_COUNT,
} from './tierDistributions';
import { DistributionId, TierBucket, TierConfig } from './types';

interface QuotaStripProps {
  buckets: readonly TierBucket[];
  total: number;
}

/**
 * Compact proportional tier bar + live per-tier quota counts.
 */
export const QuotaStrip: React.FC<QuotaStripProps> = ({ buckets, total }) => {
  return (
    <div data-testid="quota-strip" className="space-y-1.5">
      <div className="h-2 w-full rounded-full overflow-hidden flex gap-0.5 bg-slate-950/90 border border-slate-800/80">
        {buckets.map((b) =>
          b.count > 0 && total > 0 ? (
            <div
              key={`${b.tierIndex}-${b.defaultLabel}`}
              style={{
                width: `${(b.count / total) * 100}%`,
                backgroundColor: b.style.hex,
              }}
              title={`${b.label}: ${b.count}`}
            />
          ) : null
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-slate-400">
        {buckets.map((b) => (
          <span
            key={`${b.tierIndex}-${b.defaultLabel}`}
            data-testid={`quota-item-${b.defaultLabel}`}
            className="inline-flex items-center gap-1.5 tabular-nums"
          >
            <span
              className="inline-block h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: b.style.hex }}
              aria-hidden="true"
            />
            <span className="text-slate-200 font-semibold">{b.label}:</span>
            <span>{b.count}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

interface DistributionControlsProps {
  config: TierConfig;
  onChange: (next: TierConfig) => void;
  extraActions?: React.ReactNode;
  showCurveGuide?: boolean;
}

export const DistributionControls: React.FC<DistributionControlsProps> = ({
  config,
  onChange,
  extraActions,
  showCurveGuide = false,
}) => {
  const activeMeta = DISTRIBUTION_META[config.distribution] ?? DISTRIBUTION_META.normal;
  const paramMeta = activeMeta.param;

  const handleSelectDist = (distId: DistributionId) => {
    onChange({ ...config, distribution: distId });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Distribution selector buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-400 mr-0.5">Curve</span>
          {DISTRIBUTION_LIST.map((dist) => {
            const active = config.distribution === dist.id;
            return (
              <button
                key={dist.id}
                type="button"
                aria-pressed={active}
                title={dist.description}
                onClick={() => handleSelectDist(dist.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-slate-950/70 text-slate-400 border border-slate-800 hover:text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                {dist.label}
              </button>
            );
          })}
        </div>

        {/* Tier Count K, Spread/Steepness param, and optional actions */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 text-slate-400">
            <span>Tiers</span>
            <select
              aria-label="Number of tiers"
              value={config.tierCount}
              onChange={(e) => {
                const nextCount = Number(e.target.value);
                const nextCustomLabels = config.customLabels?.slice(0, nextCount);
                onChange({
                  ...config,
                  tierCount: nextCount,
                  ...(nextCustomLabels ? { customLabels: nextCustomLabels } : {}),
                });
              }}
              className="rounded-lg border border-slate-700/90 bg-slate-950 px-2 py-1 text-base sm:text-xs font-mono text-slate-100 focus:outline-none focus:border-sky-500"
            >
              {Array.from(
                { length: MAX_TIER_COUNT - MIN_TIER_COUNT + 1 },
                (_, idx) => MIN_TIER_COUNT + idx
              ).map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>

          {paramMeta && (
            <label className="inline-flex items-center gap-1.5 text-slate-400">
              <span>{paramMeta.label}</span>
              <input
                type="range"
                aria-label={paramMeta.label}
                min={paramMeta.min}
                max={paramMeta.max}
                step={paramMeta.step}
                value={config[paramMeta.key]}
                onChange={(e) =>
                  onChange({
                    ...config,
                    [paramMeta.key]: Number(e.target.value),
                  })
                }
                className="w-20 sm:w-24 accent-sky-400"
              />
              <span className="font-mono text-slate-200 tabular-nums w-8 text-right">
                {config[paramMeta.key].toFixed(paramMeta.key === 'pyramidRatio' ? 2 : 1)}
              </span>
            </label>
          )}

          {extraActions}
        </div>
      </div>

      {showCurveGuide ? (
        <div
          data-testid="curve-descriptions"
          className="grid grid-cols-1 sm:grid-cols-3 gap-1.5"
        >
          {DISTRIBUTION_LIST.map((dist) => {
            const active = config.distribution === dist.id;
            return (
              <button
                key={dist.id}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectDist(dist.id)}
                className={`text-left rounded-xl border px-2.5 py-2 text-xs leading-snug transition ${
                  active
                    ? 'bg-sky-500/10 border-sky-500/30 text-slate-100'
                    : 'bg-slate-950/50 border-slate-800/80 text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <span className="block font-semibold text-slate-200 mb-0.5">{dist.label}</span>
                <span>{dist.description}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-slate-400">{activeMeta.description}</p>
      )}
    </div>
  );
};
