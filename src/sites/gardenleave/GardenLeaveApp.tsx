import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GeoProjection } from 'd3-geo';
import { Loader2, Map as MapIcon, Palmtree, Trophy } from 'lucide-react';
import {
  FLOATING_ISLAND_BASE_CLASS,
  HeaderDivider,
  MainBackLink,
} from '../shared/FloatingHeader';
import {
  DEFAULT_TRAVEL_MAP_CONFIG,
  getPhotosForCity,
  ItineraryLegConfig,
  MapGranularity,
  RegionCameraConfig,
  TransitMode,
} from './config';
import { useMapCamera } from './hooks/useMapCamera';
import { useMapTopology } from './hooks/useMapTopology';
import { usePhotoPreloader } from './hooks/usePhotoPreloader';
import { useResolvedCities } from './hooks/useResolvedCities';
import { computeAllCityStats, computeLegsByMode, formatNights } from './utils/itineraryStats';
import { computeJourneyStatuses } from './utils/legStatus';
import { CityPhotoPostcard } from './components/CityPhotoPostcard';
import { SchedulePanel } from './components/SchedulePanel';
import { RegionSelectorBar } from './components/RegionSelectorBar';
import { JourneyPlayback } from './components/JourneyPlayback';
import { TransitLegendBar } from './components/TransitLegendBar';
import { TravelMapCanvas } from './components/TravelMapCanvas';

// Minimum and maximum on-screen leg span thresholds (in zoomed 1200x675 SVG viewBox units)
// within which Follow Camera holds its current zoom level and performs a pure pan.
const MIN_ZOOM_SPAN_THRESHOLD = 10;
const MAX_ZOOM_SPAN_THRESHOLD = 380;

// Default steady high-zoom level for Shimanami Kaido micro-cluster island hops
// and the intermediate approach zoom when arriving at the cluster origin (Onomichi).
const DEFAULT_MICRO_CLUSTER_ZOOM = 185;
const MICRO_CLUSTER_APPROACH_ZOOM = 32;

function isMicroClusterLeg(
  sourceCoords: [number, number] | undefined,
  destCoords: [number, number] | undefined,
  transport: TransitMode
): boolean {
  if (transport === 'Bike') return true;
  if (!sourceCoords || !destCoords) return false;
  const rawDLon = Math.abs(sourceCoords[0] - destCoords[0]);
  const dLon = Math.min(rawDLon, 360 - rawDLon);
  const dLat = Math.abs(sourceCoords[1] - destCoords[1]);
  return Math.hypot(dLon, dLat) < 0.35;
}

/**
 * Computes an adaptive camera zoom level for a leg with a screen-space min/max distance
 * deadband so consecutive regional stops (e.g. across Europe or Mainland China) or
 * micro-cluster island hops (Shimanami Kaido) pan smoothly at a constant zoom level
 * without unnecessary zooming in and out.
 */
