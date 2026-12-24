import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  X,
} from 'lucide-react';
import {
  CityConfig,
  CityPhotoConfig,
  ItineraryLegConfig,
  LegStatus,
  TransitMode,
  TransitModeStyleConfig,
} from '../config/types';
import { MobilePlaybackPhotoStrip } from './MobilePlaybackPhotoStrip';
import { TransitModeLegendItems } from './TransitLegendBar';
import { formatNights } from '../utils/itineraryStats';
import {
  getLocalTodayIso,
  LEG_STATUS_META,
  resolveLegStatus,
} from '../utils/legStatus';

interface JourneyPlaybackProps {
  isEnabled: boolean;
  isPlaying: boolean;
  currentIndex: number;
  itinerary: ItineraryLegConfig[];
  cities: Record<string, CityConfig>;
  transitModes: Record<TransitMode, TransitModeStyleConfig>;
  legStatuses?: Record<number, LegStatus>;
  legsByMode?: Record<TransitMode, number>;
  playbackSpeedMs: number;
  destPhotos?: CityPhotoConfig[];
  activePhotoIndex?: number;
  onChangePhotoIndex?: (index: number) => void;
  onLayoutHeightChange?: () => void;
  onToggleEnabled: (enabled: boolean) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onScrub: (index: number) => void;
  onChangeSpeed: (ms: number) => void;
}

