import React, { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { getPhotosForCity } from '../../config/photos.config';
import { formatNights } from '../../utils/itineraryStats';
import type {
  CityComputedStats,
  CityConfig,
  CityPhotoConfig,
  TransitMode,
  TransitModeStyleConfig,
} from '../../config/types';
import type { HoverTooltipState, MapHoverTooltipHandle } from './types';

interface MapHoverTooltipProps {
  containerRef: React.RefObject<HTMLDivElement>;
  cities: Record<string, CityConfig>;
  cityStats: Record<string, CityComputedStats>;
  cityPhotos?: Record<string, CityPhotoConfig[]>;
  transitModes: Record<TransitMode, TransitModeStyleConfig>;
  homeCityId: string;
}

const EDGE_PADDING = 12;

const MapHoverTooltipInner = forwardRef<MapHoverTooltipHandle, MapHoverTooltipProps>(
  ({ containerRef, cities, cityStats, cityPhotos, transitModes, homeCityId }, ref) => {
    const [hoverInfo, setHoverInfo] = useState<HoverTooltipState | null>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const activeTargetKeyRef = useRef<string | null>(null);
    const sizeCacheRef = useRef<{ cw: number; ch: number; tw: number; th: number } | null>(null);

    const positionTooltip = (x: number, y: number, useCache: boolean) => {
      const container = containerRef.current;
      const tooltip = tooltipRef.current;
      if (!container || !tooltip) return;

      let metrics = useCache ? sizeCacheRef.current : null;
      if (!metrics) {
        metrics = {
          cw: container.clientWidth,
          ch: container.clientHeight,
          tw: tooltip.offsetWidth,
          th: tooltip.offsetHeight,
        };
        sizeCacheRef.current = metrics;
      }

      const maxLeft = Math.max(EDGE_PADDING, metrics.cw - metrics.tw - EDGE_PADDING);
      const maxTop = Math.max(EDGE_PADDING, metrics.ch - metrics.th - EDGE_PADDING);
      const clampedLeft = Math.min(Math.max(x + 14, EDGE_PADDING), maxLeft);
      const clampedTop = Math.min(Math.max(y - 12, EDGE_PADDING), maxTop);

      tooltip.style.left = `${clampedLeft}px`;
      tooltip.style.top = `${clampedTop}px`;
    };

    useImperativeHandle(
      ref,
      () => ({
        show: (nextState: HoverTooltipState) => {
          const nextKey =
            nextState.type === 'city'
              ? `city:${nextState.cityId ?? ''}`
              : `leg:${nextState.leg?.id ?? ''}`;
          if (activeTargetKeyRef.current === nextKey && tooltipRef.current) {
            positionTooltip(nextState.x, nextState.y, true);
            return;
          }
          activeTargetKeyRef.current = nextKey;
          sizeCacheRef.current = null;
          setHoverInfo(nextState);
        },
        hide: () => {
          activeTargetKeyRef.current = null;
          sizeCacheRef.current = null;
          setHoverInfo(null);
        },
      }),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [containerRef]
    );

    useLayoutEffect(() => {
      if (!hoverInfo) return;
      positionTooltip(hoverInfo.x, hoverInfo.y, false);
    });

    if (!hoverInfo) return null;

    const hoveredCityStats =
      hoverInfo.type === 'city' && hoverInfo.cityId ? cityStats[hoverInfo.cityId] : undefined;
    const hoveredCityPhotoCount = hoveredCityStats
      ? getPhotosForCity(hoverInfo.cityId, cityPhotos).length
      : 0;
    const hoveredLeg = hoverInfo.type === 'leg' ? hoverInfo.leg : undefined;

    return (
      <div
        ref={tooltipRef}
        data-testid="map-hover-tooltip"
        className="pointer-events-none absolute z-30 w-max max-w-[min(20rem,calc(100%-24px))] rounded-lg border border-slate-700/80 bg-slate-900/95 px-3 py-2 text-xs text-slate-100 shadow-xl backdrop-blur-md"
      >
        {hoveredCityStats && (
          <div>
            <div className="font-semibold text-white flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <span>{hoveredCityStats.city.fullName}</span>
                {hoverInfo.cityId === homeCityId && (
                  <span className="rounded bg-amber-500/25 border border-amber-400/40 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-300">
                    Home Base
                  </span>
                )}
              </span>
              <span className="flex items-center gap-1">
                {hoveredCityPhotoCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded bg-sky-500/20 border border-sky-400/30 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                    <Camera className="h-2.5 w-2.5" />
                    <span>{hoveredCityPhotoCount}</span>
                  </span>
                )}
                <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                  {formatNights(hoveredCityStats.totalNights)}
                </span>
              </span>
            </div>
            <div className="mt-1 text-[11px] text-slate-400 flex items-center gap-3">
              <span>{hoveredCityStats.arrivals.length} arrival(s)</span>
              <span>·</span>
              <span>{hoveredCityStats.departures.length} departure(s)</span>
            </div>
          </div>
        )}

        {hoveredLeg && (
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-slate-400">
                Leg #{hoveredLeg.id}
              </span>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: `${transitModes[hoveredLeg.transport].color}22`,
                  color: transitModes[hoveredLeg.transport].color,
                }}
              >
                {hoveredLeg.transport}
              </span>
            </div>
            <div className="mt-1 font-semibold text-white">
              {cities[hoveredLeg.source]?.name ?? hoveredLeg.source} →{' '}
              {cities[hoveredLeg.dest]?.name ?? hoveredLeg.dest}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-300">
              {hoveredLeg.startDate} → {hoveredLeg.endDate} (
              {formatNights(hoveredLeg.nights, '0 nights · intraday stop')})
            </div>
          </div>
        )}
      </div>
    );
  }
);

MapHoverTooltipInner.displayName = 'MapHoverTooltip';

export const MapHoverTooltip = React.memo(MapHoverTooltipInner);
