import type { EqPresetOption } from '../types/music';

export const EQ_FREQUENCIES_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

export const EQ_BAND_LABELS = ['31', '62', '125', '250', '500', '1K', '2K', '4K', '8K', '16K'] as const;

export const EQ_PRESETS: Record<EqPresetOption, { label: string; gainsDb: number[] }> = {
  flat: { label: 'Flat', gainsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  rock: { label: 'Rock', gainsDb: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5] },
  pop: { label: 'Pop', gainsDb: [-1, 1, 3, 4, 3, 0, -1, 1, 2, 2] },
  jazz: { label: 'Jazz', gainsDb: [3, 2, 1, 2, -2, -2, 0, 2, 3, 4] },
  'bass-boost': { label: 'Bass Boost', gainsDb: [6, 5, 4, 2, 0, 0, 0, 1, 2, 2] },
  vocal: { label: 'Vocal', gainsDb: [-2, -1, 0, 2, 4, 4, 3, 2, 0, -1] },
  warm: { label: 'Warm', gainsDb: [3, 3, 2, 1, 0, 0, -1, -2, -2, -3] },
  bright: { label: 'Bright', gainsDb: [-1, -1, 0, 0, 1, 2, 3, 4, 5, 5] },
  acoustic: { label: 'Acoustic', gainsDb: [2, 2, 1, 1, 2, 1, 2, 3, 2, 1] },
  electronic: { label: 'Electronic', gainsDb: [5, 4, 2, 0, -1, 1, 2, 3, 4, 4] },
  'late-night': { label: 'Late Night', gainsDb: [-3, -1, 1, 2, 2, 2, 1, 0, -1, -2] },
  custom: { label: 'Custom', gainsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};
