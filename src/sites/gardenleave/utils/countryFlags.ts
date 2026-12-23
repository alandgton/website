const COUNTRY_FLAGS: Record<string, string> = {
  usa: '🇺🇸',
  'united states': '🇺🇸',
  sweden: '🇸🇪',
  denmark: '🇩🇰',
  switzerland: '🇨🇭',
  austria: '🇦🇹',
  hungary: '🇭🇺',
  czechia: '🇨🇿',
  'czech republic': '🇨🇿',
  germany: '🇩🇪',
  egypt: '🇪🇬',
  uae: '🇦🇪',
  'united arab emirates': '🇦🇪',
  singapore: '🇸🇬',
  china: '🇨🇳',
  'china (sar)': '🇭🇰',
  'hong kong': '🇭🇰',
  'hong kong (sar)': '🇭🇰',
  'south korea': '🇰🇷',
  'korea, republic of': '🇰🇷',
  japan: '🇯🇵',
  canada: '🇨🇦',
  uk: '🇬🇧',
  'united kingdom': '🇬🇧',
  france: '🇫🇷',
  italy: '🇮🇹',
  spain: '🇪🇸',
  netherlands: '🇳🇱',
  turkey: '🇹🇷',
  thailand: '🇹🇭',
  taiwan: '🇹🇼',
  australia: '🇦🇺',
};

/**
 * Resolves a country flag emoji from a country name (or city ID fallback such as 'HK').
 */
export function getCountryFlag(country?: string, cityId?: string): string {
  if (cityId?.trim().toUpperCase() === 'HK') return '🇭🇰';
  const normalized = country?.trim().toLowerCase();
  if (!normalized) return '🌐';
  return COUNTRY_FLAGS[normalized] ?? '🌐';
}
