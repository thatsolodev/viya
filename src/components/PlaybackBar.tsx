import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useSwipeTrack } from '../hooks/useSwipeTrack';
import { COLORS, ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { formatDuration } from '../utils/format';
import { triggerLightHaptic } from '../utils/haptics';
import { Artwork } from './Artwork';
import { InteractiveSlider } from './InteractiveSlider';
import { LiquidGlassSurface } from './LiquidGlassSurface';
import { ViyaLoader } from './ViyaLoader';

interface PlaybackBarProps {
  isDesktop: boolean;
}

export const PlaybackBar: React.FC<PlaybackBarProps> = ({ isDesktop }) => {
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const sleepAnchorRef = useRef<React.ComponentRef<typeof View>>(null);
  const effectiveSleepMenuOpen = isDesktop && sleepMenuOpen;

  useEffect(() => {
    if (!effectiveSleepMenuOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;

    const handlePointerDown = (event: PointerEvent) => {
      const anchor = sleepAnchorRef.current as unknown as {
        contains?: (target: EventTarget | null) => boolean;
      } | null;
      if (anchor && typeof anchor.contains === 'function' && anchor.contains(event.target)) {
        return;
      }
      setSleepMenuOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSleepMenuOpen(false);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sleepMenuOpen]);

  const {
    currentTrack,
    isPlaying,
    positionSec,
    durationSec,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    radioSeed,
    toggleSongRadio,
    stopRadio,
    addToQueue,
    setPlaylistPickerTrack,
    sleepEndTime,
    sleepRemainingMin,
    setSleepTimer,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeatMode,
    isTrackLiked,
    toggleLikeTrack,
    navigate,
    goBack,
    route,
    setNowPlayingModalOpen,
    settings,
    themeColors,
    resolvedColorMode,
    isResolvingStream,
    isBuffering,
  } = usePlayer();
  const COLORS = themeColors;
  const isLight = resolvedColorMode === 'light';
  const styles = useMemo(() => createStyles(themeColors, isLight), [themeColors, isLight]);
  const showBufferingLoader = isResolvingStream || isBuffering;
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';

  const liked = isTrackLiked(currentTrack.id);
  const progress = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;
  const { translateX: miniTranslateX, panHandlers: miniSwipeHandlers } = useSwipeTrack({
    onNext: nextTrack,
    onPrev: prevTrack,
    threshold: 45,
  });

  if (!isDesktop) {
    return (
      <LiquidGlassSurface
        borderRadius={18}
        fallbackBackgroundColor={themeColors.bgMiniPlayer}
        style={styles.mobileMiniPlayer}
      >
        <View style={{ flex: 1 }} {...miniSwipeHandlers}>
          <Pressable
            onPress={() => setNowPlayingModalOpen(true)}
            style={{ flex: 1, justifyContent: 'space-between' }}
          >
            <Animated.View style={[styles.mobileTopRow, { transform: [{ translateX: miniTranslateX }] }]}>
              <Artwork
                uri={currentTrack.artworkUrl}
                size={42}
                rounded="xs"
                fallbackColor={currentTrack.accentColor}
              />
              <View style={styles.mobileTrackInfo}>
                <View style={styles.mobileTitleRow}>
                  <Text numberOfLines={1} style={styles.trackTitle}>
                    {currentTrack.title}
                  </Text>
                  {radioSeed && (
                    <View style={styles.miniRadioBadge}>
                      <Ionicons name="radio" size={9} color={COLORS.textInverse} />
                      <Text style={styles.miniRadioText}>RADIO</Text>
                    </View>
                  )}
                </View>
                <Text numberOfLines={1} style={styles.trackArtist}>
                  {currentTrack.artistName}
                </Text>
              </View>
              <View style={styles.mobileControls}>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    setPlaylistPickerTrack(currentTrack);
                  }}
                  style={styles.mobileIconBtn}
                  accessibilityLabel="Add to playlist"
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={20}
                    color={COLORS.textSecondary}
                  />
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    if (radioSeed) {
                      stopRadio();
                    } else {
                      toggleSongRadio(currentTrack);
                    }
                  }}
                  style={styles.mobileIconBtn}
                  accessibilityLabel={radioSeed ? 'Stop Song Radio' : 'Start Song Radio'}
                >
                  <Ionicons
                    name="radio-outline"
                    size={20}
                    color={radioSeed ? COLORS.accent : COLORS.textSecondary}
                  />
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    toggleLikeTrack(currentTrack.id);
                  }}
                  style={styles.mobileIconBtn}
                  accessibilityLabel={liked ? 'Unlike' : 'Like'}
                >
                  <Ionicons
                    name={liked ? 'heart' : 'heart-outline'}
                    size={20}
                    color={liked ? COLORS.accent : COLORS.textPrimary}
                  />
                </Pressable>
                <Pressable
                  onPress={(e) => {
                    e.stopPropagation();
                    triggerLightHaptic();
                    togglePlayPause();
                  }}
                  style={styles.mobileIconBtn}
                  accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                >
                  {showBufferingLoader ? (
                    <ViyaLoader size="small" color={themeColors.accent} />
                  ) : (
                    <Ionicons
                      name={isPlaying ? 'pause' : 'play'}
                      size={21}
                      color={COLORS.textPrimary}
                    />
                  )}
                </Pressable>
              </View>
            </Animated.View>
            <View style={styles.mobileProgressTrack}>
              <View style={[styles.mobileProgressFill, { width: `${progress * 100}%` }]} />
            </View>
          </Pressable>
        </View>
      </LiquidGlassSurface>
    );
  }

  return (
    <View
      style={[
        styles.desktopBar,
        {
          backgroundColor: themeColors.bgPlaybackBar,
          borderTopColor: themeColors.borderSubtle,
          ...(isLiquidGlass && Platform.OS === 'web'
            ? ({
              backdropFilter: 'blur(28px) saturate(185%)',
              WebkitBackdropFilter: 'blur(28px) saturate(185%)',
            } as object)
            : null),
        },
      ]}
    >
      {/* Left: Now Playing Info + Like, Radio, Add to Queue */}
      <View style={styles.leftCol}>
        <Pressable
          onPress={() => navigate({ name: 'album', id: currentTrack.albumId })}
          style={Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null}
        >
          <Artwork
            uri={currentTrack.artworkUrl}
            size={56}
            rounded="xs"
            fallbackColor={currentTrack.accentColor}
          />
        </Pressable>

        <View style={styles.trackMeta}>
          <Pressable onPress={() => navigate({ name: 'album', id: currentTrack.albumId })}>
            <Text numberOfLines={1} style={styles.trackTitle}>
              {currentTrack.title}
            </Text>
          </Pressable>
          <Pressable onPress={() => navigate({ name: 'artist', id: currentTrack.artistId })}>
            <Text numberOfLines={1} style={styles.trackArtist}>
              {currentTrack.artistName}
            </Text>
          </Pressable>
        </View>

        <View style={styles.leftActions}>
          <Pressable
            onPress={() => toggleLikeTrack(currentTrack.id)}
            style={styles.controlBtn}
            accessibilityLabel={liked ? 'Unlike track' : 'Like track'}
          >
            <Ionicons
              name={liked ? 'heart' : 'heart-outline'}
              size={18}
              color={liked ? COLORS.accent : COLORS.textSecondary}
            />
          </Pressable>

          <Pressable
            onPress={() => {
              if (radioSeed) {
                stopRadio();
              } else {
                toggleSongRadio(currentTrack);
              }
            }}
            style={styles.controlBtn}
            accessibilityLabel={radioSeed ? 'Stop Song Radio' : 'Start Song Radio'}
          >
            <Ionicons
              name="radio-outline"
              size={18}
              color={radioSeed ? COLORS.accent : COLORS.textSecondary}
            />
            {radioSeed && <View style={styles.activeDot} />}
          </Pressable>

          <Pressable
            onPress={() => setPlaylistPickerTrack(currentTrack)}
            style={styles.controlBtn}
            accessibilityLabel="Add to playlist"
          >
            <Ionicons name="add-circle-outline" size={18} color={COLORS.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Center: Transport & Scrubber */}
      <View style={styles.centerCol}>
        <View style={styles.transportRow}>
          <Pressable
            onPress={toggleShuffle}
            style={styles.controlBtn}
            accessibilityLabel="Shuffle"
          >
            <Ionicons
              name="shuffle"
              size={ICON_SIZES.md}
              color={shuffle ? COLORS.accent : COLORS.textSecondary}
            />
            {shuffle && <View style={styles.activeDot} />}
          </Pressable>

          <Pressable
            onPress={prevTrack}
            style={styles.controlBtn}
            accessibilityLabel="Previous track"
          >
            <Ionicons name="play-skip-back" size={ICON_SIZES.md} color={COLORS.textPrimary} />
          </Pressable>

          <Pressable
            onPress={togglePlayPause}
            style={({ pressed }) => [
              styles.playPauseBtn,
              pressed && { transform: [{ scale: 0.94 }] },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            {showBufferingLoader ? (
              <ViyaLoader size="small" color={COLORS.textInverse} />
            ) : (
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={20}
                color={COLORS.textInverse}
                style={!isPlaying ? { marginLeft: 2 } : undefined}
              />
            )}
          </Pressable>

          <Pressable
            onPress={nextTrack}
            style={styles.controlBtn}
            accessibilityLabel="Next track"
          >
            <Ionicons name="play-skip-forward" size={ICON_SIZES.md} color={COLORS.textPrimary} />
          </Pressable>

          <Pressable
            onPress={cycleRepeatMode}
            style={styles.controlBtn}
            accessibilityLabel="Repeat"
          >
            <Ionicons
              name="repeat"
              size={ICON_SIZES.md}
              color={repeatMode !== 'off' ? COLORS.accent : COLORS.textSecondary}
            />
            {repeatMode === 'one' && (
              <View style={styles.repeatOneBadge}>
                <Text style={styles.repeatOneText}>1</Text>
              </View>
            )}
            {repeatMode !== 'off' && <View style={styles.activeDot} />}
          </Pressable>
        </View>

        <View style={styles.scrubberRow}>
          <Text style={styles.timeText}>{formatDuration(positionSec)}</Text>
          <View style={styles.sliderWrap}>
            <InteractiveSlider
              value={progress}
              onChange={(ratio) => seekTo(ratio * durationSec)}
              step={durationSec > 0 ? 5 / durationSec : 0.05}
              liquidGlass={isLiquidGlass}
              accessibilityLabel="Seek position"
            />
          </View>
          <Text style={styles.timeText}>{formatDuration(durationSec)}</Text>
        </View>
      </View>

      {/* Right: Lyrics, Queue, Sleep Timer, Volume, Expand */}
      <View style={styles.rightCol}>
        <Pressable
          onPress={() => {
            if (route.name === 'lyrics') {
              goBack();
            } else {
              navigate({ name: 'lyrics' });
            }
          }}
          style={styles.controlBtn}
          accessibilityLabel="Lyrics"
        >
          <Ionicons
            name={route.name === 'lyrics' ? 'document-text' : 'document-text-outline'}
            size={18}
            color={route.name === 'lyrics' ? COLORS.accent : COLORS.textSecondary}
          />
          {route.name === 'lyrics' && <View style={styles.activeDot} />}
        </Pressable>

        <Pressable
          onPress={() => {
            if (route.name === 'queue') {
              goBack();
            } else {
              navigate({ name: 'queue' });
            }
          }}
          style={styles.controlBtn}
          accessibilityLabel="Queue"
        >
          <Ionicons
            name="list"
            size={ICON_SIZES.md}
            color={route.name === 'queue' ? COLORS.accent : COLORS.textSecondary}
          />
          {route.name === 'queue' && <View style={styles.activeDot} />}
        </Pressable>

        <View ref={sleepAnchorRef} style={styles.sleepAnchor}>
          <Pressable
            onPress={() => setSleepMenuOpen((prev) => !prev)}
            style={styles.controlBtn}
            accessibilityLabel="Sleep timer"
          >
            <Ionicons
              name={sleepEndTime ? 'moon' : 'moon-outline'}
              size={18}
              color={sleepEndTime ? COLORS.accent : COLORS.textSecondary}
            />
            {Boolean(sleepRemainingMin) && <View style={styles.activeDot} />}
          </Pressable>

          {effectiveSleepMenuOpen && (
            <View style={styles.sleepPopover}>
              <Text style={styles.sleepTitle}>Sleep timer</Text>
              <Text style={styles.sleepSub}>
                {sleepRemainingMin
                  ? `Pausing in ${sleepRemainingMin} min`
                  : 'Pause playback automatically'}
              </Text>
              {[15, 30, 45, 60].map((mins) => (
                <Pressable
                  key={mins}
                  onPress={() => {
                    setSleepTimer(mins);
                    setSleepMenuOpen(false);
                  }}
                  style={styles.sleepOption}
                >
                  <Text style={styles.sleepOptionText}>{mins} minutes</Text>
                </Pressable>
              ))}
              {sleepEndTime && (
                <Pressable
                  onPress={() => {
                    setSleepTimer(null);
                    setSleepMenuOpen(false);
                  }}
                  style={styles.sleepOption}
                >
                  <Text style={[styles.sleepOptionText, { color: COLORS.accent }]}>
                    Turn off timer
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        <Pressable
          onPress={toggleMute}
          style={styles.controlBtn}
          accessibilityLabel={isMuted ? 'Unmute' : 'Mute'}
        >
          <Ionicons
            name={
              isMuted || volume === 0
                ? 'volume-mute'
                : volume < 0.5
                  ? 'volume-low'
                  : 'volume-high'
            }
            size={ICON_SIZES.md}
            color={COLORS.textSecondary}
          />
        </Pressable>

        <View style={styles.volumeSliderWrap}>
          <InteractiveSlider
            value={isMuted ? 0 : volume}
            onChange={setVolume}
            step={0.05}
            liquidGlass={isLiquidGlass}
            accessibilityLabel="Volume"
          />
        </View>

        <Pressable
          onPress={() => setNowPlayingModalOpen(true)}
          style={styles.controlBtn}
          accessibilityLabel="Expand player"
        >
          <Ionicons name="expand-outline" size={17} color={COLORS.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
};

const createStyles = (COLORS: ThemePalette, isLight = false) => StyleSheet.create({
  desktopBar: {
    height: LAYOUT.playbackBarHeight,
    backgroundColor: COLORS.bgPlaybackBar,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    zIndex: 20,
  },
  leftCol: {
    width: '30%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    minWidth: 210,
  },
  trackMeta: {
    flex: 1,
    minWidth: 0,
    marginLeft: 4,
    marginRight: 4,
  },
  leftActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  trackTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  trackArtist: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  centerCol: {
    width: '40%',
    maxWidth: 620,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  controlBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activeDot: {
    position: 'absolute',
    bottom: 0,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.accent,
  },
  repeatOneBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: COLORS.accent,
    borderRadius: 6,
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  playPauseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubberRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  sliderWrap: {
    flex: 1,
  },
  timeText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
    width: 36,
    textAlign: 'center',
  },
  rightCol: {
    width: '30%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  volumeSliderWrap: {
    width: 88,
    marginLeft: 2,
  },
  sleepAnchor: {
    position: 'relative',
  },
  sleepPopover: {
    position: 'absolute',
    bottom: 44,
    right: 0,
    width: 210,
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    gap: 4,
  },
  sleepTitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  sleepSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginBottom: 4,
  },
  sleepOption: {
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: RADII.xs,
  },
  sleepOptionText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  // Mobile mini-player (Meld-inspired floating card)
  mobileMiniPlayer: {
    height: LAYOUT.mobileMiniPlayerHeight,
    marginHorizontal: 14,
    marginBottom: 6,
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  mobileTopRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.xs,
    gap: SPACING.sm,
  },
  mobileTrackInfo: {
    flex: 1,
    minWidth: 0,
  },
  mobileTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  miniRadioBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.accent,
    borderRadius: RADII.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  miniRadioText: {
    fontSize: 8,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  mobileControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  mobileIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileProgressTrack: {
    height: 2.5,
    backgroundColor: isLight ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.16)',
    width: '100%',
  },
  mobileProgressFill: {
    height: 2.5,
    backgroundColor: COLORS.textPrimary,
  },
});
