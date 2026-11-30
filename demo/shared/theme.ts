import { configureTheme, type Theme, type ThemeVariant } from 'igniteui-webcomponents';

export const THEMES: readonly Theme[] = ['bootstrap', 'material', 'fluent', 'indigo'];

export const SIZES = { small: 1, medium: 2, large: 3 } as const;

export type Size = keyof typeof SIZES;

export interface Appearance {
  theme: Theme;
  variant: ThemeVariant;
  size: Size;
}

/** Per tab, so it survives moving between pages. */
const STORAGE_KEY = 'demo-appearance';

const LINK_ID = 'demo-theme';

const DEFAULTS: Appearance = { theme: 'bootstrap', variant: 'light', size: 'large' };

export function loadAppearance(): Appearance {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  return stored ? { ...DEFAULTS, ...JSON.parse(stored) } : DEFAULTS;
}

export function saveAppearance(appearance: Appearance): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
}

/** One stylesheet link: swapping its `href` swaps the theme. */
function themeLink(): HTMLLinkElement {
  const existing = document.getElementById(LINK_ID);

  if (existing) {
    return existing as HTMLLinkElement;
  }

  const link = document.createElement('link');
  link.id = LINK_ID;
  link.rel = 'stylesheet';
  document.head.append(link);

  return link;
}

export function applyTheme({ theme, variant }: Appearance): void {
  themeLink().href = `/node_modules/igniteui-webcomponents/themes/${variant}/${theme}.css`;
  configureTheme(theme, variant);
}
