/** sRGB → OKLCH。用感知均勻的色彩空間，距離才等於「看起來差多少」。 */
export type Color = { L: number; a: number; b: number; C: number; h: number };

export function parseColor(hex: string): Color {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, a: A, b: B, C: Math.hypot(A, B), h: (Math.atan2(B, A) * 180) / Math.PI };
}

export const isNeutral = (c: Color) => c.C < 0.035;
export const difference = (x: Color, y: Color) => Math.hypot(x.L - y.L, x.a - y.a, x.b - y.b);
export const hueGap = (x: Color, y: Color) => { const d = Math.abs(x.h - y.h) % 360; return d > 180 ? 360 - d : d; };

/** -1（打架）到 1（同色系）。中性色跟誰都合，但不加滿分。 */
export function harmony(x: Color, y: Color): number {
  if (isNeutral(x) || isNeutral(y)) return 0.6;
  const gap = hueGap(x, y);
  if (gap < 30) return 1;
  if (gap < 60) return 0.3;
  // 夾在中間的色相最容易打架，彩度越高越明顯；接近對比色時緩和。
  const clash = Math.min(1, (x.C + y.C) / 0.25);
  return gap > 150 ? 0.3 - 0.3 * clash : -clash;
}

export function colorName(c: Color): string {
  if (isNeutral(c)) return c.L > 0.85 ? "白" : c.L < 0.32 ? "黑" : "灰";
  const h = (c.h + 360) % 360;
  if (h < 45) return c.L < 0.45 ? "酒紅" : "紅";
  if (h < 75) return "橘";
  if (h < 125) return "黃";
  if (h < 175) return "綠";
  if (h < 225) return "藍綠";
  return c.L > 0.7 ? "淺藍" : "藍";
}
