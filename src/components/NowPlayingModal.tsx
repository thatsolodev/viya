import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { usePlaybackProgress, usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { useSwipeTrack } from '../hooks/useSwipeTrack';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { formatDuration } from '../utils/format';
import { Artwork } from './Artwork';
import { InteractiveSlider } from './InteractiveSlider';
import { SpatialAudioModal } from './SpatialAudioModal';
import { EqualizerModal } from './EqualizerModal';

export const NowPlayingModal: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const { colors: COLORS } = useTheme();
  const themeColors = COLORS;
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const insets = useSafeAreaInsets();
  const [bioExpandedTrackId, setBioExpandedTrackId] = useState<string | null>(null);
  const [spatialOpen, setSpatialOpen] = useState(false);
  const [eqOpen, setEqOpen] = useState(false);
  const [artScale] = useState(() => new Animated.Value(1));
  const { positionSec } = usePlaybackProgress();
  const {
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    currentTrack,
    isPlaying,
    isBuffering,
    durationSec,
    shuffle,
    repeatMode,
    radioSeed,
    toggleSongRadio,
    stopRadio,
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
    getArtistById,
    ensureArtistLoaded,
    activeMatch,
    settings,
  } = usePlayer();

  useEffect(() => {
    if (isNowPlayingModalOpen && currentTrack.artistId) {
      void ensureArtistLoaded(currentTrack.artistId);
    }
  }, [isNowPlayingModalOpen, currentTrack.artistId, ensureArtistLoaded]);

  useEffect(() => {
    if (!isNowPlayingModalOpen || !settings.hardwareAcceleration) return;
    artScale.setValue(0.94);
    Animated.spring(artScale, {
      toValue: 1,
      speed: 18,
      bounciness: 5,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [currentTrack.id, isNowPlayingModalOpen, settings.hardwareAcceleration, artScale]);

  const bioExpanded = bioExpandedTrackId === currentTrack.id;

  const artistInfo = getArtistById(currentTrack.artistId);

  const { translateX: artTranslateX, panHandlers: artSwipeHandlers } = useSwipeTrack({
    onNext: nextTrack,
    onPrev: prevTrack,
  });

  if (!isNowPlayingModalOpen) return null;
  const liked = isTrackLiked(currentTrack.id);
  const progress = durationSec > 0 ? Math.min(1, positionSec / durationSec) : 0;
  const artSize = Math.min(width - SPACING.md * 2 - 8, 360);
  const spatialActive = Boolean(settings.spatialAudio?.enabled && !settings.spatialAudio?.abBypass);
  const eqActive = Boolean(settings.equalizer?.enabled);
  const artistBio =
    artistInfo?.bio?.trim() ||
    `${currentTrack.artistName} is featured on ${currentTrack.albumTitle} (${currentTrack.releaseYear || 'Release'}). Explore more tracks, albums, and curated mixes from ${currentTrack.artistName} in Viya.`;
  const isLongBio = artistBio.length > 130;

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
          { backgroundColor: themeColors.bgBase },
        ]}
      >

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingTop: Math.max(insets.top + 8, SPACING.xxl),
            paddingBottom: Math.max(insets.bottom + 24, SPACING.xxl),
          }}
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.playerViewport, { minHeight: Math.max(580, height - insets.top - insets.bottom - 24) }]}>
            <View style={styles.header}>
              <Pressable
                onPress={() => setNowPlayingModalOpen(false)}
                style={styles.iconBtn}
                accessibilityLabel="Close player"
              >
                <Ionicons name="chevron-down" size={26} color={themeColors.textPrimary} />
              </Pressable>
              <View style={styles.headerCenter}>
                <Text style={[styles.headerLabel, { color: themeColors.textSecondary }]}>
                  {radioSeed ? 'PLAYING FROM RADIO' : 'PLAYING FROM ALBUM'}
                </Text>
                <Text numberOfLines={1} style={[styles.headerAlbum, { color: themeColors.textPrimary }]}>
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
                <Ionicons name="list" size={22} color={themeColors.textPrimary} />
              </Pressable>
            </View>

            <Animated.View
              style={[
                styles.artworkArea,
                { transform: [{ translateX: artTranslateX }, { scale: artScale }] },
              ]}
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
                <Text numberOfLines={1} style={[styles.title, { color: themeColors.textPrimary }]}>
                  {currentTrack.title}
                </Text>
                <Pressable
                  onPress={() => {
                    setNowPlayingModalOpen(false);
                    navigate({ name: 'artist', id: currentTrack.artistId });
                  }}
                >
                  <Text numberOfLines={1} style={[styles.artist, { color: themeColors.textSecondary }]}>
                    {currentTrack.artistName}
                  </Text>
                </Pressable>
              </View>
              <Pressable
                onPress={() => toggleLikeTrack(currentTrack.id)}
                style={styles.iconBtn}
              >
                <Ionicons
                  name={liked ? 'heart' : 'heart-outline'}
                  size={26}
                  color={liked ? themeColors.accent : themeColors.textPrimary}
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
              <Pressable
                onPress={togglePlayPause}
                style={({ pressed }) => [
                  styles.playBtn,
                  { backgroundColor: themeColors.primary },
                  pressed && { transform: [{ scale: 0.93 }] },
                ]}
                accessibilityLabel={isBuffering ? 'Buffering' : isPlaying ? 'Pause' : 'Play'}
              >
                {isBuffering ? (
                  <ActivityIndicator size="small" color={themeColors.onPrimary} />
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={30}
                    color={themeColors.onPrimary}
                    style={!isPlaying ? { marginLeft: 3 } : undefined}
                  />
                )}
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

            {/* Utility Row: Lyrics, Radio, 3D Audio, Jam, Sleep Timer */}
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
                onPress={() => setSpatialOpen(true)}
                style={styles.utilityBtn}
              >
                <Ionicons
                  name="headset-outline"
                  size={20}
                  color={spatialActive ? COLORS.accent : COLORS.textPrimary}
                />
                <Text style={[styles.utilityLabel, spatialActive && { color: COLORS.accent }]}>
                  3D Audio
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setEqOpen(true)}
                style={styles.utilityBtn}
              >
                <Ionicons
                  name="options-outline"
                  size={20}
                  color={eqActive ? COLORS.accent : COLORS.textPrimary}
                />
                <Text style={[styles.utilityLabel, eqActive && { color: COLORS.accent }]}>
                  EQ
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

          {/* Scrollable Song & Singer Details */}
          <View style={styles.detailsSection}>
            <View style={[styles.detailCard, { backgroundColor: themeColors.bgElevated, borderColor: themeColors.borderSubtle }]}>
              <Text style={[styles.detailCardEyebrow, { color: themeColors.textSecondary }]}>ABOUT THE ARTIST</Text>
              <Pressable
                onPress={() => {
                  setNowPlayingModalOpen(false);
                  navigate({ name: 'artist', id: currentTrack.artistId });
                }}
                style={styles.artistHeaderRow}
              >
                <Artwork
                  uri={artistInfo?.imageUrl || currentTrack.artworkUrl}
                  size={56}
                  rounded="full"
                  fallbackColor={artistInfo?.accentColor || currentTrack.accentColor}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text numberOfLines={1} style={styles.artistCardName}>
                      {artistInfo?.name || currentTrack.artistName}
                    </Text>
                    {artistInfo?.verified && (
                      <Ionicons name="checkmark-circle" size={16} color="#3B82F6" />
                    )}
                  </View>
                  <Text style={styles.artistListeners}>
                    {artistInfo?.monthlyListeners || 'Featured Artist'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
              </Pressable>

              {artistInfo?.genres && artistInfo.genres.length > 0 && (
                <View style={styles.genreRow}>
                  {artistInfo.genres.slice(0, 4).map((g) => (
                    <View key={g} style={styles.genreChip}>
                      <Text style={styles.genreText}>{g}</Text>
                    </View>
                  ))}
                </View>
              )}

              <Text
                style={styles.bioText}
                numberOfLines={bioExpanded ? undefined : 3}
              >
                {artistBio}
              </Text>
              {isLongBio && (
                <Pressable
                  onPress={() =>
                    setBioExpandedTrackId((prev) =>
                      prev === currentTrack.id ? null : currentTrack.id
                    )
                  }
                  style={styles.readMoreBtn}
                >
                  <Text style={styles.readMoreText}>
                    {bioExpanded ? 'Show less' : 'Read more'}
                  </Text>
                </Pressable>
              )}
            </View>

            <View style={[styles.detailCard, { backgroundColor: themeColors.bgElevated, borderColor: themeColors.borderSubtle }]}>
              <Text style={[styles.detailCardEyebrow, { color: themeColors.textSecondary }]}>SONG DETAILS</Text>
              <DetailRow label="Track" value={currentTrack.title} />
              <DetailRow label="Artist" value={currentTrack.artistName} />
              <DetailRow
                label="Album"
                value={currentTrack.albumTitle}
                onPress={() => {
                  setNowPlayingModalOpen(false);
                  navigate({ name: 'album', id: currentTrack.albumId });
                }}
              />
              <DetailRow
                label="Release Year"
                value={currentTrack.releaseYear ? String(currentTrack.releaseYear) : '—'}
              />
              <DetailRow label="Duration" value={formatDuration(durationSec)} />
              <DetailRow label="Plays" value={currentTrack.plays || '—'} />
              <DetailRow
                label="Audio Source"
                value={
                  activeMatch
                    ? `${activeMatch.youtubeId?.startsWith('saavn:') ? 'JioSaavn' : 'YouTube Music'} · ${settings.audioQuality.toUpperCase()}`
                    : settings.audioQuality.toUpperCase()
                }
              />
            </View>
          </View>
        </ScrollView>
        <SpatialAudioModal visible={spatialOpen} onClose={() => setSpatialOpen(false)} />
        <EqualizerModal visible={eqOpen} onClose={() => setEqOpen(false)} />
      </View>
    </Modal>
  );
};

const DetailRow: React.FC<{ label: string; value: string; onPress?: () => void }> = ({
  label,
  value,
  onPress,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  return (
  <Pressable
    disabled={!onPress}
    onPress={onPress}
    style={({ pressed }) => [styles.detailRow, pressed && onPress ? { opacity: 0.75 } : null]}
  >
    <Text style={styles.detailLabel}>{label}</Text>
    <Text
      numberOfLines={1}
      style={[styles.detailValue, onPress ? { color: COLORS.accent } : null]}
    >
      {value}
    </Text>
  </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    position: 'relative',
  },
  playerViewport: {
    justifyContent: 'space-between',
    paddingBottom: SPACING.lg,
  },
  detailsSection: {
    marginTop: SPACING.lg,
    gap: SPACING.md,
  },
  detailCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    gap: SPACING.sm,
  },
  detailCardEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.1,
    color: COLORS.textSecondary,
  },
  artistHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: 2,
  },
  artistCardName: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  artistListeners: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  genreChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  genreText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  bioText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  readMoreBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  readMoreText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.accent,
    fontWeight: '700',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  detailLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  detailValue: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
    flex: 1,
    textAlign: 'right',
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
