import React, { useEffect, useRef, useState } from 'react';
import { Loader2, RotateCcw } from 'lucide-react';
import { CANDY_CAT_CONFIG, type HomeCatConfig } from '../config/home.config';
import type {
  CatMood,
  CatScene,
  CatSceneStatus,
} from '../three/CatScene';

interface CatCardProps {
  config?: HomeCatConfig;
}

type SceneLoadState = 'loading' | 'ready' | 'unavailable';

const MOOD_META: Record<
  CatMood,
  { label: string; dotClass: string; badgeClass: string }
> = {
  relaxed: {
    label: 'Relaxed',
    dotClass: 'bg-sky-400/80',
    badgeClass: 'border-slate-700/80 bg-slate-950/75 text-slate-300',
  },
  curious: {
    label: 'Curious',
    dotClass: 'bg-amber-300',
    badgeClass: 'border-amber-400/35 bg-slate-950/80 text-amber-200',
  },
  purring: {
    label: 'Purring',
    dotClass: 'bg-rose-400 animate-pulse',
    badgeClass: 'border-rose-400/40 bg-rose-950/40 text-rose-200',
  },
  blissful: {
    label: 'Blissful',
    dotClass: 'bg-rose-300 animate-pulse',
    badgeClass: 'border-rose-300/50 bg-rose-950/50 text-rose-100',
  },
};

const INITIAL_STATUS: CatSceneStatus = {
  mood: 'relaxed',
  isOrbited: false,
  hasInteracted: false,
};

/**
 * Interactive Three.js 3D cat card aligned with the /home/ profile column.
 * Reuses a single WebGLRenderer across cat tab switches while running a double-rAF
 * paint barrier so "Waking up <Name>…" always paints cleanly before synchronous init.
 */
