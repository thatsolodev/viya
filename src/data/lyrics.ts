import { LyricLine } from '../types/music';

const LYRICS_BY_TRACK: Record<string, LyricLine[]> = {
  'track-1': [
    { timeSec: 0, text: 'City lights dissolve into the glass horizon' },
    { timeSec: 12, text: 'Static on the wire, hum of distant thunder' },
    { timeSec: 24, text: 'Every frequency is pulling us closer' },
    { timeSec: 36, text: 'Through the sodium glow of midnight avenues' },
    { timeSec: 48, text: 'Hold the signal steady till the morning breaks' },
    { timeSec: 64, text: 'Analog reflections on the wet pavement' },
    { timeSec: 80, text: 'We are weightless in the afterglow' },
    { timeSec: 96, text: 'No need to speak, the rhythm knows the way' },
    { timeSec: 114, text: 'Glass horizon, fading into gold' },
    { timeSec: 136, text: 'Hold the signal steady till the morning breaks' },
  ],
  'track-2': [
    { timeSec: 0, text: 'Sodium rain against the windshield glass' },
    { timeSec: 14, text: 'Two AM on the bridge, nobody else awake' },
    { timeSec: 28, text: 'Subway vents breathing steam into the cold' },
    { timeSec: 42, text: 'Trace the skyline with a quiet pulse' },
    { timeSec: 58, text: 'Every shadow turns to amber and blue' },
    { timeSec: 74, text: 'Let the tape spin slow till the storm clears' },
    { timeSec: 92, text: 'Sodium rain, washing all the noise away' },
  ],
  'track-4': [
    { timeSec: 0, text: 'Warm light spilling through the amber room' },
    { timeSec: 12, text: 'Vinyl spinning softly in the corner' },
    { timeSec: 24, text: 'Velvet curtains catching every echo' },
    { timeSec: 38, text: 'You move like smoke across a quiet floor' },
    { timeSec: 52, text: 'Slow burn, no rush to reach the end' },
    { timeSec: 68, text: 'Rhodes chords hanging in the midnight air' },
    { timeSec: 84, text: 'Stay a little longer in the amber room' },
    { timeSec: 102, text: 'Time slows down when the needle drops' },
  ],
  'track-7': [
    { timeSec: 0, text: 'A signal in the fog across the harbor' },
    { timeSec: 14, text: 'Echoes bouncing off the concrete pier' },
    { timeSec: 28, text: 'Guitars ringing out in monochrome' },
    { timeSec: 44, text: 'We follow every line into the static' },
    { timeSec: 60, text: 'Nothing stays silent for too long' },
    { timeSec: 78, text: 'A signal in the fog, calling us home' },
  ],
  'track-9': [
    { timeSec: 0, text: 'Raindrops shimmer on the Shibuya glass' },
    { timeSec: 16, text: 'Neon reflections in a thousand puddles' },
    { timeSec: 32, text: 'Footsteps sync to a 124-beat pulse' },
    { timeSec: 48, text: 'Two AM and the city is still breathing' },
    { timeSec: 66, text: 'Subway reflections carry us through the night' },
    { timeSec: 86, text: 'Lost in the crowd, found in the groove' },
  ],
  'track-11': [
    { timeSec: 0, text: 'Soft piano notes over Montmartre rooftops' },
    { timeSec: 15, text: 'Rain taps gently on the café awning' },
    { timeSec: 30, text: 'Upright bass walks down a cobblestone street' },
    { timeSec: 46, text: 'Midnight quartet playing just for two' },
    { timeSec: 64, text: 'Brass and brushed snare in the cool air' },
  ],
  'track-13': [
    { timeSec: 0, text: 'Sunrise hitting gold along the lakefront' },
    { timeSec: 12, text: 'Southside windows rolled down in July' },
    { timeSec: 24, text: 'Bassline heavy like an old-school tape' },
    { timeSec: 38, text: 'Every block has a story in the concrete' },
    { timeSec: 52, text: 'We built something timeless out of nothing' },
    { timeSec: 68, text: 'Southside gold, shining through the haze' },
  ],
};

export function getLyricsForTrack(trackId: string, title: string, artistName: string): LyricLine[] {
  if (LYRICS_BY_TRACK[trackId]) {
    return LYRICS_BY_TRACK[trackId];
  }
  return [
    { timeSec: 0, text: `${title} — ${artistName}` },
    { timeSec: 12, text: 'Drifting through the late-night frequency' },
    { timeSec: 26, text: 'Every chord carries a quiet memory' },
    { timeSec: 42, text: 'Lights low, volume up, let the rhythm breathe' },
    { timeSec: 58, text: 'Holding onto the melody till dawn' },
  ];
}

export function findActiveLyricIndex(lines: LyricLine[], positionSec: number): number {
  let active = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (positionSec >= lines[i].timeSec) {
      active = i;
    } else {
      break;
    }
  }
  return active;
}
