import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export function readWebSync<T>(key: string, fallback: T): T {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export async function readPersisted<T>(key: string): Promise<T | null> {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(key);
      return raw !== null ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw !== null ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writePersisted<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value);
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(key, serialized);
      } catch {
        // ignore quota/storage errors
      }
    }
    return;
  }
  void AsyncStorage.setItem(key, serialized).catch(() => {});
}

export function removePersisted(key: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // ignore storage errors
      }
    }
    return;
  }
  void AsyncStorage.removeItem(key).catch(() => {});
}
