import { TierConfig } from '../../tiers/core/types';

export type GardenLeaveTierCategory = 'cities' | 'countries' | 'experiences';

export interface GardenLeaveRankedEntry {
  id: string;
  description?: string;
}

export interface GardenLeaveExperienceConfig {
  id: string;
  title: string;
  city?: string;
  country?: string;
  date?: string;
  tag?: 'Activity' | 'Nature' | 'Food' | 'Culture' | 'Stay';
  flag?: string;
  image?: string;
  details?: string;
}

export interface GardenLeaveTierListConfig {
  /** Exclude Home Base ('NYC') from the Cities tier pool */
  excludeHomeCity: boolean;
  /** Keep Hong Kong (SAR) as its own entry in Countries instead of folding into China */
  separateHongKongSar: boolean;
  cities: {
    tierConfig: TierConfig;
    /**
     * Canonical #1..#N ordering of city entries from ITINERARY_STOPS, pairing each city ID
     * with an optional personal description shown in Ranked List view and card popovers.
     * Any newly visited stops not listed here are automatically appended chronologically;
     * stops with startDate > today automatically park in the Upcoming Bench.
     */
    items: GardenLeaveRankedEntry[];
  };
  countries: {
    tierConfig: TierConfig;
    /**
     * Canonical #1..#N ordering of country entries (matching cityGeocoder.ts country labels,
     * with 'Hong Kong (SAR)' when separateHongKongSar is true), pairing each country ID
     * with an optional personal description.
     */
    items: GardenLeaveRankedEntry[];
  };
  experiences: {
    tierConfig: TierConfig;
    /**
     * Canonical #1..#N ordered list of Garden Leave travel experiences & highlights.
     * Seeded with illustrative starter draft entries — edit or replace freely in git.
     */
    items: GardenLeaveExperienceConfig[];
  };
}

