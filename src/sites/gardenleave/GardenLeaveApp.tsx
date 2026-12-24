import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  DEFAULT_TRAVEL_MAP_CONFIG,
  getPhotosForCity,
  ItineraryLegConfig,
  MapGranularity,
  RegionCameraConfig,
} from './config';
import { useGardenLeaveUrl } from './hooks/useGardenLeaveUrl';
import { useMapCamera } from './hooks/useMapCamera';
import { useMapTopology } from './hooks/useMapTopology';
import { usePhotoPreloader } from './hooks/usePhotoPreloader';
import { useResolvedCities } from './hooks/useResolvedCities';
import {
  computePlaybackViewportMetrics,
  DEFAULT_MICRO_CLUSTER_ZOOM,
  getContextualZoomForLeg,
  isMicroClusterLeg,
} from './utils/followCamera';
import { computeAllCityStats, computeLegsByMode, formatNights } from './utils/itineraryStats';
import { computeJourneyStatuses } from './utils/legStatus';
import { CityPhotoPostcard } from './components/CityPhotoPostcard';
import { ScheduleOverlayHeader } from './components/ScheduleOverlayHeader';
import { SchedulePanel } from './components/SchedulePanel';
import { RegionSelectorBar } from './components/RegionSelectorBar';
import { JourneyPlayback } from './components/JourneyPlayback';
import { TransitLegendBar } from './components/TransitLegendBar';
import { TravelMapCanvas } from './components/TravelMapCanvas';

const {
  title: MAP_TITLE,
  subtitle: MAP_SUBTITLE,
  regions: BASE_REGIONS,
  itinerary: ITINERARY_LEGS,
  kickoff: ITINERARY_KICKOFF,
  finale: ITINERARY_FINALE,
  transitModes: TRANSIT_MODES,
  mapConfig: MAP_RENDER_CONFIG,
  cityPhotos: CITY_PHOTOS,
} = DEFAULT_TRAVEL_MAP_CONFIG;