export const CatCard: React.FC<CatCardProps> = ({
  config = CANDY_CAT_CONFIG,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CatScene | null>(null);
  const [status, setStatus] = useState<CatSceneStatus>(INITIAL_STATUS);
  const [loadState, setLoadState] = useState<SceneLoadState>('loading');

  // Dispose the persistent WebGLRenderer only when CatCard fully unmounts
  useEffect(() => {
    return () => {
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Load or swap the active cat rig inside the shared CatScene controller
  useEffect(() => {
    const container = stageRef.current;
    if (!container) return;

    let cancelled = false;
    let initRaf1: number | null = null;
    let initRaf2: number | null = null;
    let readyRafId: number | null = null;

    setStatus(INITIAL_STATUS);
    setLoadState('loading');

    const scheduleSwap = (controller: CatScene) => {
      // Double-rAF paint barrier: rAF #1 lets the browser paint the loading overlay
      // (even when CatScene & textures are cached); rAF #2 swaps the cat rig after paint.
      initRaf1 = requestAnimationFrame(() => {
        if (cancelled) return;
        initRaf2 = requestAnimationFrame(() => {
          if (cancelled) return;
          controller
            .setCat(config.id, config.palette, config.coatLabel)
            .then((applied) => {
              if (!applied || cancelled) return;
              readyRafId = requestAnimationFrame(() => {
                if (!cancelled) setLoadState('ready');
              });
            })
            .catch(() => {
              if (!cancelled) setLoadState('unavailable');
            });
        });
      });
    };

    if (sceneRef.current) {
      scheduleSwap(sceneRef.current);
    } else {
      import('../three/CatScene')
        .then(({ CatScene: SceneController }) => {
          if (cancelled) return;
          try {
            const instance = new SceneController({
              container,
              palette: config.palette,
              catId: config.id,
              coatLabel: config.coatLabel,
              onStatusChange: (next) => setStatus(next),
            });
            sceneRef.current = instance;
            scheduleSwap(instance);
          } catch {
            if (!cancelled) setLoadState('unavailable');
          }
        })
        .catch(() => {
          if (!cancelled) setLoadState('unavailable');
        });
    }

    return () => {
      cancelled = true;
      if (initRaf1 !== null) cancelAnimationFrame(initRaf1);
      if (initRaf2 !== null) cancelAnimationFrame(initRaf2);
      if (readyRafId !== null) cancelAnimationFrame(readyRafId);
    };
  }, [config.id, config.coatLabel, config.palette]);

  const moodMeta = MOOD_META[status.mood];
  const isLoading = loadState === 'loading';
  const isReady = loadState === 'ready';
  const isUnavailable = loadState === 'unavailable';
  const isResetVisible = isReady && status.isOrbited;

  const handleResetView = () => {
    sceneRef.current?.resetView();
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sceneRef.current?.triggerFriendlyPat();
    }
  };

  return (
    <section
      aria-label={`${config.name} — Interactive ${config.coatLabel} Cat`}
      data-cat-id={config.id}
      data-cat-mood={status.mood}
      data-cat-state={loadState}
      className="relative w-full overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/75 backdrop-blur-md shadow-2xl shadow-black/40"
    >
      {/* Subtle studio atmosphere backdrop behind the transparent Three.js stage */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_46%,rgba(248,180,120,0.08),rgba(56,189,248,0.04)_44%,rgba(6,9,19,0.55)_82%)]"
        aria-hidden="true"
      />

      {/* Minimalist floating top bar inside the stage */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-4 pt-3.5 sm:px-5 sm:pt-4">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-slate-100">
            {config.name}
          </h2>
          <span
            aria-hidden="true"
            className="h-3 w-px bg-slate-800"
          />
          {isLoading ? (
            <span
              data-testid="cat-mood-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/75 px-2.5 py-0.5 text-[11px] font-medium text-slate-400"
            >
              <span
                className="h-1.5 w-1.5 rounded-full bg-sky-400/70 animate-pulse"
                aria-hidden="true"
              />
              <span>Loading</span>
            </span>
          ) : (
            <span
              data-testid="cat-mood-badge"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-300 ${moodMeta.badgeClass}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${moodMeta.dotClass}`}
                aria-hidden="true"
              />
              <span>{moodMeta.label}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleResetView}
          disabled={!isResetVisible}
          tabIndex={isResetVisible ? 0 : -1}
          aria-label="Reset camera view"
          title="Reset camera view"
          className={`pointer-events-auto inline-flex items-center gap-1 rounded-full border border-slate-700/80 bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-all duration-200 hover:border-sky-400/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
            isResetVisible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 pointer-events-none -translate-y-1'
          }`}
        >
          <RotateCcw className="h-3 w-3 text-sky-400" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Interactive viewport wrapper */}
      <div className="relative h-[340px] sm:h-[395px] w-full">
        <div
          ref={stageRef}
          tabIndex={0}
          role="application"
          aria-busy={isLoading}
          aria-label={`Interactive 3D ${config.coatLabel.toLowerCase()} cat named ${config.name}. Stroke across ${config.name} to pet, or press Space to give a friendly pat.`}
          onKeyDown={handleStageKeyDown}
          className={`h-full w-full transition-opacity duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-400/60 ${
            isReady ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {isLoading && (
          <div
            role="status"
            aria-live="polite"
            data-testid="cat-loading-overlay"
            className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 px-6 text-center"
          >
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full bg-sky-400/10 blur-md animate-pulse"
              />
              <span
                aria-hidden="true"
                className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-700/80 bg-slate-950/80 shadow-lg backdrop-blur-sm"
              >
                <Loader2
                  className="h-5 w-5 animate-spin text-sky-400"
                  aria-hidden="true"
                />
              </span>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-medium tracking-tight text-slate-200">
                Waking up {config.name}…
              </p>
              <p className="font-mono text-[11px] text-slate-400">
                Pspspspspspsps
              </p>
            </div>
          </div>
        )}

        {isUnavailable && (
          <div className="absolute inset-0 z-10 flex h-full w-full flex-col items-center justify-center gap-1.5 px-6 text-center">
            <p className="text-sm font-medium text-slate-200">
              3D preview unavailable in this browser
            </p>
            <p className="text-xs text-slate-400">
              Enable WebGL to meet and pet {config.name}.
            </p>
          </div>
        )}
      </div>

      {isReady && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex justify-center px-3 pb-3 sm:pb-3.5">
          <p
            className={`rounded-full border border-slate-800/80 bg-slate-950/70 px-3 py-1 text-[11px] text-slate-400 backdrop-blur-sm transition-opacity duration-500 ${
              status.hasInteracted ? 'opacity-55' : 'opacity-95'
            }`}
          >
            <span className="hidden sm:inline">{config.desktopHint}</span>
            <span className="sm:hidden">{config.touchHint}</span>
          </p>
        </div>
      )}
    </section>
  );
};
