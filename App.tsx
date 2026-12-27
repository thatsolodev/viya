import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, Easing, Platform, StatusBar, StyleSheet, Text, UIManager, View, useWindowDimensions } from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PlayerProvider, usePlayer } from './src/context/PlayerContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { COLORS, LAYOUT, RADII, SPACING, TYPOGRAPHY } from './src/theme/tokens';
import { DesktopSidebar } from './src/components/DesktopSidebar';
import { TopBar } from './src/components/TopBar';
import { PlaybackBar } from './src/components/PlaybackBar';
import { MobileTabBar } from './src/components/MobileTabBar';
import { StartupSplashAnimation } from './src/components/StartupSplashAnimation';
import { HomeScreen } from './src/screens/HomeScreen';

const NowPlayingModal = lazy(() =>
  import('./src/components/NowPlayingModal').then((m) => ({ default: m.NowPlayingModal }))
);
const ImportPlaylistModal = lazy(() =>
  import('./src/components/ImportPlaylistModal').then((m) => ({ default: m.ImportPlaylistModal }))
);
const OnboardingModal = lazy(() =>
  import('./src/components/OnboardingModal').then((m) => ({ default: m.OnboardingModal }))
);
const PlaylistPickerModal = lazy(() =>
  import('./src/components/PlaylistPickerModal').then((m) => ({ default: m.PlaylistPickerModal }))
);
const TrackMenuModal = lazy(() =>
  import('./src/components/TrackMenuModal').then((m) => ({ default: m.TrackMenuModal }))
);
const UpdateModal = lazy(() =>
  import('./src/components/UpdateModal').then((m) => ({ default: m.UpdateModal }))
);
const SearchScreen = lazy(() =>
  import('./src/screens/SearchScreen').then((m) => ({ default: m.SearchScreen }))
);
const LibraryScreen = lazy(() =>
  import('./src/screens/LibraryScreen').then((m) => ({ default: m.LibraryScreen }))
);
const PlaylistDetailScreen = lazy(() =>
  import('./src/screens/PlaylistDetailScreen').then((m) => ({ default: m.PlaylistDetailScreen }))
);
const AlbumDetailScreen = lazy(() =>
  import('./src/screens/AlbumDetailScreen').then((m) => ({ default: m.AlbumDetailScreen }))
);
const ArtistDetailScreen = lazy(() =>
  import('./src/screens/ArtistDetailScreen').then((m) => ({ default: m.ArtistDetailScreen }))
);
const QueueScreen = lazy(() =>
  import('./src/screens/QueueScreen').then((m) => ({ default: m.QueueScreen }))
);
const LyricsScreen = lazy(() =>
  import('./src/screens/LyricsScreen').then((m) => ({ default: m.LyricsScreen }))
);
const RecentsScreen = lazy(() =>
  import('./src/screens/RecentsScreen').then((m) => ({ default: m.RecentsScreen }))
);
const SettingsScreen = lazy(() =>
  import('./src/screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);

const AppShell: React.FC = () => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= LAYOUT.desktopBreakpoint;
  const { colors, isDark } = useTheme();
  const [showStartup, setShowStartup] = useState(true);
  const {
    route,
    notice,
    canGoBack,
    goBack,
    navigate,
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    currentTrack,
    volume,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekBy,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleLikeTrack,
    settings,
  } = usePlayer();

  // Spotify-style dark scrollbars on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const styleId = 'viya-spotify-scrollbars';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = `
      * {
        scrollbar-width: thin;
        scrollbar-color: rgba(255, 255, 255, 0.28) transparent;
      }
      ::-webkit-scrollbar {
        width: 10px;
        height: 10px;
      }
      ::-webkit-scrollbar-track {
        background: transparent;
      }
      ::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.25);
        border-radius: 999px;
        border: 2px solid transparent;
        background-clip: content-box;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: rgba(255, 255, 255, 0.45);
        border: 2px solid transparent;
        background-clip: content-box;
      }
    `;
    document.head.appendChild(style);
  }, []);

  // Global Spotify-like keyboard shortcuts on web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable ||
          target.getAttribute('role') === 'slider'
        ) {
          return;
        }
      }

      if (e.key === 'Escape') {
        if (isNowPlayingModalOpen) {
          setNowPlayingModalOpen(false);
          return;
        }
      }

      const mod = e.ctrlKey || e.metaKey;

      if (e.code === 'Space' || (!mod && !e.altKey && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        togglePlayPause();
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (mod || e.shiftKey) {
          nextTrack();
        } else {
          seekBy(5);
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (mod || e.shiftKey) {
          prevTrack();
        } else {
          seekBy(-5);
        }
        return;
      }

      if ((e.key === 'ArrowUp' && (mod || e.shiftKey)) || e.key === '+' || e.key === '=') {
        e.preventDefault();
        setVolume(Math.min(1, volume + 0.05));
        return;
      }

      if ((e.key === 'ArrowDown' && (mod || e.shiftKey)) || e.key === '-') {
        e.preventDefault();
        setVolume(Math.max(0, volume - 0.05));
        return;
      }

      if (mod || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 's':
          e.preventDefault();
          toggleShuffle();
          break;
        case 'r':
          e.preventDefault();
          cycleRepeatMode();
          break;
        case 'l':
          e.preventDefault();
          if (currentTrack.id !== 'loading-track') {
            toggleLikeTrack(currentTrack.id);
          }
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    currentTrack.id,
    volume,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekBy,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleLikeTrack,
  ]);

  // Set Viya logo as browser tab favicon on Web
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.href = '/favicon.svg';
  }, []);

  // Android hardware back button handler: closes modals or pops navigation history before exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isNowPlayingModalOpen) {
        setNowPlayingModalOpen(false);
        return true;
      }
      if (canGoBack) {
        goBack();
        return true;
      }
      if (route.name !== 'home') {
        navigate({ name: 'home' });
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    canGoBack,
    goBack,
    route.name,
    navigate,
  ]);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;
  const routeKey = `${route.name}-${'id' in route ? route.id : ''}`;

  useEffect(() => {
    if (!settings.hardwareAcceleration) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }
    fadeAnim.setValue(0.88);
    slideAnim.setValue(8);
    const native = Platform.OS !== 'web';
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: native,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: native,
      }),
    ]).start();
  }, [routeKey, fadeAnim, slideAnim, settings.hardwareAcceleration]);

  useEffect(() => {
    if (!notice) {
      toastAnim.setValue(0);
      return;
    }
    toastAnim.setValue(0);
    Animated.spring(toastAnim, {
      toValue: 1,
      speed: 20,
      bounciness: 6,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [notice, toastAnim]);

  const renderScreen = () => {
    switch (route.name) {
      case 'home':
        return <HomeScreen isDesktop={isDesktop} />;
      case 'search':
        return <SearchScreen isDesktop={isDesktop} />;
      case 'library':
        return <LibraryScreen isDesktop={isDesktop} />;
      case 'playlist':
        return <PlaylistDetailScreen playlistId={route.id} isDesktop={isDesktop} />;
      case 'album':
        return <AlbumDetailScreen albumId={route.id} isDesktop={isDesktop} />;
      case 'artist':
        return <ArtistDetailScreen artistId={route.id} isDesktop={isDesktop} />;
      case 'queue':
        return <QueueScreen isDesktop={isDesktop} />;
      case 'lyrics':
        return <LyricsScreen isDesktop={isDesktop} />;
      case 'recent':
        return <RecentsScreen isDesktop={isDesktop} />;
      case 'settings':
        return <SettingsScreen isDesktop={isDesktop} />;
      default:
        return <HomeScreen isDesktop={isDesktop} />;
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.bgBase }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      <View style={styles.workspace}>
        {isDesktop && <DesktopSidebar />}

        <View
          style={[
            styles.mainPanel,
            { backgroundColor: colors.bgSurface },
            !isDesktop && styles.mainPanelMobile,
          ]}
        >
          <TopBar isDesktop={isDesktop} />
          <Animated.View
            style={[
              styles.screenWrap,
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            <Suspense
              fallback={
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <ActivityIndicator size="small" color={colors.accent} />
                </View>
              }
            >
              {renderScreen()}
            </Suspense>
          </Animated.View>
        </View>
      </View>

      <PlaybackBar isDesktop={isDesktop} />
      {!isDesktop && <MobileTabBar />}
      <Suspense fallback={null}>
        <NowPlayingModal />
        <ImportPlaylistModal />
        <OnboardingModal />
        <PlaylistPickerModal />
        <TrackMenuModal />
        <UpdateModal />
      </Suspense>

      {notice && (
        <Animated.View
          style={[
            styles.toast,
            {
              backgroundColor: isDark ? '#282828' : '#18181B',
              opacity: toastAnim,
              transform: [
                {
                  translateY: toastAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
            isDesktop && styles.toastDesktop,
          ]}
          pointerEvents="none"
        >
          <Text style={[styles.toastText, { color: '#FFFFFF' }]}>{notice}</Text>
        </Animated.View>
      )}

      {showStartup && settings.hardwareAcceleration && (
        <StartupSplashAnimation onFinish={() => setShowStartup(false)} />
      )}
    </SafeAreaView>
  );
};

const ThemedAppShell: React.FC = () => {
  const { settings } = usePlayer();
  return (
    <ThemeProvider themeMode={settings.themeMode || 'system'}>
      <AppShell />
    </ThemeProvider>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <PlayerProvider>
        <ThemedAppShell />
      </PlayerProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgBase,
  },
  workspace: {
    flex: 1,
    flexDirection: 'row',
  },
  mainPanel: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
    margin: SPACING.xs,
    borderRadius: RADII.md,
    overflow: 'hidden',
  },
  mainPanelMobile: {
    margin: 0,
    borderRadius: 0,
  },
  screenWrap: {
    flex: 1,
  },
  toast: {
    position: 'absolute',
    bottom: 132,
    alignSelf: 'center',
    backgroundColor: '#282828',
    borderRadius: RADII.sm,
    paddingHorizontal: 16,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  toastDesktop: {
    bottom: 100,
  },
  toastText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
});
