import React, { useMemo,  useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from '../components/Artwork';
import { MediaCard } from '../components/MediaCard';
import { TrackRow } from '../components/TrackRow';

interface ArtistDetailScreenProps {
  artistId: string;
  isDesktop: boolean;
}

export const ArtistDetailScreen: React.FC<ArtistDetailScreenProps> = ({
  artistId,
  isDesktop,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const {
    getArtistById,
    catalogTracks,
    catalogAlbums,
    ensureArtistLoaded,
    followedArtistIds,
    toggleFollowArtist,
    currentTrack,
    isPlaying,
    playTrack,
    playCollection,
    togglePlayPause,
    navigate,
  } = usePlayer();

  useEffect(() => {
    ensureArtistLoaded(artistId);
  }, [artistId, ensureArtistLoaded]);

  const artist = getArtistById(artistId);
  if (!artist) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyTitle}>Artist not found</Text>
      </View>
    );
  }

  const artistTracks = catalogTracks.filter((t) => t.artistId === artist.id);
  const artistAlbums = catalogAlbums.filter((a) => a.artistId === artist.id);
  const isFollowing = followedArtistIds.includes(artist.id);
  const isArtistPlaying = isPlaying && currentTrack.artistId === artist.id;

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Hero */}
      <View
        style={[
          styles.hero,
          { backgroundColor: `${artist.accentColor}40` },
          !isDesktop && styles.heroMobile,
        ]}
      >
        <Artwork
          uri={artist.imageUrl}
          size={isDesktop ? 188 : 148}
          rounded="full"
          fallbackColor={artist.accentColor}
        />
        <View style={[styles.heroMeta, !isDesktop && styles.heroMetaMobile]}>
          {artist.verified && (
            <View style={styles.verifiedRow}>
              <Ionicons name="checkmark-circle" size={18} color="#3D91F4" />
              <Text style={styles.verifiedText}>Verified Artist</Text>
            </View>
          )}
          <Text style={[styles.artistName, !isDesktop && styles.artistNameMobile]}>
            {artist.name}
          </Text>
          <Text style={styles.listeners}>
            {artist.monthlyListeners} monthly listeners
          </Text>
        </View>
      </View>

      {/* Actions */}
      <View style={[styles.actionsBar, !isDesktop && styles.actionsBarMobile]}>
        <Pressable
          onPress={() => {
            if (isArtistPlaying) {
              togglePlayPause();
            } else {
              playCollection(
                artistTracks.map((t) => t.id),
                0
              );
            }
          }}
          style={styles.playFab}
        >
          <Ionicons
            name={isArtistPlaying ? 'pause' : 'play'}
            size={26}
            color={COLORS.textInverse}
            style={!isArtistPlaying ? { marginLeft: 3 } : undefined}
          />
        </Pressable>

        <Pressable
          onPress={() => toggleFollowArtist(artist.id)}
          style={[styles.followBtn, isFollowing && styles.followBtnActive]}
        >
          <Text style={styles.followText}>
            {isFollowing ? 'Following' : 'Follow'}
          </Text>
        </Pressable>
      </View>

      {/* Popular Tracks */}
      <View style={[styles.section, !isDesktop && styles.sectionMobile]}>
        <Text style={styles.sectionTitle}>Popular</Text>
        {artistTracks.map((track, idx) => (
          <TrackRow
            key={track.id}
            track={track}
            index={idx}
            showAlbum={false}
            showPlays={isDesktop}
            onPlay={() => playTrack(track, artistTracks)}
          />
        ))}
      </View>

      {/* Discography */}
      <View style={[styles.section, !isDesktop && styles.sectionMobile]}>
        <Text style={styles.sectionTitle}>Discography</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: SPACING.md }}
        >
          {artistAlbums.map((album) => (
            <MediaCard
              key={album.id}
              title={album.title}
              subtitle={`${album.releaseYear} • Album`}
              imageUrl={album.artworkUrl}
              accentColor={album.accentColor}
              width={isDesktop ? LAYOUT.cardWidthDesktop : LAYOUT.cardWidthMobile}
              isPlaying={isPlaying && currentTrack.albumId === album.id}
              onPress={() => navigate({ name: 'album', id: album.id })}
              onPlayPress={() => playCollection(album.trackIds, 0)}
            />
          ))}
        </ScrollView>
      </View>

      {/* About */}
      <View style={[styles.section, !isDesktop && styles.sectionMobile, { paddingBottom: SPACING.xxxl }]}>
        <Text style={styles.sectionTitle}>About</Text>
        <View style={styles.aboutCard}>
          <Text style={styles.aboutListeners}>
            {artist.monthlyListeners} monthly listeners
          </Text>
          <Text style={styles.aboutBio}>{artist.bio}</Text>
          <View style={styles.genreRow}>
            {artist.genres.map((g) => (
              <View key={g} style={styles.genrePill}>
                <Text style={styles.genreText}>{g}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  heroMobile: {
    flexDirection: 'column',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: SPACING.md,
  },
  heroMeta: {
    flex: 1,
    gap: 6,
  },
  heroMetaMobile: {
    alignItems: 'center',
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  verifiedText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  artistName: {
    ...TYPOGRAPHY.display,
    color: COLORS.textPrimary,
  },
  artistNameMobile: {
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
  },
  listeners: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  actionsBarMobile: {
    paddingHorizontal: SPACING.md,
  },
  playFab: {
    width: 54,
    height: 54,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.borderFocus,
  },
  followBtnActive: {
    borderColor: COLORS.textPrimary,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  followText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  section: {
    paddingHorizontal: SPACING.xl,
    marginTop: SPACING.lg,
  },
  sectionMobile: {
    paddingHorizontal: SPACING.md,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  aboutCard: {
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
    maxWidth: 680,
  },
  aboutListeners: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  aboutBio: {
    ...TYPOGRAPHY.bodyRegular,
    color: COLORS.textSecondary,
    lineHeight: 22,
  },
  genreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    marginTop: 4,
  },
  genrePill: {
    backgroundColor: COLORS.bgHover,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  genreText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 56,
  },
  emptyTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
});
