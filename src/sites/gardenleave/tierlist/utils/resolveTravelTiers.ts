import {
  GARDEN_LEAVE_FINALE,
  GARDEN_LEAVE_KICKOFF,
  ITINERARY,
} from '../../config/itinerary.config';
import { CITY_PHOTOS_CONFIG, getPhotosForCity } from '../../config/photos.config';
import {
  GARDEN_LEAVE_TIERLIST_CONFIG,
  GardenLeaveTierCategory,
  GardenLeaveTierListConfig,
} from '../../config/tierlist.config';
import { CityPhotoConfig, ItineraryLegConfig, LegStatus } from '../../config/types';
import { resolveCitySync } from '../../utils/cityGeocoder';
import { getCountryFlag } from '../../utils/countryFlags';
import { computeJourneyStatuses, getLocalTodayIso } from '../../utils/legStatus';
import { RankedItem, TierConfig } from '../../../tiers/core/types';

export interface UpcomingTravelItem {
  id: string;
  title: string;
  flag: string;
  dateRange: string;
  nights: number;
  status: LegStatus;
  subtitle: string;
  country?: string;
}

export interface ResolvedCategoryPool {
  category: GardenLeaveTierCategory;
  rankedItems: RankedItem[];
  upcomingItems: UpcomingTravelItem[];
  defaultTierConfig: TierConfig;
}

export interface ResolvedGardenLeaveTiers {
  todayIso: string;
  cities: ResolvedCategoryPool;
  countries: ResolvedCategoryPool;
  experiences: ResolvedCategoryPool;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function formatCompactIso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return iso;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  return `${MONTH_SHORT[monthIdx] ?? m[2]} ${day}`;
}

function formatCompactSpan(startIso: string, endIso: string): string {
  if (!startIso) return '';
  if (!endIso || startIso === endIso) return formatCompactIso(startIso);
  return `${formatCompactIso(startIso)} – ${formatCompactIso(endIso)}`;
}

/**
 * Picks the first real (non-placeholder) user-uploaded photo for a city, if any exist.
 */
function pickRealCityCoverPhoto(cityId: string): string | undefined {
  const photos: CityPhotoConfig[] = getPhotosForCity(cityId, CITY_PHOTOS_CONFIG);
  const realPhoto = photos.find(
    (p) =>
      p.src &&
      !/placeholder$/i.test((p.caption ?? '').trim()) &&
      !/placeholder\.webp$/i.test(p.src.trim())
  );
  return realPhoto?.src;
}

function normalizeCountryKey(
  rawCountry: string,
  cityId: string,
  separateHongKongSar: boolean
): string {
  if (cityId.trim().toUpperCase() === 'HK' || rawCountry.toLowerCase().includes('sar')) {
    return separateHongKongSar ? 'Hong Kong (SAR)' : 'China';
  }
  return rawCountry || 'Other';
}

function buildDescriptionMap(
  entries: readonly { id: string; description?: string }[]
): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of entries) {
    const desc = entry.description?.trim();
    if (desc) {
      map.set(entry.id.trim().toLowerCase(), desc);
    }
  }
  return map;
}

function sortByConfiguredOrder<T extends { id: string }>(
  items: T[],
  rankedIds: readonly string[]
): T[] {
  const orderMap = new Map<string, number>();
  rankedIds.forEach((id, idx) => {
    orderMap.set(id.trim().toLowerCase(), idx);
  });

  return [...items].sort((a, b) => {
    const idxA = orderMap.get(a.id.trim().toLowerCase());
    const idxB = orderMap.get(b.id.trim().toLowerCase());
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return 0;
  });
}

interface CityAggregate {
  cityId: string;
  name: string;
  countryKey: string;
  rawCountry: string;
  flag: string;
  firstStart: string;
  lastEnd: string;
  doneNights: number;
  totalNights: number;
  status: LegStatus;
  visitCount: number;
  coverPhoto?: string;
}

/**
 * Pure resolver merging ITINERARY_STOPS, cityGeocoder metadata, legStatus dates,
 * real user-uploaded photos, and git-configured rankings into Cities, Countries, and Experiences pools.
 */