function getContextualZoomForLeg(
  sourceCoords: [number, number] | undefined,
  destCoords: [number, number],
  transport: TransitMode,
  currentZoomK: number,
  projection: GeoProjection,
  microClusterZoom: number = DEFAULT_MICRO_CLUSTER_ZOOM,
  isApproachingMicroCluster: boolean = false
): number {
  if (isMicroClusterLeg(sourceCoords, destCoords, transport)) {
    return microClusterZoom;
  }
  if (isApproachingMicroCluster) {
    return MICRO_CLUSTER_APPROACH_ZOOM;
  }
  if (!sourceCoords) {
    return 5.8;
  }

  const rawDLon = Math.abs(sourceCoords[0] - destCoords[0]);
  const dLon = Math.min(rawDLon, 360 - rawDLon);
  const dLat = Math.abs(sourceCoords[1] - destCoords[1]);
  const span = Math.hypot(dLon, dLat);

  // Base zoom tiers:
  // - < 0.35°: handled above by isMicroClusterLeg() -> steady microClusterZoom
  // - 0.35°..18°: Regional travel (intra-Europe, Egypt, Mainland China, Korea & Japan) -> 5.8x
  // - 18°..42°: Cross-regional medium-haul flights (e.g. Munich->Cairo, Singapore->Chengdu) -> 3.6x
  // - >= 42°: Long-haul / intercontinental flights (e.g. NYC->SF, NYC->Stockholm, Tokyo->LA) -> 2.6x
  let idealZoom: number;
  if (span < 18) {
    idealZoom = 5.8;
  } else if (span < 42) {
    idealZoom = 3.6;
  } else {
    idealZoom = 2.6;
  }

  // Min/Max projected distance deadband:
  // When the leg's on-screen distance at currentZoomK is already within [MIN, MAX] and
  // currentZoomK is within the same regional tier band, hold currentZoomK for a pure pan.
  const pSource = projection(sourceCoords);
  const pDest = projection(destCoords);
  if (pSource && pDest && rawDLon < 180) {
    const projectedDist = Math.hypot(pDest[0] - pSource[0], pDest[1] - pSource[1]);
    const zoomedSpan = projectedDist * currentZoomK;
    const isWithinDistanceDeadband =
      zoomedSpan >= MIN_ZOOM_SPAN_THRESHOLD && zoomedSpan <= MAX_ZOOM_SPAN_THRESHOLD;
    const isWithinTierHysteresis =
      currentZoomK >= idealZoom * 0.78 && currentZoomK <= idealZoom * 1.35;

    if (isWithinDistanceDeadband && isWithinTierHysteresis) {
      return currentZoomK;
    }
  }

  return idealZoom;
}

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

type GardenLeaveSurface = 'schedule' | 'map';
type ScheduleViewMode = 'calendar' | 'list';

function readUrlViewState(): { surface: GardenLeaveSurface; scheduleMode: ScheduleViewMode } {
  if (typeof window === 'undefined') {
    return { surface: 'schedule', scheduleMode: 'calendar' };
  }
  const view = new URLSearchParams(window.location.search).get('view')?.trim().toLowerCase();
  if (view === 'map') {
    return { surface: 'map', scheduleMode: 'calendar' };
  }
  if (view === 'list') {
    return { surface: 'schedule', scheduleMode: 'list' };
  }
  return { surface: 'schedule', scheduleMode: 'calendar' };
}

