# Viya

A cross-platform music streaming and library client built with **Expo**, **React Native**, and **TypeScript**, supporting Android, iOS, and Web with a responsive desktop/mobile UI.

## Features

- **Cross-Platform UI**: Adaptive layout with a desktop sidebar, mobile tab bar, persistent playback bar, and full-screen Now Playing modal.
- **Multi-Source Music & Metadata**: Search, stream, and browse tracks, albums, and artists across YouTube Music, JioSaavn, and Spotify metadata services, with automatic track matching and recommendations.
- **Playback & Audio**:
  - Background audio playback via `expo-audio` on Android and iOS.
  - Web playback support with keyboard shortcuts and custom stream/iframe handling.
  - Custom Android native module (`modules/viya-potoken`) for PO token minting, local stream & SABR proxying, and stream extraction.
- **Library & Playlists**: Manage liked tracks, custom playlists, listening history (`Recents`), queue management, and playlist importing.
- **Lyrics & Jam**: Dedicated lyrics view and Jam session modal.

## Tech Stack

- **Framework**: Expo (`~58.1.3`), React Native (`0.88.2`), React (`19.3.0`), TypeScript (`~6.0.3`)
- **Audio & Storage**: `expo-audio`, `@react-native-async-storage/async-storage`
- **UI & Icons**: `@expo/vector-icons`, `react-native-safe-area-context`
- **Native Module**: Local Expo module in `modules/viya-potoken` (Android)
- **Build & Tooling**: EAS Build (`eas.json`), ESLint (`eslint-config-expo`)

## Project Structure

```text
├── App.tsx                  # Root app shell, responsive layout, and web keyboard shortcuts
├── app.json                 # Expo configuration (com.viya.music, permissions, plugins)
├── eas.json                 # EAS build profiles (development, preview, production)
├── modules/
│   └── viya-potoken/        # Local Android Expo module (PO token, stream & SABR proxy)
├── scripts/
│   └── spotifyProxy.mjs     # Local CORS proxy for web development
└── src/
    ├── audio/               # Stream player, synth engine, and YouTube iframe player
    ├── components/          # Shared UI (PlaybackBar, DesktopSidebar, MobileTabBar, modals)
    ├── context/             # Global PlayerContext state
    ├── data/                # Static catalog and lyrics data
    ├── screens/             # Home, Search, Library, Playlist, Album, Artist, Queue, Lyrics, Recents, Settings
    ├── services/            # YouTube Music, JioSaavn, Spotify, lyrics, track matching, recommendations
    ├── theme/               # Design tokens (colors, spacing, typography, layout)
    ├── types/               # TypeScript definitions
    └── utils/               # Formatting, networking, storage, color extraction, crypto helpers
```

## Getting Started

### Prerequisites

- Node.js (LTS recommended)
- npm
- Android Studio / Android SDK (for local Android builds) or EAS CLI (`npx eas-cli@latest`) for cloud builds

### Installation

```bash
npm install
```

### Running the App

- **Start Expo Dev Server**:
  ```bash
  npm start
  ```
- **Android (Native Development Build)**:
  Because this project includes a custom native module (`modules/viya-potoken`), use a development build rather than Expo Go:
  ```bash
  npm run android
  ```
- **iOS**:
  ```bash
  npm run ios
  ```
- **Web**:
  In one terminal, start the local web CORS proxy (runs on port `8787` by default):
  ```bash
  npm run web-proxy
  ```
  In another terminal, start the web app:
  ```bash
  npm run web
  ```

## Scripts & Checks

| Command | Description |
| --- | --- |
| `npm start` | Start the Expo development server |
| `npm run android` | Build and run on Android |
| `npm run ios` | Build and run on iOS |
| `npm run web` | Start Expo for Web |
| `npm run web-proxy` | Start the local web proxy (`scripts/spotifyProxy.mjs`) |
| `npm run lint` | Run `expo lint` |
| `npx tsc --noEmit` | Run TypeScript typechecking |

## Building with EAS

EAS Build profiles are configured in `eas.json`:

- **Development client**: `npx eas-cli@latest build --profile development --platform android`
- **Preview APK**: `npx eas-cli@latest build --profile preview --platform android`
- **Production**: `npx eas-cli@latest build --profile production --platform android`

## License

See [LICENSE](./LICENSE) for details.