export const JourneyPlayback: React.FC<JourneyPlaybackProps> = ({
  isEnabled,
  isPlaying,
  currentIndex,
  itinerary,
  cities,
  transitModes,
  legStatuses,
  legsByMode,
  playbackSpeedMs,
  destPhotos = [],
  activePhotoIndex = 0,
  onChangePhotoIndex,
  onLayoutHeightChange,
  onToggleEnabled,
  onTogglePlay,
  onPrev,
  onNext,
  onScrub,
  onChangeSpeed,
}) => {
  const [isMobilePhotoExpanded, setIsMobilePhotoExpanded] = useState(false);

  const currentLeg = itinerary[currentIndex] ?? itinerary[0];
  const totalLegs = itinerary.length;
  const sourceCity = currentLeg ? cities[currentLeg.source] : undefined;
  const destCity = currentLeg ? cities[currentLeg.dest] : undefined;
  const modeStyle = currentLeg ? transitModes[currentLeg.transport] : undefined;
  const currentStatusMeta = currentLeg
    ? LEG_STATUS_META[
        legStatuses?.[currentLeg.id] ?? resolveLegStatus(currentLeg, getLocalTodayIso())
      ]
    : undefined;

  const hasPhotos = destPhotos.length > 0;
  const safePhotoIndex = hasPhotos
    ? ((activePhotoIndex % destPhotos.length) + destPhotos.length) % destPhotos.length
    : 0;
  const activePhoto = hasPhotos ? destPhotos[safePhotoIndex] : undefined;

  const onLayoutHeightChangeRef = useRef(onLayoutHeightChange);
  useEffect(() => {
    onLayoutHeightChangeRef.current = onLayoutHeightChange;
  }, [onLayoutHeightChange]);

  const prevEnabledRef = useRef(isEnabled);
  const prevExpandedRef = useRef(isMobilePhotoExpanded);

  // Notify parent when the docked mobile photo strip is expanded/collapsed while playback
  // stays enabled so Follow Camera re-centers without double-firing on playback start or leg changes.
  useEffect(() => {
    const wasEnabled = prevEnabledRef.current;
    const wasExpanded = prevExpandedRef.current;
    prevEnabledRef.current = isEnabled;
    prevExpandedRef.current = isMobilePhotoExpanded;

    if (isEnabled && wasEnabled && isMobilePhotoExpanded !== wasExpanded) {
      onLayoutHeightChangeRef.current?.();
    }
  }, [isEnabled, isMobilePhotoExpanded]);

  useEffect(() => {
    if (!isEnabled && isMobilePhotoExpanded) {
      setIsMobilePhotoExpanded(false);
    }
  }, [isEnabled, isMobilePhotoExpanded]);

  // When playback is idle/disabled, render a compact floating pill button
  if (!isEnabled) {
    return (
      <button
        type="button"
        onClick={() => onToggleEnabled(true)}
        className="pointer-events-auto flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-sky-500/30 transition-all hover:scale-[1.02] active:scale-[0.98]"
        title="Start Interactive Journey Playback"
      >
        <Play className="h-3.5 w-3.5 fill-slate-950" aria-hidden="true" />
        <span>Play Journey</span>
      </button>
    );
  }

  // Expanded playback controls
  return (
    <div className="pointer-events-auto w-full max-w-2xl rounded-2xl border border-slate-800/95 bg-slate-900/95 px-3.5 sm:px-4 py-2 sm:py-2.5 shadow-2xl backdrop-blur-md transition-all">
      {/* Top Row: Embedded Transit Mode Legend, Speed Selector & Close Button */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 pb-1.5 sm:pb-2 border-b border-slate-800/80 text-xs">
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <TransitModeLegendItems
            transitModes={transitModes}
            legsByMode={legsByMode}
            variant="embedded"
          />
        </div>

        <div className="ml-auto flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Speed Selector */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/60 p-0.5 font-mono text-[10px]">
            {[
              { label: '1x', ms: 1400 },
              { label: '2x', ms: 750 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onChangeSpeed(opt.ms)}
                className={`rounded px-1.5 py-0.5 transition ${
                  playbackSpeedMs === opt.ms
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Close / Minimize Button */}
          <button
            type="button"
            onClick={() => onToggleEnabled(false)}
            aria-label="Close Playback"
            title="Close Playback"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {currentLeg && (
        <div className="pt-1.5 sm:pt-2 flex flex-col gap-1.5 sm:gap-2">
          {/* Docked Mobile Photo Strip (sm:hidden) — keeps the upper map canvas 100% unobstructed on iPhone */}
          {hasPhotos && activePhoto && (
            <MobilePlaybackPhotoStrip
              cityName={destCity?.name ?? currentLeg.dest}
              photos={destPhotos}
              safePhotoIndex={safePhotoIndex}
              isExpanded={isMobilePhotoExpanded}
              onToggleExpanded={setIsMobilePhotoExpanded}
              onChangePhotoIndex={onChangePhotoIndex}
            />
          )}

          {/* Active Leg Metadata Banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/75 border border-slate-800/90 px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {modeStyle && (
                <span
                  className="rounded-md px-2 py-0.5 text-xs font-semibold"
                  style={{
                    backgroundColor: `${modeStyle.color}20`,
                    color: modeStyle.color,
                    border: `1px solid ${modeStyle.color}40`,
                  }}
                >
                  {currentLeg.transport}
                </span>
              )}

              {currentStatusMeta && (
                <span
                  data-testid="playback-leg-status"
                  className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold select-none"
                  style={{
                    backgroundColor: currentStatusMeta.badgeBg,
                    color: currentStatusMeta.badgeColor,
                    border: `1px solid ${currentStatusMeta.badgeBorder}`,
                  }}
                >
                  {currentStatusMeta.label}
                </span>
              )}

              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-white">
                <span>{sourceCity?.name ?? currentLeg.source}</span>
                <span className="text-slate-500">→</span>
                <span className="text-sky-300">{destCity?.name ?? currentLeg.dest}</span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-300 font-mono">
              <span className="flex items-center gap-1 text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-slate-500" />
                {currentLeg.startDate} → {currentLeg.endDate}
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-amber-300">
                {formatNights(currentLeg.nights)}
              </span>
            </div>
          </div>

          {/* Playback Buttons + Range Slider */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onPrev}
                disabled={currentIndex <= 0}
                aria-label="Previous Leg"
                title="Previous Leg"
                className="rounded-lg border border-slate-800 bg-slate-800/70 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-35 transition"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause Journey' : 'Play Journey'}
                title={isPlaying ? 'Pause Journey' : 'Play Journey'}
                className="flex items-center gap-1 rounded-lg bg-sky-500 hover:bg-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-sm shadow-sky-500/30 transition"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onNext}
                disabled={currentIndex >= totalLegs - 1}
                aria-label="Next Leg"
                title="Next Leg"
                className="rounded-lg border border-slate-800 bg-slate-800/70 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-35 transition"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Scrubber Slider */}
            <div className="flex flex-1 items-center gap-2">
              <span className="font-mono text-[10px] text-slate-500">1</span>
              <input
                type="range"
                aria-label="Journey leg scrubber"
                min={0}
                max={Math.max(0, totalLegs - 1)}
                value={currentIndex}
                onChange={(e) => onScrub(Number(e.target.value))}
                className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-800 accent-sky-400"
              />
              <span className="font-mono text-[10px] text-slate-500">{totalLegs}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