function buildGardenLeaveUrl(surface: GardenLeaveSurface, scheduleMode: ScheduleViewMode): string {
  const url = new URL(window.location.href);
  if (surface === 'map') {
    url.searchParams.set('view', 'map');
  } else if (scheduleMode === 'list') {
    url.searchParams.set('view', 'list');
  } else {
    url.searchParams.delete('view');
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export const App: React.FC = () => {
  // Layer visibility & granularity controls
  const [granularity, setGranularity] = useState<MapGranularity>('subregion');
  const [showGraticule, setShowGraticule] = useState<boolean>(true);

  // Selection & Surface State (parse URL query state once on mount)
  const initialUrlStateRef = useRef<{ surface: GardenLeaveSurface; scheduleMode: ScheduleViewMode } | null>(null);
  if (initialUrlStateRef.current === null) {
    initialUrlStateRef.current = readUrlViewState();
  }
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const [selectedLegId, setSelectedLegId] = useState<number | null>(null);
  const [activeSurface, setActiveSurface] = useState<GardenLeaveSurface>(
    initialUrlStateRef.current.surface
  );
  const [scheduleMode, setScheduleMode] = useState<ScheduleViewMode>(
    initialUrlStateRef.current.scheduleMode
  );

  // HUD overlay refs for dynamic unobstructed-viewport centering during Journey Playback
  const headerRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const postcardRef = useRef<HTMLElement>(null);

  // Opt-In Journey Playback State
  const [isTimelineEnabled, setIsTimelineEnabled] = useState<boolean>(false);
  const [isPlayingTimeline, setIsPlayingTimeline] = useState<boolean>(false);
  const [currentTimelineIndex, setCurrentTimelineIndex] = useState<number>(0);
  const [playbackSpeedMs, setPlaybackSpeedMs] = useState<number>(1400);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [isPostcardHovered, setIsPostcardHovered] = useState<boolean>(false);

  // Lookahead & hover-intent photo preloader (0 bytes on initial load)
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

  // Map Topology Hook (self-hosted 50m world + 10m Japan for Shimanami Kaido, plus US/CA/CN Admin-1)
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

  // Automatically resolve city coordinates from the itinerary's source & dest city names
  const {
    cities: resolvedCities,
    isGeocoding,
    unresolvedCities,
  } = useResolvedCities(ITINERARY_LEGS);

  // Compute responsive region presets (e.g. dynamic viewport fit for Shimanami Kaido island stops)
  const effectiveRegions = useMemo(() => {
    const map: Record<string, RegionCameraConfig> = {};
    for (const [id, region] of Object.entries(BASE_REGIONS)) {
      if (region.fitCities && region.fitCities.length >= 2) {
        const coordsList = region.fitCities
          .map((cid) => resolvedCities[cid]?.coordinates)
          .filter((c): c is [number, number] => Boolean(c));
        const fit = computeBoundsFit(coordsList, {
          minZoom: region.zoom * 0.75,
        });
        if (fit) {
          map[id] = {
            ...region,
            center: fit.center,
            zoom: fit.zoom,
          };
          continue;
        }
      }
      map[id] = region;
    }
    return map;
  }, [computeBoundsFit, resolvedCities]);

  // Steady high-zoom level shared across the Shimanami Kaido stretch
  const shimanamiClusterZoom =
    effectiveRegions.shimanami?.zoom ?? DEFAULT_MICRO_CLUSTER_ZOOM;

  // Derived Statistics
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

  // Track active camera zoom and playback speed in refs so Follow Camera calculations read
  // latest values without re-triggering the timeline follow effect when zoom settles or speed changes.
  const currentZoomKRef = useRef<number>(zoomK);
  useEffect(() => {
    currentZoomKRef.current = zoomK;
  }, [zoomK]);

  const playbackSpeedMsRef = useRef<number>(playbackSpeedMs);
  useEffect(() => {
    playbackSpeedMsRef.current = playbackSpeedMs;
  }, [playbackSpeedMs]);

  const followRafIdRef = useRef<number | null>(null);

  // Computes the SVG viewBox center and usable dimensions of the remaining unobstructed map area
  // after excluding the top floating bar, bottom playback/legend footer, and top-left photo postcard.
  const getPlaybackViewportMetrics = useCallback((): {
    center: [number, number];
    availSvgW: number;
    availSvgH: number;
  } | null => {
    const svgEl = svgRef.current;
    if (!svgEl) return null;

    const svgRect = svgEl.getBoundingClientRect();
    if (svgRect.width <= 0 || svgRect.height <= 0) return null;

    const { width: mapW, height: mapH } = MAP_RENDER_CONFIG;
    const svgScale = Math.min(svgRect.width / mapW, svgRect.height / mapH);
    if (svgScale <= 0) return null;

    let topInset = 0;
    let bottomInset = 0;
    let leftInset = 0;

    if (headerRef.current) {
      const headerRect = headerRef.current.getBoundingClientRect();
      topInset = Math.max(0, headerRect.bottom - svgRect.top);
    }

    if (footerRef.current) {
      const footerRect = footerRef.current.getBoundingClientRect();
      bottomInset = Math.max(0, svgRect.bottom - footerRect.top);
    }

    if (postcardRef.current) {
      const postcardRect = postcardRef.current.getBoundingClientRect();
      if (postcardRect.width > 0 && postcardRect.height > 0) {
        leftInset = Math.max(0, postcardRect.right - svgRect.left);
      }
    }

    const availLeft = svgRect.left + leftInset;
    const availRight = svgRect.right;
    const availTop = svgRect.top + topInset;
    const availBottom = svgRect.bottom - bottomInset;

    if (availRight - availLeft < 40 || availBottom - availTop < 40) {
      return null;
    }

    const availCenterX = (availLeft + availRight) / 2;
    const availCenterY = (availTop + availBottom) / 2;
    const svgCenterX = svgRect.left + svgRect.width / 2;
    const svgCenterY = svgRect.top + svgRect.height / 2;

    return {
      center: [
        mapW / 2 + (availCenterX - svgCenterX) / svgScale,
        mapH / 2 + (availCenterY - svgCenterY) / svgScale,
      ],
      availSvgW: (availRight - availLeft) / svgScale,
      availSvgH: (availBottom - availTop) / svgScale,
    };
  }, [svgRef]);

  // Follow camera effect when timeline index advances (always enabled)
  const followLegDestination = useCallback(
    (legIndex: number) => {
      const leg = ITINERARY_LEGS[legIndex];
      if (!leg) return;
      const destCity = resolvedCities[leg.dest];
      const sourceCity = resolvedCities[leg.source];
      if (!destCity) return;

      // Detect whether the upcoming leg enters a micro-cluster (e.g. Kyoto -> Onomichi before Onomichi -> Setoda)
      // so the camera steps into an intermediate approach zoom on arrival before zooming to cluster scale.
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
      const isApproachingMicroCluster = !isCurrMicro && isNextMicro;

      let targetZoom = getContextualZoomForLeg(
        sourceCity?.coordinates,
        destCity.coordinates,
        leg.transport,
        currentZoomKRef.current,
        projection,
        shimanamiClusterZoom,
        isApproachingMicroCluster
      );

      const metrics = getPlaybackViewportMetrics();

      // Frame both source and destination pins within the unobstructed safe zone for every leg
      // (including transpacific legs and long vertical/horizontal legs) by capping targetZoom
      // to fit |pDest - pSource| inside (availSvgW, availSvgH) and centering on their midpoint.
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
          if (inverted) {
            focusCoords = inverted;
          }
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
    [
      resolvedCities,
      flyToCoordinates,
      getPlaybackViewportMetrics,
      projection,
      shimanamiClusterZoom,
    ]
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

  // Derive active photo hover pause flag so it automatically clears whenever playback/postcard is inactive
  const activeTimelineLeg = isTimelineEnabled
    ? ITINERARY_LEGS[currentTimelineIndex]
    : null;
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

  // Auto-advance timer when timeline playback is active (shows the city's primary cover photo
  // without auto-cycling multiple photos; pauses while hovered/touched for manual browsing)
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

  // Derive effective selected leg ID so advancing currentTimelineIndex does not require a second cascading state update
  const effectiveSelectedLegId = isTimelineEnabled
    ? (ITINERARY_LEGS[currentTimelineIndex]?.id ?? selectedLegId)
    : selectedLegId;

  // Trigger camera follow whenever currentTimelineIndex changes while timeline is enabled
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

  // Handlers
  const handleSelectRegion = useCallback(
    (region: RegionCameraConfig) => {
      flyToRegion(region, 850);
    },
    [flyToRegion]
  );

  const handleSelectCity = useCallback((cityId: string) => {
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
  }, [isTimelineEnabled]);

  const handleSelectLeg = useCallback((leg: ItineraryLegConfig) => {
    if (isTimelineEnabled) return;
    setSelectedLegId(leg.id);
    setSelectedCityId(leg.dest);
    setActivePhotoIndex(0);
  }, [isTimelineEnabled]);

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
    if (!enabled) {
      setIsPlayingTimeline(false);
      setIsPostcardHovered(false);
    }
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

  const handleOpenMap = useCallback(() => {
    setActiveSurface('map');
    const nextUrl = buildGardenLeaveUrl('map', scheduleMode);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  }, [scheduleMode]);

  const handleOpenSchedule = useCallback(() => {
    resetMapTransientState();
    setActiveSurface('schedule');
    const nextUrl = buildGardenLeaveUrl('schedule', scheduleMode);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
  }, [resetMapTransientState, scheduleMode]);

  const handleScheduleModeChange = useCallback(
    (nextMode: ScheduleViewMode) => {
      setScheduleMode(nextMode);
      if (activeSurface === 'schedule') {
        const nextUrl = buildGardenLeaveUrl('schedule', nextMode);
        window.history.replaceState(null, '', nextUrl);
      }
    },
    [activeSurface]
  );

  useEffect(() => {
    const handlePopState = () => {
      const next = readUrlViewState();
      if (next.surface === 'schedule') {
        resetMapTransientState();
        setScheduleMode(next.scheduleMode);
      }
      setActiveSurface(next.surface);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [resetMapTransientState]);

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
      {/* Top HUD: Title, Region Dropdown, Granularity, Schedule & Grid Toggle (Centered Island) */}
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
          onOpenSchedule={handleOpenSchedule}
        />
      )}

      {/* Main Declarative SVG Map Canvas */}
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

        {/* Floating Photo Postcard HUD (Desktop >= 640px during playback; mobile uses docked strip in JourneyPlayback) */}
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

        {/* Loading / Geocoding Status Banners */}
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

        {activeSurface === 'map' && ((unresolvedCities.length > 0 && !isGeocoding) || topologyError) && (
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

      {/* Default Schedule Landing Surface over Dimmed Live Vector Map */}
      {activeSurface === 'schedule' && (
        <div
          data-testid="schedule-overlay"
          onClick={handleOpenMap}
          className="absolute inset-0 z-30 flex flex-col bg-slate-950/60 backdrop-blur-[2px]"
        >
          <header className="relative z-20 shrink-0 flex justify-center px-3 pt-3 sm:px-4 sm:pt-4">
            <div
              onClick={(e) => e.stopPropagation()}
              className={`${FLOATING_ISLAND_BASE_CLASS} w-full max-w-[390px] sm:w-auto sm:max-w-none flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 px-3 py-1.5 sm:px-3.5`}
            >
              <div className="w-full sm:w-auto flex items-center justify-between sm:justify-center gap-1.5 sm:gap-2 min-w-0">
                <MainBackLink gapClassName="gap-1 sm:gap-1.5" />
                <HeaderDivider />
                <h1
                  className="flex min-w-0 items-center gap-1.5 font-bold tracking-tight text-white whitespace-nowrap"
                  title={MAP_TITLE}
                >
                  <Palmtree className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{MAP_TITLE}</span>
                </h1>
                <HeaderDivider />
                <button
                  type="button"
                  onClick={handleOpenMap}
                  title="Open Interactive Travel Map"
                  className="shrink-0 inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/15 px-2 sm:px-2.5 py-1 text-xs font-medium text-sky-300 whitespace-nowrap transition-colors hover:bg-sky-500/25 hover:text-sky-200"
                >
                  <MapIcon className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  <span>Map</span>
                </button>
              </div>
              <div className="sm:hidden w-full h-px bg-slate-800/60" aria-hidden="true" />
              <a
                href="/gardenleave/tierlist/"
                title="Open Garden Leave Tier List"
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-0.5 sm:py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white whitespace-nowrap transition-colors"
              >
                <Trophy className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Tiers</span>
              </a>
            </div>
          </header>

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
              className="w-full max-w-xl max-h-[min(82dvh,100%)]"
            />
          </div>
        </div>
      )}

      {/* Bottom HUD: Transit Legend + Opt-In Journey Playback */}
      {activeSurface === 'map' && (
        <footer
          ref={footerRef}
          className="pointer-events-none absolute bottom-0 left-0 right-0 z-20 flex flex-col items-center gap-2 p-3 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-center gap-2 pointer-events-auto">
            {!isTimelineEnabled && (
              <TransitLegendBar
                transitModes={TRANSIT_MODES}
                legsByMode={legsByMode}
              />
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
