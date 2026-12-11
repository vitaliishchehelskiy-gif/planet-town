// Compact number formatting: 999, 1.2K, 34.5M …
const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];

export function fmt(n) {
  if (!Number.isFinite(n)) return '∞';
  if (n < 1000) return String(Math.floor(n));
  let u = 0;
  while (n >= 1000 && u < UNITS.length - 1) { n /= 1000; u++; }
  return (n >= 100 ? Math.floor(n) : Math.floor(n * 10) / 10) + UNITS[u];
}

// Income per second: show one decimal for small values.
export function fmtRate(n) {
  if (n > 0 && n < 10) return (Math.round(n * 10) / 10).toString();
  return fmt(n);
}
