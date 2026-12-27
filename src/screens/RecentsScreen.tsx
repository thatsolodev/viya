import React, { useMemo,  useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { formatWrappedShareText } from '../services/wrappedService';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from '../components/Artwork';
import { TrackRow } from '../components/TrackRow';

interface RecentsScreenProps {
  isDesktop: boolean;
}

export const RecentsScreen: React.FC<RecentsScreenProps> = ({ isDesktop }) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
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
            marginBottom: SPACING.lg,
            gap: SPACING.md,
            borderWidth: 1,
            borderColor: COLORS.borderSubtle,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View>
              <Text style={[styles.title, { fontSize: 20 }]}>Your Viya Wrapped</Text>
              <Text style={styles.subtitle}>Based on your real listening history</Text>
            </View>
            <Pressable
              onPress={() => void handleShareWrapped()}
              style={[styles.playBtn, { paddingVertical: 6, paddingHorizontal: 12 }]}
            >
              <Ionicons name="share-outline" size={15} color={COLORS.textInverse} />
              <Text style={styles.playBtnText}>Share</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: 'row', gap: SPACING.sm }}>
            {[
              { label: 'Plays', value: `${wrappedStats.totalPlays}` },
              { label: 'Minutes', value: `${Math.round(wrappedStats.totalDurationSec / 60)}` },
              { label: 'Artists', value: `${wrappedStats.uniqueArtistsCount}` },
            ].map((stat) => (
              <View
                key={stat.label}
                style={{
                  flex: 1,
                  backgroundColor: COLORS.bgSubtle,
                  borderRadius: RADII.sm,
                  padding: SPACING.sm,
                  alignItems: 'center',
                }}
              >
                <Text style={{ ...TYPOGRAPHY.h2, color: COLORS.accent }}>{stat.value}</Text>
                <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.textSecondary }}>{stat.label}</Text>
              </View>
            ))}
          </View>

          {wrappedStats.topTracks.length > 0 && (
            <View style={{ gap: SPACING.xs }}>
              <Text style={{ ...TYPOGRAPHY.body, fontWeight: '700', color: COLORS.textPrimary }}>
                Top Songs
              </Text>
              {wrappedStats.topTracks.slice(0, 5).map((entry, idx) => (
                <Pressable
                  key={`wrap-tr-${entry.track.id}`}
                  onPress={() =>
                    playTrack(
                      entry.track,
                      wrappedStats.topTracks.map((t) => t.track)
                    )
                  }
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: SPACING.sm,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.accent, width: 18, fontWeight: '700' }}>
                    {idx + 1}
                  </Text>
                  <Artwork
                    uri={entry.track.artworkUrl}
                    size={38}
                    rounded="xs"
                    fallbackColor={entry.track.accentColor}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={{ ...TYPOGRAPHY.bodySmall, color: COLORS.textPrimary, fontWeight: '600' }}>
                      {entry.track.title}
                    </Text>
                    <Text numberOfLines={1} style={{ ...TYPOGRAPHY.caption, color: COLORS.textSecondary }}>
                      {entry.track.artistName}
                    </Text>
                  </View>
                  <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.textSecondary }}>
                    {entry.plays}x
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {wrappedStats.topArtists.length > 0 && (
            <View style={{ gap: SPACING.xs }}>
              <Text style={{ ...TYPOGRAPHY.body, fontWeight: '700', color: COLORS.textPrimary }}>
                Top Artists
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: SPACING.sm }}>
                {wrappedStats.topArtists.slice(0, 5).map((art) => (
                  <Pressable
                    key={`wrap-art-${art.artistId}`}
                    onPress={() => navigate({ name: 'artist', id: art.artistId })}
                    style={{
                      width: 96,
                      backgroundColor: COLORS.bgSubtle,
                      borderRadius: RADII.sm,
                      padding: SPACING.xs,
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Artwork uri={art.imageUrl} size={56} rounded="full" fallbackColor={COLORS.accent} />
                    <Text numberOfLines={1} style={{ ...TYPOGRAPHY.caption, color: COLORS.textPrimary, fontWeight: '600' }}>
                      {art.artistName}
                    </Text>
                    <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.textSecondary }}>
                      {art.plays} plays
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}

          <View style={{ gap: 4 }}>
            {wrappedStats.insights.map((line, i) => (
              <Text key={`insight-${i}`} style={{ ...TYPOGRAPHY.bodySmall, color: COLORS.textSecondary }}>
                • {line}
              </Text>
            ))}
          </View>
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
