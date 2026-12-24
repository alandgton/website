import React from 'react';
import { Camera, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import type { CityPhotoConfig } from '../config/types';
import {
  CityPhotoCarousel,
  getDisplayPhotoCaption,
  PostcardStackImage,
} from './CityPhotoCarousel';

interface MobilePlaybackPhotoStripProps {
  cityName: string;
  photos: CityPhotoConfig[];
  safePhotoIndex: number;
  isExpanded: boolean;
  onToggleExpanded: (expanded: boolean) => void;
  onChangePhotoIndex?: (index: number) => void;
}

/**
 * Docked mobile photo strip (`sm:hidden`) inside JourneyPlayback so the upper map
 * canvas stays completely unobstructed on phones. Expanding/compacting never pauses playback.
 */
export const MobilePlaybackPhotoStrip: React.FC<MobilePlaybackPhotoStripProps> = ({
  cityName,
  photos,
  safePhotoIndex,
  isExpanded,
  onToggleExpanded,
  onChangePhotoIndex,
}) => {
  const activePhoto = photos[safePhotoIndex];
  if (!activePhoto) return null;

  return (
    <div className="sm:hidden rounded-xl border border-slate-800/90 bg-slate-950/85 p-1.5">
      {isExpanded ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1 text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-white">
              <Camera className="h-3 w-3 text-sky-400" aria-hidden="true" />
              <span>{cityName}</span>
            </span>
            <button
              type="button"
              onClick={() => onToggleExpanded(false)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-300"
            >
              <Minimize2 className="h-3 w-3 text-sky-400" aria-hidden="true" />
              <span>Compact</span>
            </button>
          </div>
          <CityPhotoCarousel
            photos={photos}
            cityName={cityName}
            activeIndex={safePhotoIndex}
            onChangeIndex={(idx) => onChangePhotoIndex?.(idx)}
          />
        </div>
      ) : (
        <div className="flex items-center gap-2.5">
          {/* Single combined expand trigger wrapping thumbnail, caption, and expand icon */}
          <button
            type="button"
            onClick={() => onToggleExpanded(true)}
            aria-label="Expand photo"
            title="Expand photo"
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="relative h-12 w-[4.5rem] shrink-0 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-900">
              <PostcardStackImage photo={activePhoto} cityName={cityName} />
            </span>

            <span className="min-w-0 flex-1 block">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <Camera className="h-3 w-3 shrink-0 text-sky-400" aria-hidden="true" />
                <span className="truncate">{cityName}</span>
                {photos.length > 1 && (
                  <span className="shrink-0 rounded bg-sky-500/15 border border-sky-400/30 px-1 py-px font-mono text-[9px] text-sky-300">
                    {safePhotoIndex + 1}/{photos.length}
                  </span>
                )}
              </span>
              <span className="block truncate text-[11px] text-slate-400">
                {getDisplayPhotoCaption(activePhoto.caption) || 'Tap to expand photo'}
              </span>
              {photos.length > 1 && (
                <span className="mt-1 flex items-center gap-1" aria-hidden="true">
                  {photos.map((p, idx) => (
                    <span
                      key={p.id}
                      className={`h-1 rounded-full transition-all ${
                        idx === safePhotoIndex ? 'w-3 bg-sky-400' : 'w-1 bg-slate-600'
                      }`}
                    />
                  ))}
                </span>
              )}
            </span>

            <span className="rounded-lg border border-slate-800 bg-slate-900 p-1 text-sky-400 shrink-0">
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </button>

          {photos.length > 1 && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onChangePhotoIndex?.((safePhotoIndex - 1 + photos.length) % photos.length)
                }
                aria-label="Previous photo"
                className="rounded-lg border border-slate-800 bg-slate-900 p-1 text-slate-300 active:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onChangePhotoIndex?.((safePhotoIndex + 1) % photos.length)}
                aria-label="Next photo"
                className="rounded-lg border border-slate-800 bg-slate-900 p-1 text-slate-300 active:bg-slate-800"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
