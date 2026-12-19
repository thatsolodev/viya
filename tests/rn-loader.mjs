import { registerHooks } from 'node:module';

const memoryStorage = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (memoryStorage.has(k) ? memoryStorage.get(k) : null),
    setItem: (k, v) => memoryStorage.set(k, String(v)),
    removeItem: (k) => memoryStorage.delete(k),
  },
  location: { hostname: '127.0.0.1', port: '18787', origin: 'http://127.0.0.1:18787' },
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') {
      return { url: new URL('./mocks/react-native.mjs', import.meta.url).href, shortCircuit: true };
    }
    if (specifier === '@react-native-async-storage/async-storage') {
      return { url: new URL('./mocks/async-storage.mjs', import.meta.url).href, shortCircuit: true };
    }
    if (specifier === 'expo-constants') {
      return { url: new URL('./mocks/expo-constants.mjs', import.meta.url).href, shortCircuit: true };
    }
    if (specifier.startsWith('.') && !/\.(ts|tsx|js|mjs|cjs)$/.test(specifier) && context.parentURL) {
      for (const ext of ['.ts', '.tsx', '.mjs', '.js']) {
        try {
          return nextResolve(specifier + ext, context);
        } catch {
          // try next extension
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
