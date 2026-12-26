import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlayer } from '../context/PlayerContext';
import { useSwipeTrack } from '../hooks/useSwipeTrack';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { formatDuration } from '../utils/format';
import { triggerLightHaptic } from '../utils/haptics';
import { useCoverColors } from '../utils/colorExtractor';
import { Artwork } from './Artwork';
import { EqualizerModal } from './EqualizerModal';
import { Glass } from './Glass';
import { InteractiveSlider } from './InteractiveSlider';
import {
  LiquidGlassIconButton,
  LiquidGlassSlider,
} from './liquid-glass';
import { ViyaLoader } from './ViyaLoader';

export const NowPlayingModal: React.FC = () => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const {
    isNowPlayingModalOpen,
    setNowPlayingModalOpen,
    currentTrack,
    isPlaying,
    isResolvingStream,
    isBuffering,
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
    getArtistById,
    ensureArtistLoaded,
    followedArtistIds,
    toggleFollowArtist,
    catalogAlbums,
    navigate,
    themeColors,
    resolvedColorMode,
    settings,
  } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const isLight = resolvedColorMode === 'light';
  const isLiquidGlass = (settings.theme || 'amoled') === 'liquid-glass';
  const glassPrimary = isLight ? COLORS.textPrimary : '#FFFFFF';
  const glassSecondary = isLight ? COLORS.textSecondary : '#B0B3B8';
  const glassMuted = isLight ? COLORS.textMuted : '#B0B3B8';
  const [expandedArtistId, setExpandedArtistId] = useState<string | null>(null);
  const [eqOpen, setEqOpen] = useState(false);
  const bioExpanded = expandedArtistId === currentTrack.artistId;

  useEffect(() => {
    if (isNowPlayingModalOpen && currentTrack.artistId) {
      ensureArtistLoaded(currentTrack.artistId);
    }
  }, [isNowPlayingModalOpen, currentTrack.artistId, ensureArtistLoaded]);

  const artistInfo = getArtistById(currentTrack.artistId);
  const albumInfo = catalogAlbums.find((a) => a.id === currentTrack.albumId);
  const isFollowingArtist = followedArtistIds.includes(currentTrack.artistId);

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
          {
            backgroundColor: isLight ? themeColors.bgBase : '#121312',
            paddingTop: Math.max(SPACING.lg, insets.top),
            paddingBottom: Math.max(SPACING.lg, insets.bottom),
          },
        ]}
      >
        <Image
          source={{ uri: currentTrack.artworkUrl }}
          style={[
            styles.backdropArt,
            isLight && { opacity: 0.28 },
            Platform.OS === 'web'
              ? ({
                  filter: isLight
                    ? 'blur(56px) saturate(1.25) brightness(1.06)'
                    : 'blur(56px) saturate(1.35) brightness(0.45)',
                } as object)
              : null,
          ]}
          blurRadius={Platform.OS === 'web' ? 56 : 36}
          resizeMode="cover"
        />
        <View
          style={[
            styles.tintOverlay,
            isLight
              ? Platform.OS === 'web'
                ? ({
                    backgroundImage: `radial-gradient(circle at 50% 18%, rgba(${coverPalette.secondaryRgb}, 0.24) 0%, rgba(255, 255, 255, 0.72) 56%, rgba(255, 255, 255, 0.94) 100%)`,
                  } as object)
                : { backgroundColor: 'rgba(255, 255, 255, 0.78)' }
              : Platform.OS === 'web'
                ? ({
                    backgroundImage: `radial-gradient(circle at 50% 18%, rgba(${coverPalette.secondaryRgb}, 0.55) 0%, transparent 62%), linear-gradient(180deg, rgba(${coverPalette.primaryRgb}, 0.88) 0%, #141514 58%, #090a09 100%)`,
                  } as object)
                : { backgroundColor: `rgba(${coverPalette.primaryRgb}, 0.52)` },
          ]}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
        <View style={[styles.sheetInner, { minHeight: Math.max(560, height - insets.top - SPACING.sm) }]}>
          {isLiquidGlass && (
            <View
              style={[
                styles.grabHandle,
                isLight && { backgroundColor: 'rgba(11, 11, 18, 0.20)' },
              ]}
            />
          )}

          <View style={styles.header}>
          {isLiquidGlass ? (
            <LiquidGlassIconButton
              icon="chevron-down"
              size={40}
              iconSize={22}
              onPress={() => setNowPlayingModalOpen(false)}
              accessibilityLabel="Close player"
            />
          ) : (
            <Pressable
              onPress={() => setNowPlayingModalOpen(false)}
              style={styles.iconBtn}
              accessibilityLabel="Close player"
            >
              <Ionicons name="chevron-down" size={26} color={COLORS.textPrimary} />
            </Pressable>
          )}
          <View style={styles.headerCenter}>
            <Text style={[styles.headerLabel, isLiquidGlass && { color: glassSecondary }]}>
              {radioSeed ? 'PLAYING FROM RADIO' : 'PLAYING FROM ALBUM'}
            </Text>
            <Text
              numberOfLines={1}
              style={[styles.headerAlbum, isLiquidGlass && { color: glassPrimary }]}
            >
              {radioSeed ? `${radioSeed.title} Radio` : currentTrack.albumTitle}
            </Text>
          </View>
          {isLiquidGlass ? (
            <LiquidGlassIconButton
              icon="list"
              size={40}
              iconSize={20}
              onPress={() => {
                setNowPlayingModalOpen(false);
                navigate({ name: 'queue' });
              }}
              accessibilityLabel="Open queue"
            />
          ) : (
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
          )}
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
            <Text numberOfLines={1} style={[styles.title, isLiquidGlass && { color: glassPrimary }]}>
              {currentTrack.title}
            </Text>
            <Text numberOfLines={1} style={[styles.artist, isLiquidGlass && { color: glassSecondary }]}>
              {currentTrack.artistName}
            </Text>
          </View>
          {isLiquidGlass ? (
            <LiquidGlassIconButton
              icon={liked ? 'heart' : 'heart-outline'}
              size={42}
              iconSize={21}
              active={liked}
              onPress={() => toggleLikeTrack(currentTrack.id)}
              accessibilityLabel={liked ? 'Unlike track' : 'Like track'}
            />
          ) : (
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
          )}
        </View>

        <View style={styles.scrubberArea}>
          {isLiquidGlass ? (
            <LiquidGlassSlider
              value={progress}
              onChange={(ratio) => seekTo(ratio * durationSec)}
              step={durationSec > 0 ? 5 / durationSec : 0.05}
              accessibilityLabel="Seek position"
            />
          ) : (
            <InteractiveSlider
              value={progress}
              onChange={(ratio) => seekTo(ratio * durationSec)}
              step={durationSec > 0 ? 5 / durationSec : 0.05}
              accessibilityLabel="Seek position"
            />
          )}
          <View style={styles.timeRow}>
            <Text style={[styles.time, isLiquidGlass && { color: glassSecondary }]}>
              {formatDuration(positionSec)}
            </Text>
            <Text style={[styles.time, isLiquidGlass && { color: glassSecondary }]}>
              {formatDuration(durationSec)}
            </Text>
          </View>
        </View>

        {isLiquidGlass ? (
          <Glass
            variant="smoky"
            borderRadius={30}
            style={[styles.controlsRow, { paddingVertical: 10, paddingHorizontal: 14 }]}
          >
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                toggleShuffle();
              }}
              style={({ pressed }) => [styles.iconBtn, pressed && { transform: [{ scale: 0.9 }] }]}
              accessibilityLabel="Shuffle"
            >
              <Ionicons
                name="shuffle"
                size={ICON_SIZES.lg}
                color={shuffle ? (isLight ? COLORS.accent : '#FFFFFF') : glassSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                prevTrack();
              }}
              style={({ pressed }) => [styles.iconBtn, pressed && { transform: [{ scale: 0.9 }] }]}
              accessibilityLabel="Previous track"
            >
              <Ionicons name="play-skip-back" size={28} color={glassPrimary} />
            </Pressable>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                togglePlayPause();
              }}
              style={({ pressed }) => [
                styles.playBtn,
                {
                  backgroundColor: isLight
                    ? 'rgba(11, 11, 18, 0.08)'
                    : 'rgba(255, 255, 255, 0.20)',
                  borderWidth: 1,
                  borderColor: isLight
                    ? 'rgba(11, 11, 18, 0.16)'
                    : 'rgba(255, 255, 255, 0.44)',
                },
                pressed && { transform: [{ scale: 0.92 }] },
              ]}
              accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
            >
              {isResolvingStream || isBuffering ? (
                <ViyaLoader size="small" color={glassPrimary} />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={30}
                  color={glassPrimary}
                  style={!isPlaying ? { marginLeft: 3 } : undefined}
                />
              )}
            </Pressable>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                nextTrack();
              }}
              style={({ pressed }) => [styles.iconBtn, pressed && { transform: [{ scale: 0.9 }] }]}
              accessibilityLabel="Next track"
            >
              <Ionicons name="play-skip-forward" size={28} color={glassPrimary} />
            </Pressable>
            <Pressable
              onPress={() => {
                triggerLightHaptic();
                cycleRepeatMode();
              }}
              style={({ pressed }) => [styles.iconBtn, pressed && { transform: [{ scale: 0.9 }] }]}
              accessibilityLabel="Repeat mode"
            >
              <Ionicons
                name="repeat"
                size={ICON_SIZES.lg}
                color={repeatMode !== 'off' ? (isLight ? COLORS.accent : '#FFFFFF') : glassSecondary}
              />
            </Pressable>
          </Glass>
        ) : (
          <View style={styles.controlsRow}>
            <Pressable onPress={toggleShuffle} style={styles.iconBtn} accessibilityLabel="Shuffle">
              <Ionicons
                name="shuffle"
                size={ICON_SIZES.lg}
                color={shuffle ? COLORS.accent : COLORS.textSecondary}
              />
              {shuffle && (
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: COLORS.accent,
                    marginTop: 2,
                  }}
                />
              )}
            </Pressable>
            <Pressable onPress={prevTrack} style={styles.iconBtn}>
              <Ionicons name="play-skip-back" size={30} color={COLORS.textPrimary} />
            </Pressable>
            <Pressable onPress={togglePlayPause} style={styles.playBtn}>
              {isResolvingStream || isBuffering ? (
                <ViyaLoader size="small" color={COLORS.textInverse} />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={30}
                  color={COLORS.textInverse}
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
        )}

        {/* Meld-inspired Utility Row: Lyrics, Radio, Jam, Sleep Timer */}
        {isLiquidGlass ? (
          <View style={[styles.utilityRow, { borderTopWidth: 0, paddingTop: 4 }]}>
            <Pressable
              onPress={() => {
                setNowPlayingModalOpen(false);
                navigate({ name: 'lyrics' });
              }}
              style={styles.utilityBtn}
            >
              <Ionicons name="document-text-outline" size={20} color={glassPrimary} />
              <Text style={[styles.utilityLabel, { color: glassSecondary }]}>Lyrics</Text>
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
                color={radioSeed && isLight ? COLORS.accent : glassPrimary}
              />
              <Text
                style={[
                  styles.utilityLabel,
                  { color: radioSeed ? (isLight ? COLORS.accent : '#FFFFFF') : glassSecondary },
                ]}
              >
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
                color={jamSession && isLight ? COLORS.accent : glassPrimary}
              />
              <Text
                style={[
                  styles.utilityLabel,
                  { color: jamSession ? (isLight ? COLORS.accent : '#FFFFFF') : glassSecondary },
                ]}
              >
                {jamSession ? `Jam · ${jamSession.code}` : 'Jam'}
              </Text>
            </Pressable>

            <Pressable onPress={() => setEqOpen(true)} style={styles.utilityBtn}>
              <Ionicons
                name="options-outline"
                size={20}
                color={
                  settings.spatialAudio || (settings.eqPreset && settings.eqPreset !== 'flat')
                    ? isLight
                      ? COLORS.accent
                      : '#FFFFFF'
                    : glassPrimary
                }
              />
              <Text
                style={[
                  styles.utilityLabel,
                  {
                    color:
                      settings.spatialAudio || (settings.eqPreset && settings.eqPreset !== 'flat')
                        ? isLight
                          ? COLORS.accent
                          : '#FFFFFF'
                        : glassSecondary,
                  },
                ]}
              >
                EQ
              </Text>
            </Pressable>

            <Pressable onPress={cycleSleepTimer} style={styles.utilityBtn}>
              <Ionicons
                name={sleepRemainingMin ? 'moon' : 'moon-outline'}
                size={20}
                color={sleepRemainingMin && isLight ? COLORS.accent : glassPrimary}
              />
              <Text
                style={[
                  styles.utilityLabel,
                  {
                    color: sleepRemainingMin
                      ? isLight
                        ? COLORS.accent
                        : '#FFFFFF'
                      : glassSecondary,
                  },
                ]}
              >
                {sleepRemainingMin ? `${sleepRemainingMin}m` : 'Timer'}
              </Text>
            </Pressable>
          </View>
        ) : (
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

            <Pressable onPress={() => setEqOpen(true)} style={styles.utilityBtn}>
              <Ionicons
                name="options-outline"
                size={20}
                color={
                  settings.spatialAudio || (settings.eqPreset && settings.eqPreset !== 'flat')
                    ? COLORS.accent
                    : COLORS.textPrimary
                }
              />
              <Text
                style={[
                  styles.utilityLabel,
                  settings.spatialAudio || (settings.eqPreset && settings.eqPreset !== 'flat')
                    ? { color: COLORS.accent }
                    : null,
                ]}
              >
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
        )}

        <View style={styles.scrollHintRow}>
          <Ionicons name="chevron-down" size={14} color={isLiquidGlass ? glassMuted : COLORS.textMuted} />
          <Text style={[styles.scrollHintText, isLiquidGlass && { color: glassMuted }]}>
            Scroll for singer & song details
          </Text>
        </View>
        </View>

        {/* Singer Details & Song Info Section */}
        <View style={styles.detailsSection}>
          <View
            style={[
              styles.detailCard,
              {
                backgroundColor: isLiquidGlass
                  ? isLight
                    ? 'rgba(255, 255, 255, 0.72)'
                    : 'rgba(255, 255, 255, 0.08)'
                  : isLight
                    ? 'rgba(255, 255, 255, 0.85)'
                    : COLORS.bgElevated,
                borderColor: isLiquidGlass
                  ? isLight
                    ? 'rgba(11, 11, 18, 0.10)'
                    : 'rgba(255, 255, 255, 0.16)'
                  : COLORS.borderSubtle,
              },
            ]}
          >
            <View style={styles.detailCardHeader}>
              <Text style={[styles.detailCardEyebrow, isLiquidGlass && !isLight && { color: '#FF8FA3' }]}>
                ABOUT THE SINGER
              </Text>
              <Pressable
                onPress={() => {
                  setNowPlayingModalOpen(false);
                  navigate({ name: 'artist', id: currentTrack.artistId });
                }}
              >
                <Text style={[styles.detailLink, isLiquidGlass && { color: glassPrimary }]}>
                  View artist
                </Text>
              </Pressable>
            </View>

            <View style={styles.artistHeaderRow}>
              <Artwork
                uri={artistInfo?.imageUrl || currentTrack.artworkUrl}
                size={60}
                rounded="full"
                fallbackColor={artistInfo?.accentColor || currentTrack.accentColor}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text
                    numberOfLines={1}
                    style={[styles.artistNameLarge, isLiquidGlass && { color: glassPrimary }]}
                  >
                    {artistInfo?.name || currentTrack.artistName}
                  </Text>
                  {artistInfo?.verified && (
                    <Ionicons name="checkmark-circle" size={16} color={COLORS.accent} />
                  )}
                </View>
                {Boolean(artistInfo?.monthlyListeners) && (
                  <Text style={[styles.artistSub, isLiquidGlass && { color: glassSecondary }]}>
                    {artistInfo?.monthlyListeners} monthly listeners
                  </Text>
                )}
              </View>
              <Pressable
                onPress={() => toggleFollowArtist(currentTrack.artistId)}
                style={[
                  styles.followBtn,
                  {
                    borderColor: isFollowingArtist ? COLORS.accent : COLORS.borderFocus,
                    backgroundColor: isFollowingArtist ? COLORS.accentMuted : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.followBtnText,
                    { color: isFollowingArtist ? COLORS.accent : isLiquidGlass ? glassPrimary : COLORS.textPrimary },
                  ]}
                >
                  {isFollowingArtist ? 'Following' : 'Follow'}
                </Text>
              </Pressable>
            </View>

            {artistInfo?.genres && artistInfo.genres.length > 0 && (
              <View style={styles.genreChipsRow}>
                {artistInfo.genres.slice(0, 4).map((g) => (
                  <View
                    key={g}
                    style={[
                      styles.genreChip,
                      {
                        backgroundColor: isLiquidGlass
                          ? isLight
                            ? 'rgba(11, 11, 18, 0.06)'
                            : 'rgba(255,255,255,0.10)'
                          : COLORS.bgSubtle,
                        borderColor: COLORS.borderSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.genreChipText,
                        isLiquidGlass && { color: isLight ? COLORS.textSecondary : '#E5E7EB' },
                      ]}
                    >
                      {g}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {Boolean(artistInfo?.bio) && (
              <View style={{ gap: 6 }}>
                <Text
                  numberOfLines={bioExpanded ? undefined : 3}
                  style={[
                    styles.bioText,
                    isLiquidGlass && { color: isLight ? COLORS.textSecondary : '#D1D5DB' },
                  ]}
                >
                  {artistInfo?.bio}
                </Text>
                {(artistInfo?.bio?.length ?? 0) > 150 && (
                  <Pressable
                    onPress={() =>
                      setExpandedArtistId((prev) =>
                        prev === currentTrack.artistId ? null : currentTrack.artistId
                      )
                    }
                    hitSlop={6}
                    style={{ alignSelf: 'flex-start' }}
                  >
                    <Text
                      style={[
                        styles.readMoreText,
                        { color: isLiquidGlass && !isLight ? '#FF8FA3' : COLORS.accent },
                      ]}
                    >
                      {bioExpanded ? 'Show less' : 'Read more'}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>

          <View
            style={[
              styles.detailCard,
              {
                backgroundColor: isLiquidGlass
                  ? isLight
                    ? 'rgba(255, 255, 255, 0.72)'
                    : 'rgba(255, 255, 255, 0.08)'
                  : isLight
                    ? 'rgba(255, 255, 255, 0.85)'
                    : COLORS.bgElevated,
                borderColor: isLiquidGlass
                  ? isLight
                    ? 'rgba(11, 11, 18, 0.10)'
                    : 'rgba(255, 255, 255, 0.16)'
                  : COLORS.borderSubtle,
              },
            ]}
          >
            <Text style={[styles.detailCardEyebrow, isLiquidGlass && !isLight && { color: '#FF8FA3' }]}>
              SONG DETAILS
            </Text>

            <View style={styles.specList}>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Title</Text>
                <Text numberOfLines={1} style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {currentTrack.title}
                </Text>
              </View>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Singer / Artist</Text>
                <Text numberOfLines={1} style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {currentTrack.artistName}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  if (!currentTrack.albumId) return;
                  setNowPlayingModalOpen(false);
                  navigate({ name: 'album', id: currentTrack.albumId });
                }}
                style={styles.specRow}
              >
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Album</Text>
                <Text numberOfLines={1} style={[styles.specValue, { color: COLORS.accent }]}>
                  {albumInfo?.title || currentTrack.albumTitle}
                </Text>
              </Pressable>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Release Year</Text>
                <Text style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {albumInfo?.releaseDate || currentTrack.releaseYear || '—'}
                </Text>
              </View>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Duration</Text>
                <Text style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {formatDuration(durationSec || currentTrack.durationSec)}
                </Text>
              </View>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Streams</Text>
                <Text style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {currentTrack.plays || '—'}
                </Text>
              </View>
              <View style={styles.specRow}>
                <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Audio Quality</Text>
                <Text style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>
                  {(settings.audioQuality || 'high').toUpperCase()} ({(settings.audioFormat || 'auto').toUpperCase()})
                </Text>
              </View>
              {currentTrack.explicit && (
                <View style={styles.specRow}>
                  <Text style={[styles.specLabel, isLiquidGlass && { color: glassSecondary }]}>Content</Text>
                  <Text style={[styles.specValue, isLiquidGlass && { color: glassPrimary }]}>Explicit</Text>
                </View>
              )}
            </View>
          </View>
        </View>
        </ScrollView>
      </View>
      <EqualizerModal visible={eqOpen} onClose={() => setEqOpen(false)} />
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxl,
    paddingBottom: SPACING.xl,
    position: 'relative',
  },
  sheetInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    justifyContent: 'space-between',
  },
  scrollContent: {
    paddingBottom: SPACING.xxl,
  },
  scrollHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: SPACING.xs,
    opacity: 0.75,
  },
  scrollHintText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  detailsSection: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    marginTop: SPACING.xxl,
    gap: SPACING.md,
  },
  detailCard: {
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  detailCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  detailCardEyebrow: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: COLORS.accent,
  },
  detailLink: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  artistHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  artistNameLarge: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  artistSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  followBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  followBtnText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  genreChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  genreChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  genreChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  bioText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  readMoreText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  specList: {
    gap: 8,
  },
  specRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  specLabel: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  specValue: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  grabHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
    alignSelf: 'center',
    marginBottom: 4,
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
