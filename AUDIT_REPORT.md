# Viya Security & Quality Audit Report

## Summary of Findings

| # | Issue | Severity | Status |
|---|---|---|---|
| 1 | Local proxy CORS `*`, arbitrary path forwarding, unbounded body, raw error leakage | High | Resolved |
| 2 | Native playback async race (`ensureNativeAudioReady`) & stale `effectiveVolume` ref | High | Resolved |
| 3 | Native Android/iOS persistence gap (`localStorage` only) | High | Resolved |
| 4 | Hardcoded `127.0.0.1:8787`, duplicated helpers, missing fetch timeouts, unbounded caches | Medium | Resolved |
| 5 | `navigate` state updater race & `OnboardingModal` Step 2 re-fetch | Medium | Resolved |
| 6 | Unused `VersionPickerModal` / `versionPickerTrack` dead code | Low | Resolved |

---

## Detailed Log

### Issue 1: Local Proxy Security Hardening
- **Severity**: High
- **Affected Files**: `scripts/spotifyProxy.mjs`
- **Root Cause**:
  - `Access-Control-Allow-Origin: *` allowed any origin to query the local proxy.
  - `/api/innertube` and `/api/spotify-open` forwarded arbitrary subpaths without allowlisting.
  - POST request bodies were buffered without a byte limit, and upstream `fetch` calls had no timeout.
  - `502` responses returned raw `String(err)`.
- **Fix Applied**:
  - Restricted `Access-Control-Allow-Origin` to `localhost`/`127.0.0.1` or `process.env.ALLOWED_ORIGIN` with `Vary: Origin` and `X-Content-Type-Options: nosniff`.
  - Allowlisted InnerTube subpaths (`/search`, `/player`, `/browse`, `/next`) and Spotify Open subpaths (`/api/server-time`, `/api/token`), and matched `/api/stream` and `/api/spotify-gql` exactly.
  - Added `readBoundedBody` (1 MB max, returning `413`) and `15_000 ms` / `25_000 ms` timeouts on upstream requests.
  - Sanitized `502`/`413` error responses.
- **Testing Performed**: `node --check scripts/spotifyProxy.mjs`.
- **Verification Result**: Passed (`node check exit: 0`).
- **Remaining Risks**: Localhost-only dev proxy; production web deployments require an authenticated reverse proxy with explicit `ALLOWED_ORIGIN`.

### Issue 2: Native Playback Async Race & Stale Volume Ref
- **Severity**: High
- **Affected Files**: `src/audio/streamPlayer.ts`, `src/context/PlayerContext.tsx`
- **Root Cause**: `loadAndPlay` on native awaited `ensureNativeAudioReady()` without a cancellation nonce, and `streamPlayer.setCallbacks` captured initial `effectiveVolume` in a `useEffect(..., [])` closure.
- **Fix Applied**: Added `nativeLoadNonce` in `streamPlayer.ts` (incremented on `loadAndPlay`, `pause`, `clear`) and `effectiveVolumeRef` in `PlayerContext.tsx`.
- **Testing Performed**: `npx tsc --noEmit`.
- **Verification Result**: Passed (`tsc exit: 0`).
- **Remaining Risks**: Native audio playback path requires an Android/iOS development build to runtime-test on hardware.

### Issue 3: Native Android/iOS Persistence Gap
- **Severity**: High
- **Affected Files**: `src/utils/storage.ts`, `src/context/PlayerContext.tsx`, `src/components/OnboardingModal.tsx`, `package.json`
- **Root Cause**: Persistence relied exclusively on `window.localStorage`, which is unavailable on React Native Android/iOS.
- **Fix Applied**: Installed `@react-native-async-storage/async-storage` via `npx expo install`, created `src/utils/storage.ts` (`readWebSync`, `readPersisted`, `writePersisted`, `removePersisted`), hydrated native state on mount, and gated `OnboardingModal` on `onboardingReady`.
- **Testing Performed**: `npx tsc --noEmit`.
- **Verification Result**: Passed (`tsc exit: 0`).
- **Remaining Risks**: None on web; native persistence requires a device/emulator build with `AsyncStorage` native module linked.

### Issue 4: Centralized Proxy Config, Fetch Timeouts & Bounded Caches
- **Severity**: Medium
- **Affected Files**: `src/utils/network.ts`, `src/services/spotifyService.ts`, `src/services/youtubeMusicService.ts`, `src/services/playlistImportService.ts`, `src/services/lyricsService.ts`, `src/utils/colorExtractor.ts`
- **Root Cause**: Hardcoded `http://127.0.0.1:8787`, duplicated `getInnerTubeBase()`, unbounded `Map` caches, and `fetch()` calls without timeouts.
- **Fix Applied**: Created `src/utils/network.ts` with `getProxyBaseUrl()` (`EXPO_PUBLIC_PROXY_URL` fallback), shared `getInnerTubeBase()`, `fetchWithTimeout()` (`12_000 ms` default), and `BoundedMap` (`100–250` entries).
- **Testing Performed**: `npx tsc --noEmit`.
- **Verification Result**: Passed (`tsc exit: 0`).
- **Remaining Risks**: None.

### Issue 5: Atomic Navigation State & OnboardingModal Re-fetch Fix
- **Severity**: Medium
- **Affected Files**: `src/context/PlayerContext.tsx`, `src/components/OnboardingModal.tsx`
- **Root Cause**: `navigate` updated `history` and `historyIndex` in separate state setters, and `OnboardingModal` Step 2 re-ran `fetchArtistsForLanguages` whenever `catalogArtists` updated.
- **Fix Applied**: Combined `history` and `historyIndex` into atomic `navState` in `PlayerContext.tsx`, and replaced `catalogArtists` dependency in `OnboardingModal.tsx` with `catalogArtistsRef`.
- **Testing Performed**: `npx tsc --noEmit`.
- **Verification Result**: Passed (`tsc exit: 0`).
- **Remaining Risks**: None.

### Issue 6: Dead Code Cleanup (`VersionPickerModal`)
- **Severity**: Low
- **Affected Files**: `src/components/VersionPickerModal.tsx` (deleted), `src/context/PlayerContext.tsx`
- **Root Cause**: Unused modal and context methods remained after removing the version change button.
- **Fix Applied**: Removed `VersionPickerModal.tsx` and `versionPickerTrack` / `chooseYouTubeMatchForTrack` / `resetYouTubeMatchForTrack` from `PlayerContext.tsx`.
- **Testing Performed**: `npx tsc --noEmit`.
- **Verification Result**: Passed (`tsc exit: 0`).
- **Remaining Risks**: None.
