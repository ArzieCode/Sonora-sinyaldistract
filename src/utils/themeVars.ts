/**
 * Reads computed CSS variables from :root / .dark so canvas/Plotly charts
 * stay 100% synchronized with CSS variables without hardcoding hex values.
 */
export function getCssVar(name: string, fallback = ''): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}
