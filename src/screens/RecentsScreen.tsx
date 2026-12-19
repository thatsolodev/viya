import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { formatWrappedShareText } from '../services/wrappedService';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { TrackRow } from '../components/TrackRow';

interface RecentsScreenProps {
  isDesktop: boolean;
}

export const RecentsScreen: React.FC<RecentsScreenProps> = ({ isDesktop }) => {
  const { recentlyPlayedTracks, playTrack, clearRecentlyPlayed, navigate, wrappedStats, notify } = usePlayer();
  const [showWrapped, setShowWrapped] = useState(false);

  const handleShareWrapped = async () => {
    const text = formatWrappedShareText(wrappedStats);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        notify('Wrapped summary copied');
      } catch {
        notify('Could not copy summary');
      }
      return;
    }
    try {
      await Share.share({ message: text });
    } catch {
      // cancelled
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, !isDesktop && styles.contentMobile]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, !isDesktop && styles.titleMobile]}>Recently played</Text>
          <Text style={styles.subtitle}>
            {recentlyPlayedTracks.length === 0
              ? 'Tracks you play will appear here'
              : `${recentlyPlayedTracks.length} ${recentlyPlayedTracks.length === 1 ? 'song' : 'songs'}`}
          </Text>
        </View>

        {recentlyPlayedTracks.length > 0 && (
          <View style={styles.actions}>
            <Pressable
              onPress={() => setShowWrapped((prev) => !prev)}
              style={[
                styles.clearBtn,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Text style={styles.clearBtnText}>{showWrapped ? 'Hide Wrapped' : 'Viya Wrapped'}</Text>
            </Pressable>
            <Pressable
              onPress={() => playTrack(recentlyPlayedTracks[0], recentlyPlayedTracks)}
              style={[
                styles.playBtn,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Ionicons name="play" size={16} color={COLORS.textInverse} style={{ marginLeft: 1 }} />
              <Text style={styles.playBtnText}>Play all</Text>
            </Pressable>
            <Pressable
              onPress={clearRecentlyPlayed}
              style={[
                styles.clearBtn,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          </View>
        )}
      </View>

      {showWrapped && (
        <View
          style={{
            backgroundColor: COLORS.bgElevated,
            borderRadius: RADII.md,
            padding: SPACING.md,
            marginBottom: SPACING.md,
            gap: SPACING.xs,
            borderWidth: 1,
            borderColor: COLORS.borderSubtle,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[styles.title, { fontSize: 18 }]}>Viya Wrapped</Text>
            <Pressable onPress={() => void handleShareWrapped()} style={styles.clearBtn}>
              <Text style={styles.clearBtnText}>Share</Text>
            </Pressable>
          </View>
          <Text style={styles.subtitle}>
            {wrappedStats.totalPlays} plays • {Math.round(wrappedStats.totalDurationSec / 60)} min •{' '}
            {wrappedStats.uniqueArtistsCount} artists
          </Text>
          {wrappedStats.insights.map((line, i) => (
            <Text key={`insight-${i}`} style={{ ...TYPOGRAPHY.bodySmall, color: COLORS.textPrimary }}>
              • {line}
            </Text>
          ))}
        </View>
      )}

      {recentlyPlayedTracks.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="time-outline" size={38} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Nothing played yet</Text>
          <Text style={styles.emptySub}>
            Start listening to songs, playlists, or radio and your history will show up here.
          </Text>
          <Pressable
            onPress={() => navigate({ name: 'home' })}
            style={[
              styles.browseBtn,
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
          >
            <Text style={styles.browseBtnText}>Browse Home</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.list}>
          {recentlyPlayedTracks.map((track, idx) => (
            <TrackRow
              key={`recent-screen-${track.id}-${idx}`}
              track={track}
              index={idx}
              showArtwork
              showAlbum={isDesktop}
              onPlay={() => playTrack(track, recentlyPlayedTracks)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
    flexWrap: 'wrap',
  },
  titleWrap: {
    gap: 4,
  },
  title: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
  },
  titleMobile: {
    ...TYPOGRAPHY.h2,
  },
  subtitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADII.pill,
  },
  playBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  clearBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    backgroundColor: COLORS.bgElevated,
  },
  clearBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxxl,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    backgroundColor: COLORS.bgElevated,
    gap: SPACING.sm,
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
    maxWidth: 340,
  },
  browseBtn: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.textPrimary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    borderRadius: RADII.pill,
  },
  browseBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  list: {
    gap: 2,
  },
});