export const GARDEN_LEAVE_TIERLIST_CONFIG: GardenLeaveTierListConfig = {
  excludeHomeCity: true,
  separateHongKongSar: true,
  cities: {
    tierConfig: {
      tierCount: 5,
      distribution: 'normal',
      spreadZ: 2.0,
      pyramidRatio: 1.75,
    },
    // Chronological draft seed — reorder or edit descriptions directly here, or paste from /tiers/
    items: [
      { id: 'SF' },
      { id: 'Stockholm' },
      { id: 'Copenhagen' },
      { id: 'Zurich' },
      {
        id: 'Grindelwald',
        description: 'Alpine ridge hikes under the Eiger North Face.',
      },
      { id: 'Vienna' },
      { id: 'Budapest' },
      { id: 'Prague' },
      { id: 'Berlin' },
      { id: 'Leipzig' },
      { id: 'Nuremberg' },
      { id: 'Munich' },
      { id: 'Singapore' },
      { id: 'Chengdu' },
      {
        id: 'Jiuzhaigou',
        description: 'Turquoise glacial pools framed by autumn foliage.',
      },
      { id: 'Emeishan' },
      { id: 'Chongqing' },
      { id: 'Wulong' },
      { id: 'Zhangjiajie' },
      { id: 'Fenghuang' },
      { id: 'Changsha' },
      { id: 'Hangzhou' },
      { id: 'Sanya' },
      { id: 'Haikou' },
      { id: 'Guangzhou' },
      { id: 'HK' },
      { id: 'Chaozhou' },
      { id: 'Shanghai' },
      { id: 'Nanjing' },
      { id: 'Seoul' },
      { id: 'Busan' },
      { id: 'Fukuoka' },
      { id: 'Hiroshima' },
      {
        id: 'Kyoto',
        description: 'Late-autumn temples, backstreets, and evening walks.',
      },
      { id: 'Onomichi' },
      {
        id: 'Setoda',
        description: 'Island-hopping cycling leg along the Shimanami Kaido.',
      },
      { id: 'Omishima' },
      { id: 'Imabari' },
      { id: 'Matsuyama' },
      {
        id: 'Tokyo',
        description: 'Two-part hub spanning neighborhoods, food, and transit.',
      },
      { id: 'Niseko' },
      { id: 'Sapporo' },
      { id: 'LA' },
      { id: 'Vail' },
      { id: 'Vancouver' },
      { id: 'Whistler' },
      { id: 'Cairo' },
      { id: 'Luxor' },
      { id: 'Dubai' },
    ],
  },
  countries: {
    tierConfig: {
      tierCount: 5,
      distribution: 'normal',
      spreadZ: 2.0,
      pyramidRatio: 1.75,
    },
    // Chronological draft seed — reorder or edit descriptions directly here, or paste from /tiers/
    items: [
      { id: 'USA' },
      { id: 'Sweden' },
      { id: 'Denmark' },
      {
        id: 'Switzerland',
        description: 'Zurich stopover + five nights in the Bernese Oberland.',
      },
      { id: 'Austria' },
      { id: 'Hungary' },
      { id: 'Czechia' },
      { id: 'Germany' },
      { id: 'Egypt' },
      { id: 'UAE' },
      { id: 'Singapore' },
      {
        id: 'China',
        description: 'Deep cross-country loop from Sichuan & Hunan to Hainan, Chaozhou, and Shanghai.',
      },
      { id: 'Hong Kong (SAR)' },
      { id: 'South Korea' },
      {
        id: 'Japan',
        description: 'Full month from Kyushu and the Shimanami Kaido up to Hokkaido.',
      },
      { id: 'Canada' },
    ],
  },
  experiences: {
    tierConfig: {
      tierCount: 5,
      distribution: 'pyramid',
      spreadZ: 2.0,
      pyramidRatio: 1.65,
    },
    // Starter draft highlights — customize or reorder in git (or via /tiers/ JSON export)
    items: [
      {
        id: 'exp-shimanami-kaido',
        title: 'Cycling the Shimanami Kaido',
        city: 'Onomichi → Imabari',
        country: 'Japan',
        date: '2026-12-08',
        tag: 'Activity',
        flag: '🚴',
        details: 'Multi-day island-hopping ride across suspension bridges over the Seto Inland Sea.',
      },
      {
        id: 'exp-grindelwald-alps',
        title: 'Bernese Oberland Alpine Hikes',
        city: 'Grindelwald',
        country: 'Switzerland',
        date: '2026-09-06',
        tag: 'Nature',
        flag: '🏔️',
        details: 'High-altitude trails overlooking the Eiger and alpine valleys.',
      },
      {
        id: 'exp-jiuzhaigou-valleys',
        title: 'Jiuzhaigou Turquoise Lakes',
        city: 'Jiuzhaigou',
        country: 'China',
        date: '2026-10-19',
        tag: 'Nature',
        flag: '🌊',
        details: 'Mineral-clear terraced pools and waterfalls in peak autumn color.',
      },
      {
        id: 'exp-chaozhou-hotpot',
        title: 'Chaozhou Hand-Cut Beef Hotpot',
        city: 'Chaozhou',
        country: 'China',
        date: '2026-11-13',
        tag: 'Food',
        flag: '🍲',
        details: 'Freshly carved cuts blanched briefly in clear savory bone broth.',
      },
      {
        id: 'exp-niseko-powder',
        title: 'Hokkaido Early-Season Powder',
        city: 'Niseko',
        country: 'Japan',
        date: '2026-12-17',
        tag: 'Activity',
        flag: '⛷️',
        details: 'Deep winter snow runs followed by an outdoor onsen soak.',
      },
      {
        id: 'exp-luxor-temples',
        title: 'Ancient Temples & Nile Crossing',
        city: 'Luxor',
        country: 'Egypt',
        date: '2026-10-09',
        tag: 'Culture',
        flag: '🏛️',
        details: 'Exploring Karnak and the Valley of the Kings along the Nile.',
      },
      {
        id: 'exp-zhangjiajie-peaks',
        title: 'Zhangjiajie Sandstone Spires',
        city: 'Zhangjiajie',
        country: 'China',
        date: '2026-10-27',
        tag: 'Nature',
        flag: '⛰️',
        details: 'Towering quartz-sandstone pillars emerging from mountain mist.',
      },
      {
        id: 'exp-munich-oktoberfest',
        title: 'Oktoberfest Week in Munich',
        city: 'Munich',
        country: 'Germany',
        date: '2026-10-02',
        tag: 'Culture',
        flag: '🍺',
        details: 'Bavarian tents, brass bands, and autumn parks.',
      },
      {
        id: 'exp-dogo-onsen',
        title: 'Post-Ride Soak at Dogo Onsen',
        city: 'Matsuyama',
        country: 'Japan',
        date: '2026-12-11',
        tag: 'Culture',
        flag: '♨️',
        details: 'Historic bathhouse recovery right after finishing the Shimanami Kaido.',
      },
      {
        id: 'exp-fukuoka-yatai',
        title: 'Fukuoka Riverside Yatai Stalls',
        city: 'Fukuoka',
        country: 'Japan',
        date: '2026-11-28',
        tag: 'Food',
        flag: '🍜',
        details: 'Late-evening tonkotsu ramen and grilled skewers along Nakasu.',
      },
      {
        id: 'exp-budapest-baths',
        title: 'Evening Thermal Baths & Danube Walk',
        city: 'Budapest',
        country: 'Hungary',
        date: '2026-09-15',
        tag: 'Activity',
        flag: '🛁',
        details: 'Steaming outdoor pools and illuminated Parliament views at night.',
      },
      {
        id: 'exp-chongqing-skyline',
        title: 'Chongqing Cliffside Nightscape',
        city: 'Chongqing',
        country: 'China',
        date: '2026-10-24',
        tag: 'Culture',
        flag: '🏮',
        details: 'Multi-level bridges, hillside walkways, and glowing riverfront towers.',
      },
    ],
  },
};