export const App: React.FC = () => {
  const [granularity, setGranularity] = useState<MapGranularity>('subregion');
  const [showGraticule, setShowGraticule] = useState<boolean>(true);
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [selectedLegId, setSelectedLegId] = useState<number | null>(null);

  const headerRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const postcardRef = useRef<HTMLElement>(null);

  const [isTimelineEnabled, setIsTimelineEnabled] = useState<boolean>(false);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [currentTimelineIndex, setCurrentTimelineIndex] = useState<number>(0);
  const [playbackSpeedMs, setPlaybackSpeedMs] = useState<number>(1400);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [isPostcardHovered, setIsPostcardHovered] = useState<boolean>(false);

  const { preloadCity } = usePhotoPreloader(
    CITY_PHOTOS,
    ITINERARY_LEGS,
    isTimelineEnabled,
    currentTimelineIndex,
    selectedCityId
  );

  const {
    svgRef,
    cameraGroupRef,
    projection,
    zoomK,
    invScale,
    labelScaleBoost,
    isMobileViewport,
    activeRegionId,
    computeBoundsFit,
    flyToCoordinates,
    flyToRegion,
  } = useMapCamera(MAP_RENDER_CONFIG);

  const activeRegionIdRef = useRef<string | null>(activeRegionId);
  useEffect(() => {
    activeRegionIdRef.current = activeRegionId;
  }, [activeRegionId]);

  const {
    countriesGeoJson,
    admin1GeoJson,
    isLoadingCountries,
    isLoadingAdmin1,
    error: topologyError,
  } = useMapTopology(
    MAP_RENDER_CONFIG.countriesTopoJsonUrl,
    MAP_RENDER_CONFIG.admin1GeoJsonUrl,
    granularity === 'subregion'
  );

  const {
    cities: resolvedCities,
    isGeocoding,
    unresolvedCities,
  } = useResolvedCities(ITINERARY_LEGS);

  const effectiveRegions = useMemo(() => {
    const map: Record<string, RegionCameraConfig> = {};
    for (const [id, region] of Object.entries(BASE_REGIONS)) {
      if (region.fitCities && region.fitCities.length >= 2) {
        const coordsList = region.fitCities
          .map((cid) => resolvedCities[cid]?.coordinates)
          .filter((c): c is [number, number] => Boolean(c));
        const fit = computeBoundsFit(coordsList, { minZoom: region.zoom * 0.75 });
        if (fit) {
          map[id] = { ...region, center: fit.center, zoom: fit.zoom };
          continue;
        }
      }
      map[id] = region;
    }
    return map;
  }, [computeBoundsFit, resolvedCities]);

  const shimanamiClusterZoom =
    effectiveRegions.shimanami?.zoom ?? DEFAULT_MICRO_CLUSTER_ZOOM;

  const cityStats = useMemo(
    () => computeAllCityStats(resolvedCities, ITINERARY_LEGS),
    [resolvedCities]
  );

  const legsByMode = useMemo(() => computeLegsByMode(ITINERARY_LEGS), []);

  const journeyStatuses = useMemo(
    () =>
      computeJourneyStatuses(
        ITINERARY_LEGS,
        ITINERARY_LEGS[0]?.source ?? 'NYC',
        undefined,
        {
          kickoffDate: ITINERARY_KICKOFF?.date,
          finaleDate: ITINERARY_FINALE?.date,
        }
      ),
    []
  );

  const currentZoomKRef = useRef<number>(zoomK);
  useEffect(() => {
    currentZoomKRef.current = zoomK;
  }, [zoomK]);

  const playbackSpeedMsRef = useRef<number>(playbackSpeedMs);
  useEffect(() => {
    playbackSpeedMsRef.current = playbackSpeedMs;
  }, [playbackSpeedMs]);

  const followRafIdRef = useRef<number | null>(null);

  const followLegDestination = useCallback(
    (legIndex: number) => {
      const leg = ITINERARY_LEGS[legIndex];
      if (!leg) return;
      const destCity = resolvedCities[leg.dest];
      const sourceCity = resolvedCities[leg.source];
      if (!destCity) return;

      const nextLeg = ITINERARY_LEGS[legIndex + 1];
      const nextSourceCoords = nextLeg ? resolvedCities[nextLeg.source]?.coordinates : undefined;
      const nextDestCoords = nextLeg ? resolvedCities[nextLeg.dest]?.coordinates : undefined;
      const isCurrMicro = isMicroClusterLeg(
        sourceCity?.coordinates,
        destCity.coordinates,
        leg.transport
      );
      const isNextMicro = nextLeg
        ? isMicroClusterLeg(nextSourceCoords, nextDestCoords, nextLeg.transport)
        : false;

      let targetZoom = getContextualZoomForLeg(
        sourceCity?.coordinates,
        destCity.coordinates,
        leg.transport,
        currentZoomKRef.current,
        projection,
        shimanamiClusterZoom,
        !isCurrMicro && isNextMicro
      );

      const metrics = computePlaybackViewportMetrics(
        svgRef.current,
        headerRef.current,
        footerRef.current,
        postcardRef.current,
        MAP_RENDER_CONFIG.width,
        MAP_RENDER_CONFIG.height
      );

      let focusCoords: [number, number] = destCity.coordinates;
      if (sourceCity && metrics && projection.invert) {
        const pSource = projection(sourceCity.coordinates);
        const pDest = projection(destCity.coordinates);
        if (pSource && pDest) {
          const spanX = Math.abs(pDest[0] - pSource[0]);
          const spanY = Math.abs(pDest[1] - pSource[1]);
          const maxFitZoom = Math.max(
            MAP_RENDER_CONFIG.scaleExtent[0],
            Math.min(
              (metrics.availSvgW * 0.72) / Math.max(spanX, 1),
              (metrics.availSvgH * 0.68) / Math.max(spanY, 1)
            )
          );
          targetZoom = Math.min(targetZoom, maxFitZoom);

          const midX = (pSource[0] + pDest[0]) * 0.5;
          const midY = (pSource[1] + pDest[1]) * 0.5;
          const inverted = projection.invert([midX, midY]);
          if (inverted) focusCoords = inverted;
        }
      }

      currentZoomKRef.current = targetZoom;

      flyToCoordinates(
        focusCoords,
        targetZoom,
        Math.min(850, playbackSpeedMsRef.current * 0.75),
        null,
        metrics?.center ?? null
      );
    },
    [flyToCoordinates, projection, resolvedCities, shimanamiClusterZoom, svgRef]
  );

  const scheduleFollowLeg = useCallback(
    (legIndex: number) => {
      if (followRafIdRef.current !== null) {
        window.cancelAnimationFrame(followRafIdRef.current);
      }
      followRafIdRef.current = window.requestAnimationFrame(() => {
        followRafIdRef.current = null;
        followLegDestination(legIndex);
      });
    },
    [followLegDestination]
  );

  useEffect(() => {
    return () => {
      if (followRafIdRef.current !== null) {
        window.cancelAnimationFrame(followRafIdRef.current);
        followRafIdRef.current = null;
      }
    };
  }, []);

  const resetMapTransientState = useCallback(() => {
    if (followRafIdRef.current !== null) {
      window.cancelAnimationFrame(followRafIdRef.current);
      followRafIdRef.current = null;
    }
    setIsTimelineEnabled(false);
    setIsPlayingTimeline(false);
    setIsPostcardHovered(false);
    setActivePhotoIndex(0);
    setSelectedCityId(null);
    setSelectedLegId(null);
    if (activeRegionIdRef.current !== 'world' && effectiveRegions.world) {
      flyToRegion(effectiveRegions.world, 0);
    }
  }, [effectiveRegions.world, flyToRegion]);

  const {
    activeSurface,
    scheduleMode,
    openMap,
    openSchedule,
    handleScheduleModeChange,
  } = useGardenLeaveUrl(resetMapTransientState);

  const activeTimelineLeg = isTimelineEnabled ? ITINERARY_LEGS[currentTimelineIndex] : null;
  const postcardCityId = isTimelineEnabled
    ? (activeTimelineLeg?.dest ?? null)
    : selectedCityId;
  const postcardPhotos = useMemo(
    () => getPhotosForCity(postcardCityId, CITY_PHOTOS),
    [postcardCityId]
  );
  const shouldMountPostcard =
    Boolean(postcardCityId) &&
    postcardPhotos.length > 0 &&
    (!isTimelineEnabled || !isMobileViewport);
  const effectivePostcardHovered =
    isTimelineEnabled && !isMobileViewport && shouldMountPostcard && isPostcardHovered;

  useEffect(() => {
    if (!isTimelineEnabled || !isPlayingTimeline || effectivePostcardHovered) return;

    const timer = window.setTimeout(() => {
      if (currentTimelineIndex + 1 >= ITINERARY_LEGS.length) {
        setIsPlayingTimeline(false);
      } else {
        setCurrentTimelineIndex(currentTimelineIndex + 1);
        setActivePhotoIndex(0);
      }
    }, playbackSpeedMs);

    return () => window.clearTimeout(timer);
  }, [
    currentTimelineIndex,
    effectivePostcardHovered,
    isPlayingTimeline,
    isTimelineEnabled,
    playbackSpeedMs,
  ]);

  const effectiveSelectedLegId = isTimelineEnabled
    ? (ITINERARY_LEGS[currentTimelineIndex]?.id ?? selectedLegId)
    : selectedLegId;

  useEffect(() => {
    if (!isTimelineEnabled) {
      if (followRafIdRef.current !== null) {
        window.cancelAnimationFrame(followRafIdRef.current);
        followRafIdRef.current = null;
      }
      return;
    }
    scheduleFollowLeg(currentTimelineIndex);
  }, [currentTimelineIndex, isTimelineEnabled, scheduleFollowLeg]);

  const handleSelectRegion = useCallback(
    (region: RegionCameraConfig) => {
      flyToRegion(region, 850);
    },
    [flyToRegion]
  );

  const handleSelectCity = useCallback(
    (cityId: string) => {
      if (isTimelineEnabled) return;
      if (!cityId) {
        setSelectedCityId(null);
        setSelectedLegId(null);
        setActivePhotoIndex(0);
        return;
      }
      setSelectedCityId(cityId);
      setSelectedLegId(null);
      setActivePhotoIndex(0);
    },
    [isTimelineEnabled]
  );

  const handleSelectLeg = useCallback(
    (leg: ItineraryLegConfig) => {
      if (isTimelineEnabled) return;
      setSelectedLegId(leg.id);
      setSelectedCityId(leg.dest);
      setActivePhotoIndex(0);
    },
    [isTimelineEnabled]
  );

  const handleClearSelection = useCallback(() => {
    setSelectedCityId(null);
    setSelectedLegId(null);
    setActivePhotoIndex(0);
  }, []);

  const handleToggleTimelineEnabled = useCallback((enabled: boolean) => {
    setIsTimelineEnabled(enabled);
    setActivePhotoIndex(0);
    setSelectedCityId(null);
    setSelectedLegId(null);
    if (enabled) {
      setCurrentTimelineIndex(0);
      setIsPlayingTimeline(true);
    } else {
      setIsPlayingTimeline(false);
      setIsPostcardHovered(false);
    }
  }, []);

  const handlePlaybackLayoutHeightChange = useCallback(() => {
    if (!isTimelineEnabled) return;
    scheduleFollowLeg(currentTimelineIndex);
  }, [currentTimelineIndex, isTimelineEnabled, scheduleFollowLeg]);

  const postcardSubtitle = activeTimelineLeg
    ? `${activeTimelineLeg.startDate} → ${activeTimelineLeg.endDate}`
    : postcardCityId && cityStats[postcardCityId]
      ? `${formatNights(cityStats[postcardCityId].totalNights, '0 nights')} stayed`
      : undefined;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-slate-950 text-slate-100 flex flex-col">
      {activeSurface === 'map' && (
        <RegionSelectorBar
          containerRef={headerRef}
          title={MAP_TITLE}
          subtitle={MAP_SUBTITLE}
          regions={effectiveRegions}
          activeRegionId={activeRegionId}
          granularity={granularity}
          isLoadingAdmin1={isLoadingAdmin1}
          showGraticule={showGraticule}
          onSelectRegion={handleSelectRegion}
          onChangeGranularity={setGranularity}
          onToggleGraticule={() => setShowGraticule((v) => !v)}
          onOpenSchedule={openSchedule}
        />
      )}

      <main className="relative flex-1 w-full h-full">
        <TravelMapCanvas
          svgRef={svgRef}
          cameraGroupRef={cameraGroupRef}
          projection={projection}
          zoomK={zoomK}
          invScale={invScale}
          labelScaleBoost={labelScaleBoost}
          mapConfig={MAP_RENDER_CONFIG}
          cities={resolvedCities}
          cityStats={cityStats}
          cityPhotos={CITY_PHOTOS}
          itinerary={ITINERARY_LEGS}
          transitModes={TRANSIT_MODES}
          legStatuses={journeyStatuses.legStatuses}
          cityStatuses={journeyStatuses.cityStatuses}
          currentCityId={journeyStatuses.currentCityId}
          countriesGeoJson={countriesGeoJson}
          admin1GeoJson={admin1GeoJson}
          isLoadingAdmin1={isLoadingAdmin1}
          granularity={granularity}
          showGraticule={showGraticule}
          selectedCityId={selectedCityId}
          selectedLegId={effectiveSelectedLegId}
          isTimelineEnabled={isTimelineEnabled}
          currentTimelineLegIndex={currentTimelineIndex}
          onSelectCity={handleSelectCity}
          onSelectLeg={handleSelectLeg}
          onClearSelection={handleClearSelection}
          onHoverCity={preloadCity}
        />

        {activeSurface === 'map' && shouldMountPostcard && postcardCityId && (
          <CityPhotoPostcard
            containerRef={postcardRef}
            city={resolvedCities[postcardCityId]}
            photos={postcardPhotos}
            activePhotoIndex={activePhotoIndex}
            onChangePhotoIndex={setActivePhotoIndex}
            subtitle={postcardSubtitle}
            isTimelineEnabled={isTimelineEnabled}
            isPlayingTimeline={isPlayingTimeline}
            isPausedByHover={effectivePostcardHovered}
            onHoverChange={setIsPostcardHovered}
            onDismiss={!isTimelineEnabled ? handleClearSelection : undefined}
          />
        )}

        {activeSurface === 'map' && (isLoadingCountries || isGeocoding) && (
          <div className="pointer-events-none absolute top-28 right-4 z-20 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/95 px-4 py-2.5 text-xs font-medium text-slate-200 shadow-xl backdrop-blur-md">
            <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
            <span>
              {isLoadingCountries
                ? 'Decoding World Vector Topology…'
                : 'Auto-geocoding new itinerary cities…'}
            </span>
          </div>
        )}

        {activeSurface === 'map' &&
          ((unresolvedCities.length > 0 && !isGeocoding) || topologyError) && (
            <div className="pointer-events-auto absolute top-28 left-4 z-20 flex flex-col gap-2">
              {unresolvedCities.length > 0 && !isGeocoding && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/90 px-3.5 py-2 text-xs text-amber-200 shadow-lg">
                  Could not auto-geocode: {unresolvedCities.join(', ')}
                </div>
              )}
              {topologyError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/90 px-3.5 py-2 text-xs text-rose-200 shadow-lg">
                  {topologyError}
                </div>
              )}
            </div>
          )}
      </main>

      {activeSurface === 'schedule' && (
        <div
          data-testid="schedule-overlay"
          onClick={openMap}
          className="absolute inset-0 z-30 flex flex-col bg-slate-950/35 backdrop-blur-[1px] cursor-pointer"
        >
          <ScheduleOverlayHeader title={MAP_TITLE} onOpenMap={openMap} />

          <div
            aria-label="Garden Leave Schedule"
            className="relative z-10 flex-1 min-h-0 w-full flex items-center justify-center p-3 sm:p-4"
          >
            <SchedulePanel
              itinerary={ITINERARY_LEGS}
              kickoff={ITINERARY_KICKOFF}
              finale={ITINERARY_FINALE}
              cities={resolvedCities}
              legStatuses={journeyStatuses.legStatuses}
              liveCurrentLegId={journeyStatuses.currentLegId}
              todayIso={journeyStatuses.todayIso}
              mode={scheduleMode}
              onModeChange={handleScheduleModeChange}
              onClose={openMap}
              className="w-full max-w-xl max-h-[min(82dvh,100%)]"
            />
          </div>
        </div>
      )}

      {activeSurface === 'map' && (
        <footer
          ref={footerRef}
          className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
            {!isTimelineEnabled && (
              <TransitLegendBar transitModes={TRANSIT_MODES} legsByMode={legsByMode} />
            )}

            <JourneyPlayback
              isEnabled={isTimelineEnabled}
              isPlaying={isPlayingTimeline}
              currentIndex={currentTimelineIndex}
              itinerary={ITINERARY_LEGS}
              cities={resolvedCities}
              transitModes={TRANSIT_MODES}
              legStatuses={journeyStatuses.legStatuses}
              legsByMode={legsByMode}
              playbackSpeedMs={playbackSpeedMs}
              destPhotos={postcardPhotos}
              activePhotoIndex={activePhotoIndex}
              onChangePhotoIndex={setActivePhotoIndex}
              onLayoutHeightChange={handlePlaybackLayoutHeightChange}
              onToggleEnabled={handleToggleTimelineEnabled}
              onTogglePlay={() => {
                if (!isPlayingTimeline && currentTimelineIndex >= ITINERARY_LEGS.length - 1) {
                  setCurrentTimelineIndex(0);
                  setActivePhotoIndex(0);
                }
                setIsPlayingTimeline((p) => !p);
              }}
              onPrev={() => {
                setIsPlayingTimeline(false);
                setActivePhotoIndex(0);
                setCurrentTimelineIndex((i) => Math.max(0, i - 1));
              }}
              onNext={() => {
                setIsPlayingTimeline(false);
                setActivePhotoIndex(0);
                setCurrentTimelineIndex((i) => Math.min(ITINERARY_LEGS.length - 1, i + 1));
              }}
              onScrub={(idx) => {
                setIsPlayingTimeline(false);
                setActivePhotoIndex(0);
                setCurrentTimelineIndex(idx);
              }}
              onChangeSpeed={setPlaybackSpeedMs}
            />
          </div>
        </footer>
      )}
    </div>
  );
};

export default App;
