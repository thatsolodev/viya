import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { BoundedMap } from './network';

export interface ExtractedPalette {
  primaryRgb: string;
  secondaryRgb: string;
}

const colorCache = new BoundedMap<string, ExtractedPalette>(200);

function hexToRgb(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '62, 134, 114';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((v) => Number.isNaN(v))) return '62, 134, 114';
  return `${r}, ${g}, ${b}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function boostVibrancy(r: number, g: number, b: number): string {
  const [h, s, l] = rgbToHsl(r, g, b);
  const boostedS = Math.min(0.75, Math.max(0.34, s * 1.25));
  const clampedL = Math.min(0.56, Math.max(0.28, l));
  return hslToRgb(h, boostedS, clampedL).join(', ');
}

function extractFromPixels(pixels: Uint8ClampedArray): ExtractedPalette | null {
  const primarySum = [0, 0, 0];
  let primaryCount = 0;
  const secondarySum = [0, 0, 0];
  let secondaryCount = 0;

  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const [, s, l] = rgbToHsl(r, g, b);
    if (l < 0.08 || l > 0.92) continue;

    if (s >= 0.22) {
      primarySum[0] += r;
      primarySum[1] += g;
      primarySum[2] += b;
      primaryCount += 1;
    } else {
      secondarySum[0] += r;
      secondarySum[1] += g;
      secondarySum[2] += b;
      secondaryCount += 1;
    }
  }

  if (primaryCount === 0 && secondaryCount === 0) return null;

  const p =
    primaryCount > 0
      ? [
          Math.round(primarySum[0] / primaryCount),
          Math.round(primarySum[1] / primaryCount),
          Math.round(primarySum[2] / primaryCount),
        ]
      : [
          Math.round(secondarySum[0] / secondaryCount),
          Math.round(secondarySum[1] / secondaryCount),
          Math.round(secondarySum[2] / secondaryCount),
        ];

  const s =
    secondaryCount > 0
      ? [
          Math.round(secondarySum[0] / secondaryCount),
          Math.round(secondarySum[1] / secondaryCount),
          Math.round(secondarySum[2] / secondaryCount),
        ]
      : [Math.round(p[0] * 0.65), Math.round(p[1] * 0.65), Math.round(p[2] * 0.65)];

  return {
    primaryRgb: boostVibrancy(p[0], p[1], p[2]),
    secondaryRgb: boostVibrancy(s[0], s[1], s[2]),
  };
}

export function useCoverColors(imageUrl: string, fallbackHex: string): ExtractedPalette {
  const fallbackRgb = hexToRgb(fallbackHex);
  const [extractedState, setExtractedState] = useState<{ url: string; palette: ExtractedPalette } | null>(null);

  useEffect(() => {
    if (colorCache.has(imageUrl) || Platform.OS !== 'web' || typeof window === 'undefined' || !imageUrl) {
      return;
    }

    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        const extracted = extractFromPixels(data);
        if (extracted && !cancelled) {
          colorCache.set(imageUrl, extracted);
          setExtractedState({ url: imageUrl, palette: extracted });
        }
      } catch {
        // Host blocked canvas pixel access — keep fallback
      }
    };
    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, fallbackHex]);

  const cached = colorCache.get(imageUrl);
  if (cached) return cached;
  if (extractedState && extractedState.url === imageUrl) return extractedState.palette;
  return { primaryRgb: fallbackRgb, secondaryRgb: fallbackRgb };
}
