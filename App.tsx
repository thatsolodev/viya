import React, { useEffect, useRef } from 'react';
import { Animated, BackHandler, Easing, Platform, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PlayerProvider, usePlayer } from './src/context/PlayerContext';
import { COLORS, LAYOUT, RADII, SPACING, TYPOGRAPHY } from './src/theme/tokens';
import { DesktopSidebar } from './src/components/DesktopSidebar';
import { TopBar } from './src/components/TopBar';
import { PlaybackBar } from './src/components/PlaybackBar';
import { MobileTabBar } from './src/components/MobileTabBar';
import { NowPlayingModal } from './src/components/NowPlayingModal';
import { JamModal } from './src/components/JamModal';
import { ImportPlaylistModal } from './src/components/ImportPlaylistModal';
import { OnboardingModal } from './src/components/OnboardingModal';
import { PlaylistPickerModal } from './src/components/PlaylistPickerModal';
import { StartupSplash } from './src/components/StartupSplash';
import { TrackMenuModal } from './src/components/TrackMenuModal';
import { UpdateModal } from './src/components/UpdateModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { PlaylistDetailScreen } from './src/screens/PlaylistDetailScreen';
import { AlbumDetailScreen } from './src/screens/AlbumDetailScreen';
import { ArtistDetailScreen } from './src/screens/ArtistDetailScreen';
import { QueueScreen } from './src/screens/QueueScreen';
import { LyricsScreen } from './src/screens/LyricsScreen';
import { RecentsScreen } from './src/screens/RecentsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const AppShell: React.FC = () => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= LAYOUT.desktopBreakpoint;
  const {
    route,
    notice,
    canGoBack,
    goBack,
    navigate,
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    isJamModalOpen,
    setJamModalOpen,
    currentTrack,
    positionSec,
    durationSec,
    volume,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    toggleLikeTrack,
    settings,
    themeColors,
    resolvedColorMode,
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
        if (isJamModalOpen) {
          setJamModalOpen(false);
          return;
        }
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
          seekTo(Math.min(durationSec, positionSec + 5));
        }
        return;
      }

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (mod || e.shiftKey) {
          prevTrack();
        } else {
          seekTo(Math.max(0, positionSec - 5));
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
    isJamModalOpen,
    isNowPlayingModalOpen,
    setJamModalOpen,
    setNowPlayingModalOpen,
    currentTrack.id,
    durationSec,
    positionSec,
    volume,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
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
    link.type = 'image/png';
    link.href = '/favicon.png';
  }, []);

  // Android hardware back button handler: closes modals or pops navigation history before exiting
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isJamModalOpen) {
        setJamModalOpen(false);
        return true;
      }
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
    isJamModalOpen,
    setJamModalOpen,
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    canGoBack,
    goBack,
    route.name,
    navigate,
  ]);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const routeKey = `${route.name}-${'id' in route ? route.id : ''}`;

  useEffect(() => {
    if (!settings.hardwareAcceleration) {
      fadeAnim.setValue(1);
      slideAnim.setValue(0);
      return;
    }
    fadeAnim.stopAnimation();
    slideAnim.stopAnimation();
    fadeAnim.setValue(0.84);
    slideAnim.setValue(6);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 140,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [routeKey, fadeAnim, slideAnim, settings.hardwareAcceleration]);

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
    <SafeAreaView
      style={[styles.root, { backgroundColor: themeColors.bgBase }]}
      edges={['top', 'left', 'right']}
    >
      <StatusBar barStyle={resolvedColorMode === 'light' ? 'dark-content' : 'light-content'} />

      <View key={`mode-${resolvedColorMode}`} style={styles.workspace}>
        {isDesktop && <DesktopSidebar />}

        <View
          style={[
            styles.mainPanel,
            !isDesktop && styles.mainPanelMobile,
            { backgroundColor: themeColors.bgSurface },
          ]}
        >
          <TopBar isDesktop={isDesktop} />
          <Animated.View
            style={[
              styles.screenWrap,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {renderScreen()}
          </Animated.View>
        </View>
      </View>

      <PlaybackBar isDesktop={isDesktop} />
      {!isDesktop && <MobileTabBar />}
      <NowPlayingModal />
      <JamModal />
      <ImportPlaylistModal />
      <OnboardingModal />
      <PlaylistPickerModal />
      <TrackMenuModal />
      <UpdateModal />
      <StartupSplash />

      {notice && (
        <View style={[styles.toast, isDesktop && styles.toastDesktop]} pointerEvents="none">
          <Text style={styles.toastText}>{notice}</Text>
        </View>
      )}
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <PlayerProvider>
        <AppShell />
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
    bottom: 148,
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
