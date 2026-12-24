import { useMemo } from 'react';
import { geoGraticule, geoPath, GeoProjection } from 'd3-geo';
import type { FeatureCollection, Geometry } from 'geojson';
import type {
  CityComputedStats,
  CityConfig,
  ItineraryLegConfig,
  LegStatus,
  MapRenderConfig,
} from '../../config/types';
import { SETO_INLAND_ISLANDS } from '../../config/setoInlandIslands.config';
import { computeDirectionalTransitLine } from '../../utils/arcMath';
import {
  indexGeoJsonFeatures,
  mapCitiesToAdmin1Features,
  mapCitiesToCountryFeatures,
} from '../../utils/regionHitTesting';
import { computeSmartLabelLayout, LabelInputNode } from '../../utils/labelLayout';
import { getCityPinRadius, hasJapanFeature } from './utils';
import type { CityViewMeta, ComputedLineEntry, ProjectedCityNode } from './types';

const EMPTY_NEIGHBORS = new Set<string>();

interface UseMapLayersDataArgs {
  projection: GeoProjection;
  zoomK: number;
  invScale: number;
  labelScaleBoost: number;
  mapConfig: MapRenderConfig;
  cities: Record<string, CityConfig>;
  cityStats: Record<string, CityComputedStats>;
  itinerary: ItineraryLegConfig[];
  cityStatuses: Record<string, LegStatus>;
  currentCityId: string | null;
  countriesGeoJson: FeatureCollection<Geometry> | null;
  admin1GeoJson: FeatureCollection<Geometry> | null;
  selectedCityId: string | null;
  isTimelineEnabled: boolean;
  currentTimelineLegIndex: number;
}

