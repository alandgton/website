import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GeoProjection } from 'd3-geo';
import type { FeatureCollection, Geometry } from 'geojson';
import {
  CityComputedStats,
  CityConfig,
  CityPhotoConfig,
  ItineraryLegConfig,
  LegStatus,
  MapGranularity,
  MapRenderConfig,
  TransitMode,
  TransitModeStyleConfig,
} from '../config/types';
import { CitiesLayer } from './map/CitiesLayer';
import { CityLabelsLayer } from './map/CityLabelsLayer';
import { GeographyLayer } from './map/GeographyLayer';
import { MapHoverTooltip } from './map/MapHoverTooltip';
import { TransitArrowsLayer } from './map/TransitArrowsLayer';
import { TransitLinesLayer } from './map/TransitLinesLayer';
import { useMapLayersData } from './map/useMapLayersData';
import type { MapHoverTooltipHandle } from './map/types';

interface TravelMapCanvasProps {
  svgRef: React.RefObject<SVGSVGElement>;
  cameraGroupRef: React.RefObject<SVGGElement>;
  projection: GeoProjection;
  zoomK: number;
  invScale: number;
  labelScaleBoost: number;
  mapConfig: MapRenderConfig;
  cities: Record<string, CityConfig>;
  cityStats: Record<string, CityComputedStats>;
  cityPhotos?: Record<string, CityPhotoConfig[]>;
  itinerary: ItineraryLegConfig[];
  transitModes: Record<TransitMode, TransitModeStyleConfig>;
  legStatuses: Record<number, LegStatus>;
  cityStatuses: Record<string, LegStatus>;
  currentCityId: string | null;
  countriesGeoJson: FeatureCollection<Geometry> | null;
  admin1GeoJson: FeatureCollection<Geometry> | null;
  isLoadingAdmin1?: boolean;
  granularity: MapGranularity;
  showGraticule: boolean;
  selectedCityId: string | null;
  selectedLegId: number | null;
  isTimelineEnabled: boolean;
  currentTimelineLegIndex: number; // 0-based index into itinerary
  onSelectCity: (cityId: string) => void;
  onSelectLeg: (leg: ItineraryLegConfig) => void;
  onClearSelection: () => void;
  onHoverCity?: (cityId: string | null) => void;
}

