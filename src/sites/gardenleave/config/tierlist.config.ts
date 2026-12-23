import { TierConfig } from '../../tiers/core/types';

export type GardenLeaveTierCategory = 'cities' | 'countries' | 'experiences';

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
     * Canonical #1..#N ordering of city IDs from ITINERARY_STOPS.
     * Seeded in chronological draft order — reorder here or export JSON from /tiers/ to update.
     * Any newly visited stops not listed here are automatically appended chronologically;
     * stops with startDate > today automatically park in the Upcoming Bench.
     */
    rankedIds: string[];
    /** Optional personal notes shown in Live List view and card detail popovers */
    notes: Record<string, string>;
  };
  countries: {
    tierConfig: TierConfig;
    /**
     * Canonical #1..#N ordering of country names (matching cityGeocoder.ts country labels,
     * with 'Hong Kong (SAR)' when separateHongKongSar is true).
     */
    rankedIds: string[];
    notes: Record<string, string>;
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
    // Chronological draft seed — replace with your personal #1..#N order anytime
    rankedIds: [
      'SF',
      'Stockholm',
      'Copenhagen',
      'Zurich',
      'Grindelwald',
      'Vienna',
      'Budapest',
      'Prague',
      'Berlin',
      'Leipzig',
      'Nuremberg',
      'Munich',
      'Cairo',
      'Luxor',
      'Dubai',
      'Singapore',
      'Chengdu',
      'Jiuzhaigou',
      'Emeishan',
      'Chongqing',
      'Wulong',
      'Zhangjiajie',
      'Fenghuang',
      'Changsha',
      'Hangzhou',
      'Sanya',
      'Haikou',
      'Guangzhou',
      'HK',
      'Chaozhou',
      'Shanghai',
      'Nanjing',
      'Seoul',
      'Busan',
      'Fukuoka',
      'Hiroshima',
      'Kyoto',
      'Onomichi',
      'Setoda',
      'Omishima',
      'Imabari',
      'Matsuyama',
      'Tokyo',
      'Niseko',
      'Sapporo',
      'LA',
      'Vail',
      'Vancouver',
      'Whistler',
    ],
    notes: {
      Grindelwald: 'Alpine ridge hikes under the Eiger North Face.',
      Jiuzhaigou: 'Turquoise glacial pools framed by autumn foliage.',
      Setoda: 'Island-hopping cycling leg along the Shimanami Kaido.',
      Kyoto: 'Late-autumn temples, backstreets, and evening walks.',
      Tokyo: 'Two-part hub spanning neighborhoods, food, and transit.',
    },
  },
  countries: {
    tierConfig: {
      tierCount: 5,
      distribution: 'normal',
      spreadZ: 2.0,
      pyramidRatio: 1.75,
    },
    // Chronological draft seed — replace with your personal #1..#N order anytime
    rankedIds: [
      'USA',
      'Sweden',
      'Denmark',
      'Switzerland',
      'Austria',
      'Hungary',
      'Czechia',
      'Germany',
      'Egypt',
      'UAE',
      'Singapore',
      'China',
      'Hong Kong (SAR)',
      'South Korea',
      'Japan',
      'Canada',
    ],
    notes: {
      Switzerland: 'Zurich stopover + five nights in the Bernese Oberland.',
      China: 'Deep cross-country loop from Sichuan & Hunan to Hainan, Chaozhou, and Shanghai.',
      Japan: 'Full month from Kyushu and the Shimanami Kaido up to Hokkaido.',
    },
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
