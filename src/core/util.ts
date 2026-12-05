export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export const uid = () => Math.random().toString(36).slice(2, 10);

/** Round to `d` decimals, normalising -0 and non-finite values to 0. */
export const num = (v: number, d = 2) => {
  const n = +(+v).toFixed(d);
  return Object.is(n, -0) || !isFinite(n) ? 0 : n;
};

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export function hex2rgb(h: string): [number, number, number] {
  let s = String(h).replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  const n = parseInt(s, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export const rgb2hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');

export const slugify = (s: string) =>
  (s || 'scene').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scene';