export const TravelMapCanvas: React.FC<TravelMapCanvasProps> = React.memo(({
  svgRef,
  cameraGroupRef,
  projection,
  zoomK,
  invScale,
  labelScaleBoost,
  mapConfig,
  cities,
  cityStats,
  cityPhotos,
  itinerary,
  transitModes,
  legStatuses,
  cityStatuses,
  currentCityId,
  countriesGeoJson,
  admin1GeoJson,
  isLoadingAdmin1 = false,
  granularity,
  showGraticule,
  selectedCityId,
  selectedLegId,
  isTimelineEnabled,
  currentTimelineLegIndex,
  onSelectCity,
  onSelectLeg,
  onClearSelection,
  onHoverCity,
}) => {
  const isSubregion = granularity === 'subregion';
  const isNone = granularity === 'none';

  const containerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<MapHoverTooltipHandle>(null);
  const [hoveredLegId, setHoveredLegId] = useState<number | null>(null);

  useEffect(() => {
    if (isTimelineEnabled) {
      setHoveredLegId(null);
      tooltipRef.current?.hide();
    }
  }, [isTimelineEnabled]);

  const {
    spherePath,
    graticulePath,
    countryPaths,
    admin1Paths,
    setoIslandPaths,
    subdividedCountryNames,
    projectedCities,
    homeCityId,
    cityViewMeta,
    computedLines,
    activeTimelineSource,
    activeTimelineDest,
    visitedCitiesInTimeline,
    labelFontSize,
    smartLabelPlacements,
    visitedCountryFeatureIds,
    bookedCountryFeatureIds,
    activeCountryFeatureIds,
    visitedAdmin1FeatureIds,
    bookedAdmin1FeatureIds,
    activeAdmin1FeatureIds,
    isJapanVisited,
    isJapanBooked,
    isJapanActive,
  } = useMapLayersData({
    projection,
    zoomK,
    invScale,
    labelScaleBoost,
    mapConfig,
    cities,
    cityStats,
    itinerary,
    cityStatuses,
    currentCityId,
    countriesGeoJson,
    admin1GeoJson,
    selectedCityId,
    isTimelineEnabled,
    currentTimelineLegIndex,
  });

  const handleBackgroundClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (e.target === e.currentTarget || (e.target as SVGElement).dataset.bg === 'true') {
        onClearSelection();
      }
    },
    [onClearSelection]
  );

  const showCityTooltip = useCallback(
    (cityId: string, clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        tooltipRef.current?.show({
          type: 'city',
          x: clientX - rect.left,
          y: clientY - rect.top,
          cityId,
        });
      }
    },
    []
  );

  const handleEnterCity = useCallback(
    (cityId: string, clientX: number, clientY: number) => {
      onHoverCity?.(cityId);
      showCityTooltip(cityId, clientX, clientY);
    },
    [onHoverCity, showCityTooltip]
  );

  const handleLeaveCity = useCallback(() => {
    onHoverCity?.(null);
    tooltipRef.current?.hide();
  }, [onHoverCity]);

  const showLegTooltip = useCallback(
    (leg: ItineraryLegConfig, clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        tooltipRef.current?.show({
          type: 'leg',
          x: clientX - rect.left,
          y: clientY - rect.top,
          leg,
        });
      }
    },
    []
  );

  const handleEnterLeg = useCallback(
    (leg: ItineraryLegConfig, clientX: number, clientY: number) => {
      setHoveredLegId(leg.id);
      showLegTooltip(leg, clientX, clientY);
    },
    [showLegTooltip]
  );

  const handleLeaveLeg = useCallback((legId: number) => {
    setHoveredLegId((prev) => (prev === legId ? null : prev));
    tooltipRef.current?.hide();
  }, []);

  const handleSvgMouseLeave = useCallback(() => {
    setHoveredLegId(null);
    onHoverCity?.(null);
    tooltipRef.current?.hide();
  }, [onHoverCity]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full bg-slate-950 overflow-hidden select-none"
    >
      {/* Subtle radial atmospheric glow behind the globe */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(14, 165, 233, 0.08) 0%, rgba(15, 23, 42, 0.4) 55%, rgba(6, 9, 19, 0.95) 100%)',
        }}
      />

      <svg
        ref={svgRef}
        viewBox={`0 0 ${mapConfig.width} ${mapConfig.height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
        onClick={handleBackgroundClick}
        onMouseLeave={handleSvgMouseLeave}
      >
        <defs>
          <radialGradient id="oceanGradient" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#0b1528" />
            <stop offset="70%" stopColor="#070d19" />
            <stop offset="100%" stopColor="#040811" />
          </radialGradient>
        </defs>

        <rect
          width={mapConfig.width}
          height={mapConfig.height}
          fill="transparent"
          data-bg="true"
        />

        {/* D3 Zoom/Pan Transform Container (updated directly via DOM ref during gestures for 60-120fps) */}
        <g ref={cameraGroupRef}>
          <GeographyLayer
            spherePath={spherePath}
            countryPaths={countryPaths}
            admin1Paths={admin1Paths}
            setoIslandPaths={setoIslandPaths}
            graticulePath={graticulePath}
            subdividedCountryNames={subdividedCountryNames}
            visitedCountryFeatureIds={visitedCountryFeatureIds}
            bookedCountryFeatureIds={bookedCountryFeatureIds}
            activeCountryFeatureIds={activeCountryFeatureIds}
            visitedAdmin1FeatureIds={visitedAdmin1FeatureIds}
            bookedAdmin1FeatureIds={bookedAdmin1FeatureIds}
            activeAdmin1FeatureIds={activeAdmin1FeatureIds}
            isSubregion={isSubregion}
            isLoadingAdmin1={isLoadingAdmin1}
            isNone={isNone}
            showGraticule={showGraticule}
            isJapanVisited={isJapanVisited}
            isJapanBooked={isJapanBooked}
            isJapanActive={isJapanActive}
          />

          <TransitLinesLayer
            computedLines={computedLines}
            transitModes={transitModes}
            legStatuses={legStatuses}
            isTimelineEnabled={isTimelineEnabled}
            currentTimelineLegIndex={currentTimelineLegIndex}
            selectedLegId={selectedLegId}
            selectedCityId={selectedCityId}
            invScale={invScale}
            onSelectLeg={onSelectLeg}
            onEnterLeg={handleEnterLeg}
            onMoveLeg={showLegTooltip}
            onLeaveLeg={handleLeaveLeg}
          />

          <CitiesLayer
            projectedCities={projectedCities}
            cityViewMeta={cityViewMeta}
            cityStatuses={cityStatuses}
            currentCityId={currentCityId}
            selectedCityId={selectedCityId}
            activeTimelineSource={activeTimelineSource}
            activeTimelineDest={activeTimelineDest}
            visitedCitiesInTimeline={visitedCitiesInTimeline}
            isTimelineEnabled={isTimelineEnabled}
            invScale={invScale}
            onSelectCity={onSelectCity}
            onEnterCity={handleEnterCity}
            onMoveCity={showCityTooltip}
            onLeaveCity={handleLeaveCity}
          />

          <TransitArrowsLayer
            computedLines={computedLines}
            transitModes={transitModes}
            isTimelineEnabled={isTimelineEnabled}
            selectedLegId={selectedLegId}
            selectedCityId={selectedCityId}
            hoveredLegId={hoveredLegId}
            invScale={invScale}
          />

          <CityLabelsLayer
            projectedCities={projectedCities}
            cityViewMeta={cityViewMeta}
            cityStatuses={cityStatuses}
            smartLabelPlacements={smartLabelPlacements}
            selectedCityId={selectedCityId}
            activeTimelineDest={activeTimelineDest}
            visitedCitiesInTimeline={visitedCitiesInTimeline}
            isTimelineEnabled={isTimelineEnabled}
            labelFontSize={labelFontSize}
            invScale={invScale}
            labelScaleBoost={labelScaleBoost}
          />
        </g>
      </svg>

      {/* Isolated Imperative Hover Tooltip (0 canvas re-renders on mousemove/city hover) */}
      <MapHoverTooltip
        ref={tooltipRef}
        containerRef={containerRef}
        cities={cities}
        cityStats={cityStats}
        cityPhotos={cityPhotos}
        transitModes={transitModes}
        homeCityId={homeCityId}
      />
    </div>
  );
});