export function resolveGardenLeaveTiers(
  itinerary: readonly ItineraryLegConfig[] = ITINERARY,
  tierConfig: GardenLeaveTierListConfig = GARDEN_LEAVE_TIERLIST_CONFIG,
  todayIso: string = getLocalTodayIso()
): ResolvedGardenLeaveTiers {
  const homeCityId = itinerary[0]?.source ?? 'NYC';
  const journeyStatuses = computeJourneyStatuses([...itinerary], homeCityId, todayIso, {
    kickoffDate: GARDEN_LEAVE_KICKOFF.date,
    finaleDate: GARDEN_LEAVE_FINALE.date,
  });
  const cityDescriptions = buildDescriptionMap(tierConfig.cities.items);
  const countryDescriptions = buildDescriptionMap(tierConfig.countries.items);

  // 1. Aggregate unique destination cities in chronological order of first arrival
  const cityMap = new Map<string, CityAggregate>();

  for (const leg of itinerary) {
    const cityId = leg.dest;
    if (tierConfig.excludeHomeCity && cityId === homeCityId) {
      continue;
    }

    const legStatus = journeyStatuses.legStatuses[leg.id] ?? 'tbd';
    const existing = cityMap.get(cityId);
    if (!existing) {
      const geo = resolveCitySync(cityId);
      const rawCountry = geo?.country ?? '';
      const countryKey = normalizeCountryKey(
        rawCountry,
        cityId,
        tierConfig.separateHongKongSar
      );
      cityMap.set(cityId, {
        cityId,
        name: geo?.name ?? cityId,
        countryKey,
        rawCountry,
        flag: getCountryFlag(countryKey, cityId),
        firstStart: leg.startDate,
        lastEnd: leg.endDate,
        doneNights: legStatus === 'done' ? leg.nights : 0,
        totalNights: leg.nights,
        status: legStatus,
        visitCount: 1,
        coverPhoto: pickRealCityCoverPhoto(cityId),
      });
    } else {
      if (leg.startDate && leg.startDate < existing.firstStart) {
        existing.firstStart = leg.startDate;
      }
      if (leg.endDate && leg.endDate > existing.lastEnd) {
        existing.lastEnd = leg.endDate;
      }
      existing.totalNights += leg.nights;
      if (legStatus === 'done') {
        existing.doneNights += leg.nights;
        existing.status = 'done';
      } else if (existing.status === 'tbd' && legStatus === 'booked') {
        existing.status = 'booked';
      }
      existing.visitCount += 1;
    }
  }

  // Split cities into visited (Done) vs upcoming (Booked/TBD)
  const visitedCityItems: RankedItem[] = [];
  const upcomingCityItems: UpcomingTravelItem[] = [];

  for (const agg of cityMap.values()) {
    const dateRange = formatCompactSpan(agg.firstStart, agg.lastEnd);

    if (agg.status === 'done') {
      visitedCityItems.push({
        id: agg.cityId,
        sourceId: agg.cityId,
        title: agg.name,
        city: agg.name,
        country: agg.countryKey,
        date: dateRange,
        flag: agg.flag,
        image: agg.coverPhoto,
        details:
          cityDescriptions.get(agg.cityId.trim().toLowerCase()) ??
          `${agg.countryKey} (${dateRange}).`,
        createdAt: Date.parse(`${agg.firstStart}T00:00:00Z`) || 0,
      });
    } else {
      upcomingCityItems.push({
        id: agg.cityId,
        title: agg.name,
        flag: agg.flag,
        dateRange,
        nights: agg.totalNights,
        status: agg.status,
        country: agg.countryKey,
        subtitle: dateRange,
      });
    }
  }

  const orderedCities = sortByConfiguredOrder(
    visitedCityItems,
    tierConfig.cities.items.map((e) => e.id)
  );

  // 2. Aggregate Countries from all trip cities (visited vs upcoming)
  interface CountryAggregate {
    countryKey: string;
    flag: string;
    visitedCities: CityAggregate[];
    upcomingCities: CityAggregate[];
    firstStart: string;
    lastEnd: string;
    doneNights: number;
    totalNights: number;
    status: LegStatus;
    coverPhoto?: string;
  }

  const countryMap = new Map<string, CountryAggregate>();

  for (const agg of cityMap.values()) {
    const existing = countryMap.get(agg.countryKey);
    if (!existing) {
      countryMap.set(agg.countryKey, {
        countryKey: agg.countryKey,
        flag: agg.flag,
        visitedCities: agg.status === 'done' ? [agg] : [],
        upcomingCities: agg.status === 'done' ? [] : [agg],
        firstStart: agg.firstStart,
        lastEnd: agg.lastEnd,
        doneNights: agg.doneNights,
        totalNights: agg.totalNights,
        status: agg.status,
        coverPhoto: agg.coverPhoto,
      });
    } else {
      if (agg.status === 'done') {
        existing.visitedCities.push(agg);
        existing.status = 'done';
      } else {
        existing.upcomingCities.push(agg);
        if (existing.status === 'tbd' && agg.status === 'booked') {
          existing.status = 'booked';
        }
      }
      if (agg.firstStart && agg.firstStart < existing.firstStart) {
        existing.firstStart = agg.firstStart;
      }
      if (agg.lastEnd && agg.lastEnd > existing.lastEnd) {
        existing.lastEnd = agg.lastEnd;
      }
      existing.doneNights += agg.doneNights;
      existing.totalNights += agg.totalNights;
      if (!existing.coverPhoto && agg.coverPhoto) {
        existing.coverPhoto = agg.coverPhoto;
      }
    }
  }

  const visitedCountryItems: RankedItem[] = [];
  const upcomingCountryItems: UpcomingTravelItem[] = [];

  for (const cAgg of countryMap.values()) {
    const dateRange = formatCompactSpan(cAgg.firstStart, cAgg.lastEnd);
    const cityNames = cAgg.visitedCities.map((c) => c.name);
    const upcomingNote =
      cAgg.upcomingCities.length > 0
        ? ` (+${cAgg.upcomingCities.length} upcoming: ${cAgg.upcomingCities
            .map((c) => c.name)
            .join(', ')})`
        : '';

    if (cAgg.visitedCities.length > 0) {
      visitedCountryItems.push({
        id: cAgg.countryKey,
        sourceId: cAgg.countryKey,
        title: cAgg.countryKey,
        country: cAgg.countryKey,
        date: dateRange,
        flag: cAgg.flag,
        image: cAgg.coverPhoto,
        details:
          countryDescriptions.get(cAgg.countryKey.trim().toLowerCase()) ??
          `${cityNames.join(', ')}${upcomingNote}`,
        createdAt: Date.parse(`${cAgg.firstStart}T00:00:00Z`) || 0,
      });
    } else {
      const allUpcomingNames = cAgg.upcomingCities.map((c) => c.name).join(', ');
      upcomingCountryItems.push({
        id: cAgg.countryKey,
        title: cAgg.countryKey,
        flag: cAgg.flag,
        dateRange,
        nights: cAgg.totalNights,
        status: cAgg.status,
        subtitle: `${allUpcomingNames} · ${dateRange}`,
      });
    }
  }

  const orderedCountries = sortByConfiguredOrder(
    visitedCountryItems,
    tierConfig.countries.items.map((e) => e.id)
  );

  // 3. Experiences from declarative git config
  const experienceItems: RankedItem[] = tierConfig.experiences.items.map((exp, idx) => ({
    id: exp.id,
    sourceId: exp.id,
    title: exp.title,
    city: exp.city,
    country: exp.country,
    date: exp.date,
    tag: exp.tag,
    flag: exp.flag ?? getCountryFlag(exp.country),
    image: exp.image,
    subtitle: exp.tag || exp.city || exp.country,
    details: exp.details,
    createdAt: idx,
  }));

  return {
    todayIso,
    cities: {
      category: 'cities',
      rankedItems: orderedCities,
      upcomingItems: upcomingCityItems,
      defaultTierConfig: { ...tierConfig.cities.tierConfig },
    },
    countries: {
      category: 'countries',
      rankedItems: orderedCountries,
      upcomingItems: upcomingCountryItems,
      defaultTierConfig: { ...tierConfig.countries.tierConfig },
    },
    experiences: {
      category: 'experiences',
      rankedItems: experienceItems,
      upcomingItems: [],
      defaultTierConfig: { ...tierConfig.experiences.tierConfig },
    },
  };
}
