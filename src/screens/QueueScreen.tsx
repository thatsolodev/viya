import React, { useMemo,  useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { TrackRow } from '../components/TrackRow';

interface SwipeableQueueRowProps {
  onRemove: () => void;
  children: React.ReactNode;
}

const SwipeableQueueRow: React.FC<SwipeableQueueRowProps> = ({ onRemove, children }) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const [translateX] = useState(() => new Animated.Value(0));
  const onRemoveRef = useRef(onRemove);
  useEffect(() => {
    onRemoveRef.current = onRemove;
  }, [onRemove]);

  // PanResponder.create stores gesture callbacks for touch events and does not invoke them during render.
  // eslint-disable-next-line react-hooks/refs
  const [panResponder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) =>
        Platform.OS !== 'web' && g.dx > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.3,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_evt, g) => {
        if (g.dx > 0) {
          translateX.setValue(Math.min(180, g.dx));
        }
      },
      onPanResponderRelease: (_evt, g) => {
        if (g.dx > 85 || g.vx > 0.65) {
          Animated.timing(translateX, {
            toValue: 320,
            duration: 160,
            useNativeDriver: Platform.OS !== 'web',
          }).start(() => {
            onRemoveRef.current();
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: Platform.OS !== 'web',
            tension: 120,
            friction: 14,
          }).start();
        }
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
          tension: 120,
          friction: 14,
        }).start();
      },
    })
  );

  const swipeBgOpacity = translateX.interpolate({
    inputRange: [0, 12],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.swipeContainer}>
      <Animated.View style={[styles.swipeBg, { opacity: swipeBgOpacity }]}>
        <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
        <Text style={styles.swipeBgText}>Remove</Text>
      </Animated.View>
      <Animated.View
        style={[styles.swipeForeground, { backgroundColor: COLORS.bgBase, transform: [{ translateX }] }]}
        {...(Platform.OS !== 'web' ? panResponder.panHandlers : {})}
      >
        {children}
      </Animated.View>
    </View>
  );
};

interface QueueScreenProps {
  isDesktop: boolean;
}

export const QueueScreen: React.FC<QueueScreenProps> = ({ isDesktop }) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    currentTrack,
    upNext,
    queue,
    radioSeed,
    stopRadio,
    playTrack,
    removeQueueItemAt,
    clearUpNext,
    notify,
    loadMoreQueue,
    isLoadingMoreQueue,
    stopAfterCurrent,
    toggleStopAfterCurrent,
    navigate,
  } = usePlayer();

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
      data={upNext}
      keyExtractor={(item, index) => `${item.id}-${index}`}
      onEndReached={() => {
        if (!isLoadingMoreQueue) {
          loadMoreQueue();
        }
      }}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <>
          <View style={styles.titleRow}>
            <View>
              {radioSeed && (
                <View style={styles.radioPill}>
                  <Ionicons name="radio" size={12} color={COLORS.textInverse} />
                  <Text style={styles.radioPillText}>SONG RADIO</Text>
                </View>
              )}
              <Text style={styles.pageTitle}>
                {radioSeed ? `${radioSeed.title} Radio` : 'Queue'}
              </Text>
            </View>
            {radioSeed && (
              <Pressable onPress={stopRadio} style={styles.clearBtn}>
                <Text style={styles.clearText}>End Radio</Text>
              </Pressable>
            )}
          </View>

          <Text style={styles.sectionLabel}>Now playing</Text>
          <View style={styles.nowPlayingBox}>
            <TrackRow
              track={currentTrack}
              index={0}
              showIndex={false}
              showAlbum={isDesktop}
              onPlay={() => playTrack(currentTrack, queue, { keepRadio: Boolean(radioSeed) })}
            />
          </View>

          <View style={styles.nextHeader}>
            <Text style={styles.sectionLabel}>
              {radioSeed ? `Next from radio (${upNext.length})` : `Next up (${upNext.length})`}
            </Text>
            <View style={{ flexDirection: 'row', gap: SPACING.xs }}>
              <Pressable onPress={toggleStopAfterCurrent} style={styles.clearBtn}>
                <Text style={styles.clearText}>
                  {stopAfterCurrent ? 'Stopping after track' : 'Stop after track'}
                </Text>
              </Pressable>
              {upNext.length > 0 && (
                <Pressable onPress={clearUpNext} style={styles.clearBtn}>
                  <Text style={styles.clearText}>Clear queue</Text>
                </Pressable>
              )}
            </View>
          </View>
        </>
      }
      renderItem={({ item: track, index }) => (
        <SwipeableQueueRow
          onRemove={() => {
            removeQueueItemAt(index);
            notify(`Removed "${track.title}" from queue`);
          }}
        >
          <TrackRow
            track={track}
            index={index + 1}
            queueOffset={index}
            showAlbum={isDesktop}
            onPlay={() => playTrack(track, queue, { keepRadio: Boolean(radioSeed) })}
          />
        </SwipeableQueueRow>
      )}
      ListEmptyComponent={
        <View style={styles.emptyBox}>
          <Ionicons name="musical-notes-outline" size={38} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Your queue is empty</Text>
          <Text style={styles.emptySub}>
            Add songs from any playlist or album to line them up next.
          </Text>
          <Pressable
            onPress={() => navigate({ name: 'home' })}
            style={styles.browseBtn}
          >
            <Text style={styles.browseText}>Browse music</Text>
          </Pressable>
        </View>
      }
      ListFooterComponent={
        upNext.length > 0 ? (
          <View style={styles.footerLoader}>
            {isLoadingMoreQueue ? (
              <>
                <ActivityIndicator size="small" color={COLORS.accent} />
                <Text style={styles.footerText}>Loading more tracks…</Text>
              </>
            ) : (
              <Pressable onPress={() => loadMoreQueue()} style={styles.loadMoreBtn}>
                <Text style={styles.loadMoreText}>Load more songs</Text>
              </Pressable>
            )}
          </View>
        ) : undefined
      }
    />
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxxl,
  },
  contentMobile: {
    paddingHorizontal: SPACING.md,
  },
  pageTitle: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginBottom: SPACING.lg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  radioPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: COLORS.accent,
    borderRadius: RADII.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  radioPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textInverse,
    letterSpacing: 0.6,
  },
  sectionLabel: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  nowPlayingBox: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.md,
    paddingVertical: 4,
    marginBottom: SPACING.xl,
  },
  nextHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs,
  },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  clearText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  swipeContainer: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: RADII.xs,
  },
  swipeBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.danger,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACING.md,
    gap: SPACING.xs,
  },
  swipeBgText: {
    ...TYPOGRAPHY.caption,
    color: '#FFFFFF',
    fontWeight: '700',
  },
  swipeForeground: {
    backgroundColor: COLORS.bgSurface,
  },
  queueRowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  removeBtn: {
    padding: 8,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 56,
    gap: SPACING.xs,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  emptySub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    textAlign: 'center',
    maxWidth: 300,
  },
  browseBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.textPrimary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  browseText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  footerLoader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.lg,
  },
  footerText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  loadMoreBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  loadMoreText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
});
