import React from 'react';
import { Animated, Image, Modal, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useSwipeTrack } from '../hooks/useSwipeTrack';
import { COLORS, ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { formatDuration } from '../utils/format';
import { useCoverColors } from '../utils/colorExtractor';
import { Artwork } from './Artwork';
import { InteractiveSlider } from './InteractiveSlider';

export const NowPlayingModal: React.FC = () => {
  const { width } = useWindowDimensions();
  const {
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    currentTrack,
    isPlaying,
    positionSec,
    durationSec,
    shuffle,
    repeatMode,
    radioSeed,
    toggleSongRadio,
    stopRadio,
    jamSession,
    setJamModalOpen,
    sleepRemainingMin,
    setSleepTimer,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    toggleShuffle,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    navigate,
  } = usePlayer();

  const coverPalette = useCoverColors(currentTrack.artworkUrl, currentTrack.accentColor);
  const { translateX: artTranslateX, panHandlers: artSwipeHandlers } = useSwipeTrack({
    onNext: nextTrack,
    onPrev: prevTrack,
  });

  if (!isNowPlayingModalOpen) return null;
  const liked = isTrackLiked(currentTrack.id);
  const progress = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;
  const artSize = Math.min(width - SPACING.xxl * 2, 340);

  const cycleSleepTimer = () => {
    if (!sleepRemainingMin) setSleepTimer(15);
    else if (sleepRemainingMin <= 15) setSleepTimer(30);
    else if (sleepRemainingMin <= 30) setSleepTimer(60);
    else setSleepTimer(null);
  };

  return (
    <Modal
      visible={isNowPlayingModalOpen}
      animationType="slide"
      transparent={false}
      onRequestClose={() => setNowPlayingModalOpen(false)}
    >
      <View
        style={[
          styles.container,
          { backgroundColor: '#121312' },
        ]}
      >
        <Image
          source={{ uri: currentTrack.artworkUrl }}
          style={[
            styles.backdropArt,
            Platform.OS === 'web'
              ? ({ filter: 'blur(56px) saturate(1.35) brightness(0.45)' } as object)
              : null,
          ]}
          blurRadius={Platform.OS === 'web' ? 56 : 36}
          resizeMode="cover"
        />
        <View
          style={[
            styles.tintOverlay,
            Platform.OS === 'web'
              ? ({
                  backgroundImage: `radial-gradient(circle at 50% 18%, rgba(${coverPalette.secondaryRgb}, 0.55) 0%, transparent 62%), linear-gradient(180deg, rgba(${coverPalette.primaryRgb}, 0.88) 0%, #141514 58%, #090a09 100%)`,
                } as object)
              : { backgroundColor: `rgba(${coverPalette.primaryRgb}, 0.52)` },
          ]}
        />

        <View style={styles.header}>
          <Pressable
            onPress={() => setNowPlayingModalOpen(false)}
            style={styles.iconBtn}
            accessibilityLabel="Close player"
          >
            <Ionicons name="chevron-down" size={26} color={COLORS.textPrimary} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text style={styles.headerLabel}>
              {radioSeed ? 'PLAYING FROM RADIO' : 'PLAYING FROM ALBUM'}
            </Text>
            <Text numberOfLines={1} style={styles.headerAlbum}>
              {radioSeed ? `${radioSeed.title} Radio` : currentTrack.albumTitle}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setNowPlayingModalOpen(false);
              navigate({ name: 'queue' });
            }}
            style={styles.iconBtn}
            accessibilityLabel="Open queue"
          >
            <Ionicons name="list" size={22} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <Animated.View
          style={[styles.artworkArea, { transform: [{ translateX: artTranslateX }] }]}
          {...artSwipeHandlers}
        >
          <Artwork
            uri={currentTrack.artworkUrl}
            size={artSize}
            rounded="md"
            fallbackColor={currentTrack.accentColor}
          />
        </Animated.View>

        <View style={styles.metaRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={styles.title}>
              {currentTrack.title}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {currentTrack.artistName}
            </Text>
          </View>
          <Pressable
            onPress={() => toggleLikeTrack(currentTrack.id)}
            style={styles.iconBtn}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={26}
              color={liked ? COLORS.accent : COLORS.textPrimary}
            />
          </Pressable>
        </View>

        <View style={styles.scrubberArea}>
          <InteractiveSlider
            value={progress}
            onChange={(ratio) => seekTo(ratio * durationSec)}
            step={durationSec > 0 ? 5 / durationSec : 0.05}
            accessibilityLabel="Seek position"
          />
          <View style={styles.timeRow}>
            <Text style={styles.time}>{formatDuration(positionSec)}</Text>
            <Text style={styles.time}>{formatDuration(durationSec)}</Text>
          </View>
        </View>

        <View style={styles.controlsRow}>
          <Pressable onPress={toggleShuffle} style={styles.iconBtn}>
            <Ionicons
              name="shuffle"
              size={ICON_SIZES.lg}
              color={shuffle ? COLORS.accent : COLORS.textSecondary}
            />
          </Pressable>
          <Pressable onPress={prevTrack} style={styles.iconBtn}>
            <Ionicons name="play-skip-back" size={30} color={COLORS.textPrimary} />
          </Pressable>
          <Pressable onPress={togglePlayPause} style={styles.playBtn}>
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={30}
              color={COLORS.textInverse}
              style={!isPlaying ? { marginLeft: 3 } : undefined}
            />
          </Pressable>
          <Pressable onPress={nextTrack} style={styles.iconBtn}>
            <Ionicons name="play-skip-forward" size={30} color={COLORS.textPrimary} />
          </Pressable>
          <Pressable onPress={cycleRepeatMode} style={styles.iconBtn}>
            <Ionicons
              name="repeat"
              size={ICON_SIZES.lg}
              color={repeatMode !== 'off' ? COLORS.accent : COLORS.textSecondary}
            />
          </Pressable>
        </View>

        {/* Meld-inspired Utility Row: Lyrics, Radio, Jam, Sleep Timer */}
        <View style={styles.utilityRow}>
          <Pressable
            onPress={() => {
              setNowPlayingModalOpen(false);
              navigate({ name: 'lyrics' });
            }}
            style={styles.utilityBtn}
          >
            <Ionicons name="document-text-outline" size={20} color={COLORS.textPrimary} />
            <Text style={styles.utilityLabel}>Lyrics</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (radioSeed) {
                stopRadio();
              } else {
                toggleSongRadio(currentTrack);
              }
            }}
            style={styles.utilityBtn}
          >
            <Ionicons
              name="radio-outline"
              size={20}
              color={radioSeed ? COLORS.accent : COLORS.textPrimary}
            />
            <Text style={[styles.utilityLabel, radioSeed && { color: COLORS.accent }]}>
              Radio
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setNowPlayingModalOpen(false);
              setJamModalOpen(true);
            }}
            style={styles.utilityBtn}
          >
            <Ionicons
              name="people-outline"
              size={20}
              color={jamSession ? COLORS.accent : COLORS.textPrimary}
            />
            <Text style={[styles.utilityLabel, jamSession && { color: COLORS.accent }]}>
              {jamSession ? `Jam · ${jamSession.code}` : 'Jam'}
            </Text>
          </Pressable>

          <Pressable onPress={cycleSleepTimer} style={styles.utilityBtn}>
            <Ionicons
              name={sleepRemainingMin ? 'moon' : 'moon-outline'}
              size={20}
              color={sleepRemainingMin ? COLORS.accent : COLORS.textPrimary}
            />
            <Text
              style={[
                styles.utilityLabel,
                sleepRemainingMin ? { color: COLORS.accent } : null,
              ]}
            >
              {sleepRemainingMin ? `${sleepRemainingMin}m` : 'Timer'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.xl,
    justifyContent: 'space-between',
    position: 'relative',
  },
  backdropArt: {
    ...StyleSheet.absoluteFill,
    opacity: 0.65,
    transform: [{ scale: 1.25 }],
  },
  tintOverlay: {
    ...StyleSheet.absoluteFill,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerCenter: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: SPACING.sm,
  },
  headerLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textSecondary,
  },
  headerAlbum: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
    marginTop: 2,
  },
  iconBtn: {
    padding: 8,
  },
  artworkArea: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: SPACING.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  title: {
    ...TYPOGRAPHY.h1,
    fontSize: 22,
    color: COLORS.textPrimary,
  },
  artist: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  scrubberArea: {
    marginTop: SPACING.xs,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  time: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
  },
  playBtn: {
    width: 64,
    height: 64,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  utilityBtn: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  utilityLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
});
