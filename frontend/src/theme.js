// Colour themes. The CSS for each theme lives in styles.css under [data-theme="..."].
// The choice is remembered in the browser (localStorage).

export const THEMES = [
  { id: 'slate', label: 'Slate' },
  { id: 'party', label: 'Party' },
  { id: 'ocean', label: 'Ocean' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'light', label: 'Light' },
];

export const DEFAULT_THEME = 'slate';
const KEY = 'qb_theme';

export function getTheme() {
  const saved = localStorage.getItem(KEY);
  return THEMES.some((t) => t.id === saved) ? saved : DEFAULT_THEME;
}

export function applyTheme(id) {
  const root = document.documentElement;
  root.dataset.theme = id;
  const meta = document.querySelector('meta[name="theme-color"]');
  const bg = getComputedStyle(root).getPropertyValue('--bg').trim();
  if (meta && bg) meta.setAttribute('content', bg);
}

export function setTheme(id) {
  localStorage.setItem(KEY, id);
  applyTheme(id);
}
