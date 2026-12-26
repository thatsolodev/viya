import { Platform } from 'react-native';
import { recognizeWithShazam } from '../../modules/viya-potoken';
import type { Track } from '../types/music';
import { fetchWithTimeout, getProxyBaseUrl } from '../utils/network';
import { searchSpotify } from './spotifyService';

export interface SongRecognitionResult {
  status: 'matched' | 'not_found' | 'unconfigured' | 'error';
  recognizedTitle?: string;
  recognizedArtist?: string;
  tracks: Track[];
  message: string;
}

export async function recognizeWithNativeShazam(): Promise<SongRecognitionResult> {
  if (Platform.OS !== 'android') {
    return {
      status: 'unconfigured',
      tracks: [],
      message: 'On-device Shazam is available on Android. Use the mic or type lyrics below.',
    };
  }
  try {
    const match = await recognizeWithShazam();
    if (!match || !match.title) {
      return {
        status: 'not_found',
        tracks: [],
        message: 'Could not recognize the song. Hold closer to the speaker or type lyrics below.',
      };
    }
    const query = `${match.title} ${match.artist || ''}`.trim();
    const spotify = await searchSpotify(query, 6);
    if (spotify.tracks.length === 0) {
      return {
        status: 'not_found',
        recognizedTitle: match.title,
        recognizedArtist: match.artist,
        tracks: [],
        message: `Shazam heard "${match.title}"${match.artist ? ` by ${match.artist}` : ''}, but no playable match was found.`,
      };
    }
    return {
      status: 'matched',
      recognizedTitle: match.title,
      recognizedArtist: match.artist,
      tracks: spotify.tracks,
      message: `Shazam identified "${match.title}"${match.artist ? ` by ${match.artist}` : ''}`,
    };
  } catch {
    return {
      status: 'error',
      tracks: [],
      message: 'Shazam recognition failed. Check your connection or type lyrics below.',
    };
  }
}

async function uriToBase64(uri: string): Promise<string> {
  const res = await fetch(uri);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio'));
    reader.readAsDataURL(blob);
  });
}

export async function recognizeRecordedAudio(audioUri: string): Promise<SongRecognitionResult> {
  try {
    const audioBase64 = await uriToBase64(audioUri);
    if (!audioBase64) {
      return { status: 'error', tracks: [], message: 'Recorded audio clip was empty.' };
    }

    const res = await fetchWithTimeout(
      `${getProxyBaseUrl()}/api/recognize`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioBase64 }),
      },
      15_000
    );

    if (!res.ok) {
      return {
        status: 'unconfigured',
        tracks: [],
        message: 'Audio fingerprint server unavailable. You can type a heard lyric below.',
      };
    }

    const data = (await res.json()) as {
      unconfigured?: boolean;
      title?: string;
      artist?: string;
      message?: string;
    };

    if (data.unconfigured) {
      return {
        status: 'unconfigured',
        tracks: [],
        message:
          data.message ||
          'No fingerprint key (AUDD_API_TOKEN) configured on proxy. Type heard lyrics below to identify.',
      };
    }

    if (!data.title) {
      return {
        status: 'not_found',
        tracks: [],
        message: 'Could not match that audio clip. Try closer to the speaker or type heard lyrics.',
      };
    }

    const query = `${data.title} ${data.artist || ''}`.trim();
    const spotify = await searchSpotify(query, 6);
    if (spotify.tracks.length === 0) {
      return {
        status: 'not_found',
        recognizedTitle: data.title,
        recognizedArtist: data.artist,
        tracks: [],
        message: `Heard "${data.title}"${data.artist ? ` by ${data.artist}` : ''}, but no playable match was found.`,
      };
    }

    return {
      status: 'matched',
      recognizedTitle: data.title,
      recognizedArtist: data.artist,
      tracks: spotify.tracks,
      message: `Identified "${data.title}"${data.artist ? ` by ${data.artist}` : ''}`,
    };
  } catch {
    return {
      status: 'unconfigured',
      tracks: [],
      message: 'Could not reach recognition server. Type heard lyrics below to find the song.',
    };
  }
}

export async function recognizeByLyricsOrPhrase(phrase: string): Promise<SongRecognitionResult> {
  const clean = phrase.trim();
  if (!clean) {
    return { status: 'not_found', tracks: [], message: 'Enter a few words or lyrics you heard.' };
  }
  try {
    const res = await searchSpotify(clean, 8);
    if (res.tracks.length === 0) {
      return {
        status: 'not_found',
        tracks: [],
        message: `No songs found matching "${clean}".`,
      };
    }
    return {
      status: 'matched',
      recognizedTitle: res.tracks[0].title,
      recognizedArtist: res.tracks[0].artistName,
      tracks: res.tracks,
      message: `Top matches for "${clean}"`,
    };
  } catch {
    return {
      status: 'error',
      tracks: [],
      message: 'Search failed. Check your connection and try again.',
    };
  }
}
