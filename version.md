# Viya Music Player — v1.0.6 Release Notes

**Version:** `1.0.6` (`versionCode: 6`)  
**Release APK:** `android/app/build/outputs/apk/release/app-release.apk` (**13.44 MB**)

---

## Highlights

### 1. Liner Notes Redesign & Theme System
- **Themes (`ThemeContext`, `tokens.ts`, `DESIGN.md`):** Added **System**, **Super AMOLED** (`#000000`), and **Light** (`#FAF8F4`) theme support with semantic color tokens applied across Home, Search, Library, Queue, Lyrics, Settings, Mini-Player, and Bottom Navigation.
- **Redesigned Home Screen (`HomeScreen.tsx`, `LinerNotesUI.tsx`):** Rebuilt with editorial sections — Quick Grid (2-column tiles), Featured Daily Mix card, Recently Played, Made for You, Recommended Songs, Artists, 2x2 Albums Grid, and tabbed Playlists — plus working filter chips (`All`, `Music`, `Focus`, etc.).
- **Floating Pill Navigation (`MobileTabBar.tsx`) & Edge-to-Edge Fixes:** Updated the mobile bottom navigation bar to a rounded floating pill layout and fixed safe-area/gesture-bar spacing on Android.
- **Updated Branding (`assets/`, `ViyaLogo.tsx`):** Replaced the app icon, splash assets, and accent palette to match the new Viya logo.

### 2. Audio DSP, Equalizer & Caching
- **3D Spatial Audio (`SpatialAudioModal.tsx`, `spatialAudioEngine.ts`, `SpatialAudioManager.kt`, `SpatialAudioProcessor.kt`):** Added real-time 3D Spatial Audio with presets (`Music`, `Cinema`, `Concert`, `Vocal`), width/height/room/bass sliders, A/B comparison, and live Android `DynamicsProcessing` / ExoPlayer `audioSessionId` integration.
- **5-Band Equalizer (`EqualizerModal.tsx`, `streamPlayer.ts`):** Added a full 5-band Equalizer UI wired to the audio engine.
- **150-Song Cache Limit (`ViyaStreamProxy.kt`, `audioCacheService.ts`):** Replaced the 150 MB cache cap with a 150-song cache limit.

### 3. Kinetic Lyrics (`KineticLyricsView.tsx`, `kineticLyricsEngine.ts`, `LyricsScreen.tsx`)
- Added synced word-level / LRC kinetic typography lyrics with **Pop Grid** and **Focus Zoom** themes, theme-aware light/dark styling, auto-fit word sizing, and a Reduce Motion option.

### 4. Search, Voice Search & Song Radio
- **Dedicated Search & Recent Searches (`SearchScreen.tsx`):** Clicking the search bar opens the recent searches view, while search results display multi-category results (`Top result`, `Songs`, `Albums`, `Artists`, `Playlists`).
- **Headless Android Voice Search (`RecognizeSongModal.tsx`, `ViyaPoTokenModule.kt`):** Switched to Android `SpeechRecognizer` with auto-start on mic tap and trailing punctuation cleanup.
- **Meld v1.0.3 Song Radio (`recommendationEngine.ts`, `PlayerContext.tsx`):** Integrated rolling 500-track `RadioRecommendationHistory` deduplication and fixed `stopRadio` so turning off radio keeps the current playing track instead of jumping back to the pre-radio song.

### 5. Player Polish, Startup Animation & Build Optimization
- **Cursive Startup Animation (`ViyaCursiveView.kt`, `StartupSplashAnimation.tsx`):** Added a native Android cursive "viya" startup animation that plays once on launch.
- **Now Playing & Queue (`NowPlayingModal.tsx`, `PlaybackBar.tsx`, `QueueScreen.tsx`):** Fixed mobile full-width layout on the player screen, added singer/track details with "Read more" expansion, fixed buffering indicator / seekbar behavior, and removed red borders from queue tiles.
- **Removed Jam Feature:** Cleaned out Jam session UI and controls from the app.
- **Reduced APK Size (`android/gradle.properties`, `android/app/build.gradle`):** Targeted `arm64-v8a` with `expo.useLegacyPackaging=true`, `android.enableShrinkResourcesInReleaseBuilds=true`, and `expo.gif.enabled=false`, reducing the release APK to **13.44 MB**.

---

## Verification (`v1.0.6`)
- `npx tsc --noEmit`: Passed (0 errors)
- `npx expo lint`: Passed (0 errors)
- `npm test`: Passed (15/15 tests in `tests/viya.test.mjs` and `tests/player-system.test.mjs`)
- `.\gradlew.bat assembleRelease`: `BUILD SUCCESSFUL` (`13.44 MB` APK)
