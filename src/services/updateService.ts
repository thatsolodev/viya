import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { fetchWithTimeout } from '../utils/network';
import { readPersisted, writePersisted } from '../utils/storage';

const GITHUB_RELEASES_LATEST_URL = 'https://api.github.com/repos/thatsolodev/viya/releases/latest';
const DOWNLOADED_UPDATE_KEY = 'viya_downloaded_update_version';

export interface AppUpdateInfo {
  version: string;
  releaseName: string;
  notes: string;
  downloadUrl: string;
}

function parseVersionParts(raw: string): number[] {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0];
  return clean.split('.').map((part) => {
    const n = parseInt(part, 10);
    return Number.isFinite(n) ? n : 0;
  });
}

export function isNewerVersion(remote: string, current: string): boolean {
  const a = parseVersionParts(remote);
  const b = parseVersionParts(current);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    if (av > bv) return true;
    if (av < bv) return false;
  }
  return false;
}

export function getCurrentAppVersion(): string {
  return Constants.expoConfig?.version || '1.0.1';
}

export async function markUpdateDownloaded(version: string): Promise<void> {
  await writePersisted(DOWNLOADED_UPDATE_KEY, version.replace(/^v/i, ''));
}

export async function checkForGitHubUpdate(): Promise<AppUpdateInfo | null> {
  if (Platform.OS !== 'android') return null;
  try {
    const res = await fetchWithTimeout(
      GITHUB_RELEASES_LATEST_URL,
      {
        headers: {
          Accept: 'application/vnd.github+json',
        },
      },
      8000
    );
    if (!res.ok) return null;

    const data = (await res.json()) as {
      tag_name?: string;
      name?: string;
      body?: string;
      html_url?: string;
      draft?: boolean;
      prerelease?: boolean;
      assets?: Array<{ name?: string; browser_download_url?: string }>;
    };

    if (data.draft || data.prerelease || !data.tag_name) return null;

    const currentVersion = getCurrentAppVersion();
    const remoteVersion = data.tag_name.replace(/^v/i, '');
    if (!isNewerVersion(remoteVersion, currentVersion)) return null;

    const alreadyDownloaded = await readPersisted<string>(DOWNLOADED_UPDATE_KEY);
    if (alreadyDownloaded && !isNewerVersion(remoteVersion, alreadyDownloaded)) {
      return null;
    }

    const apkAsset = data.assets?.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url
    );
    const downloadUrl = apkAsset?.browser_download_url || data.html_url;
    if (!downloadUrl) return null;

    return {
      version: remoteVersion,
      releaseName: data.name || `Viya ${data.tag_name}`,
      notes: (data.body || '').trim(),
      downloadUrl,
    };
  } catch {
    return null;
  }
}