export function useMapLayersData({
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
}: UseMapLayersDataArgs) {
  const pathGenerator = useMemo(() => geoPath(projection), [projection]);
  const spherePath = useMemo(() => pathGenerator({ type: 'Sphere' }) || '', [pathGenerator]);
  const graticulePath = useMemo(() => {
    const graticule = geoGraticule().step([15, 15]);
    return pathGenerator(graticule()) || '';
  }, [pathGenerator]);

  const indexedCountries = useMemo(
    () => indexGeoJsonFeatures(countriesGeoJson),
    [countriesGeoJson]
  );
  const indexedAdmin1 = useMemo(
    () => indexGeoJsonFeatures(admin1GeoJson),
    [admin1GeoJson]
  );
  const cityToCountryFeatureIds = useMemo(
    () => mapCitiesToCountryFeatures(indexedCountries, cities),
    [indexedCountries, cities]
  );
  const { cityToAdmin1Ids, subdividedCountryNames } = useMemo(
    () => mapCitiesToAdmin1Features(indexedAdmin1, cities),
    [indexedAdmin1, cities]
  );

  const countryPaths = useMemo(
    () =>
      indexedCountries
        .map((item) => ({
          id: item.id,
          normName: item.normName,
          d: pathGenerator(item.feature) || '',
        }))
        .filter((item) => Boolean(item.d)),
    [indexedCountries, pathGenerator]
  );

  const admin1Paths = useMemo(() => {
    if (indexedAdmin1.length === 0) return [];
    return indexedAdmin1
      .map((item) => ({
        id: item.id,
        d: pathGenerator(item.feature) || '',
      }))
      .filter((item) => Boolean(item.d));
  }, [indexedAdmin1, pathGenerator]);

  const setoIslandPaths = useMemo(
    () =>
      SETO_INLAND_ISLANDS.features
        .map((item) => ({
          id: item.id as string,
          d: pathGenerator(item) || '',
        }))
        .filter((item) => Boolean(item.d)),
    [pathGenerator]
  );

  const projectedCities = useMemo(() => {
    const map: Record<string, ProjectedCityNode> = {};
    for (const [id, city] of Object.entries(cities)) {
      const pt = projection(city.coordinates);
      if (pt) map[id] = { city, x: pt[0], y: pt[1] };
    }
    return map;
  }, [cities, projection]);

  const homeCityId = itinerary[0]?.source ?? 'NYC';

  const cityViewMeta = useMemo(() => {
    const neighborsByCity: Record<string, Set<string>> = {};
    for (const leg of itinerary) {
      if (!neighborsByCity[leg.source]) neighborsByCity[leg.source] = new Set();
      if (!neighborsByCity[leg.dest]) neighborsByCity[leg.dest] = new Set();
      neighborsByCity[leg.source].add(leg.dest);
      neighborsByCity[leg.dest].add(leg.source);
    }

    const meta: Record<string, CityViewMeta> = {};
    for (const cityId of Object.keys(cities)) {
      const stats = cityStats[cityId];
      const totalNights = stats?.totalNights ?? 0;
      const connectionCount =
        (stats?.arrivals.length ?? 0) + (stats?.departures.length ?? 0);
      const isHomeCity = cityId === homeCityId;
      const nightBonus =
        totalNights === 0 ? -0.4 : Math.min(2.0, Math.sqrt(totalNights) * 0.38);
      const baseRadiusUnscaled = isHomeCity ? 4.8 : 2.8 + nightBonus;

      meta[cityId] = {
        totalNights,
        connectionCount,
        isHomeCity,
        baseRadiusUnscaled,
        neighbors: neighborsByCity[cityId] ?? EMPTY_NEIGHBORS,
      };
    }

    return meta;
  }, [cities, cityStats, homeCityId, itinerary]);

  const computedLines = useMemo(() => {
    const directedPairs = new Set<string>();
    for (const leg of itinerary) {
      directedPairs.add(`${leg.source}__${leg.dest}`);
    }

    const list: ComputedLineEntry[] = [];
    itinerary.forEach((leg, index) => {
      const sourceNode = projectedCities[leg.source];
      const destNode = projectedCities[leg.dest];
      if (!sourceNode || !destNode) return;

      const isBidirectional = directedPairs.has(`${leg.dest}__${leg.source}`);
      const parallelOffsetPx = isBidirectional
        ? mapConfig.bidirectionalParallelOffset * invScale
        : 0;

      const sourceBaseR = cityViewMeta[leg.source]?.baseRadiusUnscaled ?? 2.4;
      const destBaseR = cityViewMeta[leg.dest]?.baseRadiusUnscaled ?? 2.4;
      const sourcePinR = (sourceBaseR + 0.75) * invScale;
      const destPinR = (destBaseR + 0.75) * invScale;

      const line = computeDirectionalTransitLine(
        sourceNode.city.coordinates,
        destNode.city.coordinates,
        projection,
        mapConfig.width,
        parallelOffsetPx,
        mapConfig.antimeridianThresholdRatio,
        sourcePinR,
        destPinR,
        [sourceNode.x, sourceNode.y],
        [destNode.x, destNode.y]
      );
      if (line) list.push({ leg, index, line });
    });

    return list;
  }, [
    cityViewMeta,
    invScale,
    itinerary,
    mapConfig.antimeridianThresholdRatio,
    mapConfig.bidirectionalParallelOffset,
    mapConfig.width,
    projectedCities,
    projection,
  ]);

  const activeTimelineLeg = isTimelineEnabled ? itinerary[currentTimelineLegIndex] : null;
  const activeTimelineSource = activeTimelineLeg?.source;
  const activeTimelineDest = activeTimelineLeg?.dest;

  const visitedCitiesInTimeline = useMemo(() => {
    if (!isTimelineEnabled) return null;
    const set = new Set<string>();
    for (let i = 0; i <= currentTimelineLegIndex && i < itinerary.length; i++) {
      set.add(itinerary[i].source);
      set.add(itinerary[i].dest);
    }
    return set;
  }, [currentTimelineLegIndex, isTimelineEnabled, itinerary]);

  const labelFontSize = 8.6 * invScale * labelScaleBoost;

  const smartLabelPlacements = useMemo(() => {
    const nodes: LabelInputNode[] = Object.values(projectedCities).map(({ city, x, y }) => {
      const meta = cityViewMeta[city.id];
      const totalNights = meta?.totalNights ?? 0;
      const connectionCount = meta?.connectionCount ?? 0;
      const isHomeCity = meta?.isHomeCity ?? false;

      const isCurrentCity = !isTimelineEnabled && currentCityId === city.id;
      const isSelected = selectedCityId === city.id;
      const isTimelineActiveDest = activeTimelineDest === city.id;
      const isTimelineActiveSource = activeTimelineSource === city.id;
      const isConnectedToSelectedCity = Boolean(
        selectedCityId !== null && meta?.neighbors.has(selectedCityId)
      );

      const radius = getCityPinRadius(meta?.baseRadiusUnscaled ?? 2.8, invScale, {
        isSelected,
        isTimelineActiveDest,
        isTimelineActiveSource,
        isConnectedToSelectedCity,
      });

      let priority = totalNights * 100 + connectionCount * 15;
      if (isSelected) priority += 100000;
      if (isTimelineActiveDest) priority += 90000;
      if (isTimelineActiveSource) priority += 80000;
      if (isCurrentCity) priority += 78000;
      if (isHomeCity) priority += 75000;
      if (isConnectedToSelectedCity) priority += 50000;

      return {
        id: city.id,
        name: city.name,
        x,
        y,
        radius,
        priority,
        forceShow:
          isSelected ||
          isTimelineActiveDest ||
          isTimelineActiveSource ||
          isHomeCity ||
          isCurrentCity,
      };
    });

    return computeSmartLabelLayout(nodes, invScale, labelFontSize, zoomK);
  }, [
    activeTimelineDest,
    activeTimelineSource,
    cityViewMeta,
    currentCityId,
    invScale,
    isTimelineEnabled,
    labelFontSize,
    projectedCities,
    selectedCityId,
    zoomK,
  ]);

  const {
    visitedCountryFeatureIds,
    bookedCountryFeatureIds,
    activeCountryFeatureIds,
    visitedAdmin1FeatureIds,
    bookedAdmin1FeatureIds,
    activeAdmin1FeatureIds,
  } = useMemo(() => {
    const visitedCountries = new Set<string>();
    const bookedCountries = new Set<string>();
    const activeCountries = new Set<string>();
    const visitedAdmin1 = new Set<string>();
    const bookedAdmin1 = new Set<string>();
    const activeAdmin1 = new Set<string>();

    const activeCityIds = visitedCitiesInTimeline
      ? Array.from(visitedCitiesInTimeline)
      : Object.keys(cities);

    for (const cityId of activeCityIds) {
      const status = cityStatuses[cityId] ?? 'tbd';
      if (status === 'done') {
        for (const cId of cityToCountryFeatureIds[cityId] ?? []) visitedCountries.add(cId);
        for (const aId of cityToAdmin1Ids[cityId] ?? []) visitedAdmin1.add(aId);
      } else if (status === 'booked') {
        for (const cId of cityToCountryFeatureIds[cityId] ?? []) bookedCountries.add(cId);
        for (const aId of cityToAdmin1Ids[cityId] ?? []) bookedAdmin1.add(aId);
      }
    }

    const focusCityId = selectedCityId ?? activeTimelineDest ?? null;
    if (focusCityId) {
      for (const cId of cityToCountryFeatureIds[focusCityId] ?? []) activeCountries.add(cId);
      for (const aId of cityToAdmin1Ids[focusCityId] ?? []) activeAdmin1.add(aId);
    }

    return {
      visitedCountryFeatureIds: visitedCountries,
      bookedCountryFeatureIds: bookedCountries,
      activeCountryFeatureIds: activeCountries,
      visitedAdmin1FeatureIds: visitedAdmin1,
      bookedAdmin1FeatureIds: bookedAdmin1,
      activeAdmin1FeatureIds: activeAdmin1,
    };
  }, [
    activeTimelineDest,
    cities,
    cityStatuses,
    cityToAdmin1Ids,
    cityToCountryFeatureIds,
    selectedCityId,
    visitedCitiesInTimeline,
  ]);

  const isJapanVisited = useMemo(
    () => hasJapanFeature(visitedCountryFeatureIds),
    [visitedCountryFeatureIds]
  );
  const isJapanBooked = useMemo(
    () => !isJapanVisited && hasJapanFeature(bookedCountryFeatureIds),
    [bookedCountryFeatureIds, isJapanVisited]
  );
  const isJapanActive = useMemo(
    () => hasJapanFeature(activeCountryFeatureIds),
    [activeCountryFeatureIds]
  );

  return {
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
  };
}
