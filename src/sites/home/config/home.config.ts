export interface HomeProfileConfig {
  name: string;
  subtitle: string;
  /** Optional photo path/URL; renders a portrait placeholder silhouette when omitted. */
  photoUrl?: string;
  photoAlt: string;
}

export interface CatCoatPalette {
  cream: string;
  creamShadow: string;
  gingerDeep: string;
  charcoal: string;
  charcoalDeep: string;
  charcoalHighlight: string;
  nosePink: string;
  earPink: string;
  eyeOuter: string;
  eyeInner: string;
  cushionBase: string;
  cushionAccent: string;
}

export type CatId = 'candy' | 'gilbert' | 'yumi';

export interface HomeCatConfig {
  /** Stable identifier used for tab state, URL deep-linking, and 3D coat selection. */
  id: CatId;
  /** Cat display name shown in the card badge and tab switcher. */
  name: string;
  /** Short coat-family descriptor used in accessible labels (e.g. "Calico", "Bicolor"). */
  coatLabel: string;
  /** Three representative coat swatch hex colors displayed in the tab pill. */
  swatchColors: [string, string, string];
  /** Interaction hint displayed beneath the 3D viewport on pointer devices. */
  desktopHint: string;
  /** Interaction hint displayed beneath the 3D viewport on coarse/touch viewports. */
  touchHint: string;
  /** Coat and stage color palette tuned for alanton.at's dark slate/sky aesthetic. */
  palette: CatCoatPalette;
}

/**
 * Evergreen profile configuration for Alan Ton @ Home (/home/).
 * Update `photoUrl` here without touching view components.
 */
export const HOME_PROFILE_CONFIG: HomeProfileConfig = {
  name: 'Alan Ton',
  subtitle: '🌃 🗽 🤖 🏂 🐈',
  photoUrl: '/home/profile.jpg',
  photoAlt: 'Alan Ton',
};

/**
 * Declarative configuration for Candy (default cat on /home/).
 * Customize the cat's name, hints, or coat palette here without editing 3D scene code.
 */
export const CANDY_CAT_CONFIG: HomeCatConfig = {
  id: 'candy',
  name: 'Candy',
  coatLabel: 'Calico',
  swatchColors: ['#f4f0e8', '#cd7527', '#1d1915'],
  desktopHint: 'Stroke over Candy to pet · Drag outside to orbit',
  touchHint: 'Stroke to pet · Drag outside to rotate',
  palette: {
    cream: '#f4f0e8',
    creamShadow: '#d8d0c2',
    gingerDeep: '#8c3f11',
    charcoal: '#1d1915',
    charcoalDeep: '#0e0c0a',
    charcoalHighlight: '#8b7452',
    nosePink: '#2c1f1d',
    earPink: '#927170',
    eyeOuter: '#6b8756',
    eyeInner: '#bec98c',
    cushionBase: '#383b43',
    cushionAccent: '#4f535d',
  },
};

/**
 * Declarative configuration for Gilbert (bicolor slate-grey & snowy-white shorthair cat on /home/).
 */
export const GILBERT_CAT_CONFIG: HomeCatConfig = {
  id: 'gilbert',
  name: 'Gilbert',
  coatLabel: 'Bicolor',
  swatchColors: ['#f6f6f3', '#4f535a', '#24262a'],
  desktopHint: 'Stroke over Gilbert to pet · Drag outside to orbit',
  touchHint: 'Stroke to pet · Drag outside to rotate',
  palette: {
    cream: '#f6f6f3',
    creamShadow: '#d8dbe0',
    gingerDeep: '#2d3036',
    charcoal: '#3f4247',
    charcoalDeep: '#24262a',
    charcoalHighlight: '#7a7e85',
    nosePink: '#e4a1ab',
    earPink: '#d9a4ab',
    eyeOuter: '#577f55',
    eyeInner: '#b9d8a2',
    cushionBase: '#383b43',
    cushionAccent: '#4f535d',
  },
};

/**
 * Declarative configuration for Yumi (medium ginger mackerel tabby shorthair cat on /home/).
 */
export const YUMI_CAT_CONFIG: HomeCatConfig = {
  id: 'yumi',
  name: 'Yumi',
  coatLabel: 'Orange Tabby',
  swatchColors: ['#f6ede1', '#e49240', '#b65817'],
  desktopHint: 'Stroke over Yumi to pet · Drag outside to orbit',
  touchHint: 'Stroke to pet · Drag outside to rotate',
  palette: {
    cream: '#f6ede1',
    creamShadow: '#e4cfb5',
    gingerDeep: '#b65817',
    charcoal: '#8d3e10',
    charcoalDeep: '#6d2c09',
    charcoalHighlight: '#efaa5e',
    nosePink: '#df8b8a',
    earPink: '#e4a9a2',
    eyeOuter: '#7a8a4b',
    eyeInner: '#d8dc92',
    cushionBase: '#383b43',
    cushionAccent: '#4f535d',
  },
};

export const HOME_CATS: HomeCatConfig[] = [
  CANDY_CAT_CONFIG,
  GILBERT_CAT_CONFIG,
  YUMI_CAT_CONFIG,
];

export const DEFAULT_HOME_CAT_ID: CatId = 'candy';
