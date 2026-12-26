import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, ICON_SIZES, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { Artwork } from './Artwork';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export const TrackMenuModal: React.FC = () => {
  const {
    menuTrack,
    setMenuTrack,
    playNext,
    addToQueue,
    upNext,
    reorderQueue,
    removeQueueItemAt,
    radioSeed,
    toggleSongRadio,
    isTrackLiked,
    toggleLikeTrack,
    setPlaylistPickerTrack,
    navigate,
    themeColors,
  } = usePlayer();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [morphScale] = useState(() => new Animated.Value(0.92));
  const [morphOpacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!menuTrack) return;
    morphScale.setValue(0.92);
    morphOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(morphScale, {
        toValue: 1,
        friction: 8,
        tension: 210,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(morphOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [menuTrack, morphScale, morphOpacity]);

  if (!menuTrack) return null;
  const { track, queueOffset } = menuTrack;
  const isInQueue = typeof queueOffset === 'number';
  const liked = isTrackLiked(track.id);
  const isRadioActive = radioSeed?.id === track.id;

  const close = () => setMenuTrack(null);

  const runAction = (fn: () => void) => {
    close();
    fn();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Animated.View
          style={{
            opacity: morphOpacity,
            transform: [{ scale: morphScale }],
          }}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            <LiquidGlassSurface
              variant="sheet"
              borderRadius={RADII.lg}
              fallbackBackgroundColor={themeColors.bgElevated}
              style={styles.sheet}
            >
          <View style={styles.header}>
            <Artwork
              uri={track.artworkUrl}
              size={48}
              rounded="xs"
              fallbackColor={track.accentColor}
            />
            <View style={styles.headerText}>
              <Text numberOfLines={1} style={styles.title}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={styles.subtitle}>
                {track.artistName}
              </Text>
            </View>
            <Pressable onPress={close} style={styles.closeBtn} accessibilityLabel="Close menu">
              <Ionicons name="close" size={ICON_SIZES.md} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            <Pressable style={styles.item} onPress={() => runAction(() => playNext(track))}>
              <Ionicons name="return-down-forward-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
              <Text style={styles.itemText}>Play Next</Text>
            </Pressable>

            <Pressable style={styles.item} onPress={() => runAction(() => addToQueue(track))}>
              <Ionicons name="add-circle-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
              <Text style={styles.itemText}>Add to Queue</Text>
            </Pressable>

            {isInQueue && queueOffset > 0 && (
              <Pressable
                style={styles.item}
                onPress={() => runAction(() => reorderQueue(queueOffset, queueOffset - 1))}
              >
                <Ionicons name="chevron-up-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
                <Text style={styles.itemText}>Move Up in Queue</Text>
              </Pressable>
            )}

            {isInQueue && queueOffset < upNext.length - 1 && (
              <Pressable
                style={styles.item}
                onPress={() => runAction(() => reorderQueue(queueOffset, queueOffset + 1))}
              >
                <Ionicons name="chevron-down-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
                <Text style={styles.itemText}>Move Down in Queue</Text>
              </Pressable>
            )}

            {isInQueue && (
              <Pressable
                style={styles.item}
                onPress={() => runAction(() => removeQueueItemAt(queueOffset))}
              >
                <Ionicons name="trash-outline" size={ICON_SIZES.md} color={COLORS.danger} />
                <Text style={[styles.itemText, { color: COLORS.danger }]}>Remove from Queue</Text>
              </Pressable>
            )}

            <Pressable style={styles.item} onPress={() => runAction(() => toggleSongRadio(track))}>
              <Ionicons
                name="radio-outline"
                size={ICON_SIZES.md}
                color={isRadioActive ? COLORS.accent : COLORS.textPrimary}
              />
              <Text style={[styles.itemText, isRadioActive && { color: COLORS.accent }]}>
                {isRadioActive ? 'Stop Song Radio' : 'Start Song Radio'}
              </Text>
            </Pressable>

            <Pressable style={styles.item} onPress={() => runAction(() => toggleLikeTrack(track.id))}>
              <Ionicons
                name={liked ? 'heart' : 'heart-outline'}
                size={ICON_SIZES.md}
                color={liked ? COLORS.accent : COLORS.textPrimary}
              />
              <Text style={styles.itemText}>
                {liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              </Text>
            </Pressable>

            <Pressable
              style={styles.item}
              onPress={() => runAction(() => setPlaylistPickerTrack(track))}
            >
              <Ionicons name="list-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
              <Text style={styles.itemText}>Add to Playlist</Text>
            </Pressable>

            <Pressable
              style={styles.item}
              onPress={() => runAction(() => navigate({ name: 'artist', id: track.artistId }))}
            >
              <Ionicons name="person-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
              <Text style={styles.itemText}>Go to Artist</Text>
            </Pressable>

            <Pressable
              style={styles.item}
              onPress={() => runAction(() => navigate({ name: 'album', id: track.albumId }))}
            >
              <Ionicons name="disc-outline" size={ICON_SIZES.md} color={COLORS.textPrimary} />
              <Text style={styles.itemText}>Go to Album</Text>
            </Pressable>
          </ScrollView>
            </LiquidGlassSurface>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '78%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingBottom: SPACING.md,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: SPACING.xs,
  },
  list: {
    paddingHorizontal: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 12,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.sm,
  },
  itemText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
  },
});
