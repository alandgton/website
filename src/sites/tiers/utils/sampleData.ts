import { resolveGardenLeaveTiers } from '../../gardenleave/tierlist/utils/resolveTravelTiers';
import { generateItemId } from '../core/csvJsonCodec';
import { RankedItem } from '../core/types';

export function createSampleItems(): RankedItem[] {
  const base = Date.now();
  const entries: Array<Omit<RankedItem, 'id' | 'createdAt'>> = [
    {
      title: 'Cycling the Shimanami Kaido',
      details: '70 km island-hopping ride across six islands and coastal suspension bridges.',
      date: '2026-12-08',
      city: 'Onomichi',
      country: 'Japan',
      flag: '🇯🇵',
    },
    {
      title: 'Bernese Oberland Ridge Hike',
      details: 'Clear alpine trails overlooking glaciers, cliffs, and Bachalpsee.',
      date: '2026-09-06',
      city: 'Grindelwald',
      country: 'Switzerland',
      flag: '🇨🇭',
    },
    {
      title: 'Jiuzhaigou Turquoise Lakes',
      details: 'Crystal-clear mineral pools framed by peak autumn mountain foliage.',
      date: '2026-10-19',
      city: 'Jiuzhaigou',
      country: 'China',
      flag: '🇨🇳',
    },
    {
      title: 'Kyoto Early Morning Temples',
      details: 'Quiet stone alleys in Higashiyama before sunrise crowds arrive.',
      date: '2026-12-04',
      city: 'Kyoto',
      country: 'Japan',
      flag: '🇯🇵',
    },
    {
      title: 'Chaozhou Hand-Cut Beef Hotpot',
      details: 'Ultra-fresh cuts blanched for 8 seconds in clear bone broth with shacha sauce.',
      date: '2026-11-13',
      city: 'Chaozhou',
      country: 'China',
      flag: '🇨🇳',
    },
    {
      title: 'Niseko First-Tracks Powder',
      details: 'Early-season Hokkaido tree runs followed by an outdoor onsen soak.',
      date: '2026-12-17',
      city: 'Niseko',
      country: 'Japan',
      flag: '🇯🇵',
    },
    {
      title: 'Stockholm Archipelago Sunset',
      details: 'Late-summer Nordic golden hour along waterfront paths and Gamla Stan.',
      date: '2026-08-27',
      city: 'Stockholm',
      country: 'Sweden',
      flag: '🇸🇪',
    },
    {
      title: 'Valley of the Kings & Karnak',
      details: 'Monumental ancient stonework along the Nile at dawn.',
      date: '2026-10-09',
      city: 'Luxor',
      country: 'Egypt',
      flag: '🇪🇬',
    },
    {
      title: 'Fukuoka Riverside Yatai Stalls',
      details: 'Tonkotsu ramen and charcoal yakitori right beside the river.',
      date: '2026-11-28',
      city: 'Fukuoka',
      country: 'Japan',
      flag: '🇯🇵',
    },
    {
      title: 'Prague Charles Bridge Dawn Walk',
      details: 'Empty cobbled bridges and misty Gothic spires over the Vltava.',
      date: '2026-09-18',
      city: 'Prague',
      country: 'Czechia',
      flag: '🇨🇿',
    },
    {
      title: 'Budapest Evening Thermal Baths',
      details: 'Steaming outdoor pools and illuminated Parliament views along the Danube.',
      date: '2026-09-15',
      city: 'Budapest',
      country: 'Hungary',
      flag: '🇭🇺',
    },
    {
      title: 'Chongqing Cyberpunk Cliffside Walk',
      details: 'Multi-level bridges, glowing towers, and spicy hotpot above the Jialing River.',
      date: '2026-10-24',
      city: 'Chongqing',
      country: 'China',
      flag: '🇨🇳',
    },
  ];

  return entries.map((entry, idx) => ({
    ...entry,
    id: generateItemId(),
    createdAt: base + idx,
  }));
}

export function createGardenLeavePreset(category: 'cities' | 'countries'): RankedItem[] {
  const resolved = resolveGardenLeaveTiers();
  const base = Date.now();
  const sourceItems = resolved[category].rankedItems;
  return sourceItems.map((item, idx) => ({
    ...item,
    id: generateItemId(),
    createdAt: base + idx,
  }));
}
