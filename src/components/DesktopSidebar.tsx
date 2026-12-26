import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { ICON_SIZES, LAYOUT, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { Artwork } from './Artwork';
import { SpotifyLibraryIcon } from './SpotifyLibraryIcon';
import { ViyaLogo } from './ViyaLogo';

type SidebarFilter = 'all' | 'playlists' | 'albums' | 'artists';

export const DesktopSidebar: React.FC = () => {
  const {
    route,
    navigate,
    catalogPlaylists,
    catalogAlbums,
    catalogArtists,
    likedTrackIds,
    savedAlbumIds,
    followedArtistIds,
    recentlyPlayedTracks,
    playTrack,
    setImportModalOpen,
    settings,
    currentTrack,
    isPlaying,
    themeColors,
  } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [filter, setFilter] = useState<SidebarFilter>('all');

  const libraryItems = useMemo(() => {
    const items: Array<{
      key: string;
      type: 'playlist' | 'album' | 'artist';
      id: string;
      title: string;
      subtitle: string;
      imageUrl: string;
      accentColor: string;
      isLikedSongs?: boolean;
      isActiveTrack?: boolean;
    }> = [];

    if (filter === 'all' || filter === 'playlists') {
      catalogPlaylists.forEach((pl) => {
        const count = pl.id === 'playlist-liked' ? likedTrackIds.length : pl.trackIds.length;
        const trackIds = pl.id === 'playlist-liked' ? likedTrackIds : pl.trackIds;
        items.push({
          key: `pl-${pl.id}`,
          type: 'playlist',
          id: pl.id,
          title: pl.title,
          subtitle: pl.id === 'playlist-liked' ? `Playlist • ${count} songs` : `Playlist • ${pl.creator}`,
          imageUrl: pl.artworkUrl,
          accentColor: pl.accentColor,
          isLikedSongs: pl.id === 'playlist-liked',
          isActiveTrack: isPlaying && trackIds.includes(currentTrack.id),
        });
      });
    }

    if (filter === 'all' || filter === 'albums') {
      catalogAlbums.filter((a) => savedAlbumIds.includes(a.id)).forEach((album) => {
        items.push({
          key: `al-${album.id}`,
          type: 'album',
          id: album.id,
          title: album.title,
          subtitle: `Album • ${album.artistName}`,
          imageUrl: album.artworkUrl,
          accentColor: album.accentColor,
          isActiveTrack: isPlaying && currentTrack.albumId === album.id,
        });
      });
    }

    if (filter === 'all' || filter === 'artists') {
      catalogArtists.filter((a) => followedArtistIds.includes(a.id)).forEach((artist) => {
        items.push({
          key: `ar-${artist.id}`,
          type: 'artist',
          id: artist.id,
          title: artist.name,
          subtitle: 'Artist',
          imageUrl: artist.imageUrl,
          accentColor: artist.accentColor,
          isActiveTrack: isPlaying && currentTrack.artistId === artist.id,
        });
      });
    }

    return items;
  }, [
    filter,
    catalogPlaylists,
    catalogAlbums,
    catalogArtists,
    likedTrackIds,
    savedAlbumIds,
    followedArtistIds,
    currentTrack,
    isPlaying,
  ]);

  return (
    <View style={styles.sidebar}>
      {/* Top Navigation Card */}
      <View style={styles.navCard}>
        <Pressable
          onPress={() => navigate({ name: 'home' })}
          style={styles.brandRow}
        >
          <ViyaLogo size={30} />
          <Text style={styles.brandTitle}>Viya</Text>
        </Pressable>

        <NavItem
          icon={route.name === 'home' ? 'home' : 'home-outline'}
          label="Home"
          active={route.name === 'home'}
          onPress={() => navigate({ name: 'home' })}
        />
        <NavItem
          icon={route.name === 'search' ? 'search' : 'search-outline'}
          label="Search"
          active={route.name === 'search'}
          onPress={() => navigate({ name: 'search' })}
        />
        <NavItem
          icon={route.name === 'recent' ? 'time' : 'time-outline'}
          label="Recently Played"
          active={route.name === 'recent'}
          onPress={() => navigate({ name: 'recent' })}
        />
      </View>

      {/* Library Card */}
      <View style={styles.libraryCard}>
        <View style={styles.libraryHeader}>
          <Pressable
            onPress={() => navigate({ name: 'library' })}
            style={({ pressed }) => [styles.libraryTitleBtn, pressed && { opacity: 0.8 }]}
          >
            <SpotifyLibraryIcon
              size={ICON_SIZES.lg}
              color={route.name === 'library' ? COLORS.textPrimary : COLORS.textSecondary}
              active={route.name === 'library'}
            />
            <Text
              style={[
                styles.libraryTitle,
                route.name === 'library' && { color: COLORS.textPrimary },
              ]}
            >
              Your Library
            </Text>
          </Pressable>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <Pressable
              onPress={() => setImportModalOpen(true)}
              style={styles.expandBtn}
              accessibilityLabel="Import playlist"
            >
              <Ionicons name="add" size={18} color={COLORS.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => navigate({ name: 'library' })}
              style={styles.expandBtn}
              accessibilityLabel="Open full library"
            >
              <Ionicons name="arrow-forward" size={16} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* Compact filter chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          style={styles.filterScroll}
        >
          {(['all', 'playlists', 'albums', 'artists'] as SidebarFilter[]).map((key) => {
            const active = filter === key;
            const label = key === 'all' ? 'All' : key.charAt(0).toUpperCase() + key.slice(1);
            return (
              <Pressable
                key={key}
                onPress={() => setFilter(key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Scrollable library list */}
        <ScrollView style={styles.libraryList} showsVerticalScrollIndicator={false}>
          {libraryItems.map((item) => {
            const isSelected =
              'id' in route && route.name === item.type && route.id === item.id;
            return (
              <LibraryRow
                key={item.key}
                title={item.title}
                subtitle={item.subtitle}
                imageUrl={item.imageUrl}
                accentColor={item.accentColor}
                isArtist={item.type === 'artist'}
                isLikedSongs={item.isLikedSongs}
                isSelected={isSelected}
                isActiveTrack={item.isActiveTrack}
                compact={settings.compactLibrary}
                onPress={() => navigate({ name: item.type, id: item.id })}
              />
            );
          })}

          {filter === 'all' && recentlyPlayedTracks.length > 0 && (
            <View style={styles.recentSection}>
              <Pressable
                onPress={() => navigate({ name: 'recent' })}
                style={[
                  styles.recentHeader,
                  Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                ]}
              >
                <Text style={styles.recentHeading}>Recently played</Text>
                <Text style={styles.recentSeeAll}>See all</Text>
              </Pressable>
              {recentlyPlayedTracks.slice(0, 5).map((track) => (
                <LibraryRow
                  key={`sidebar-recent-${track.id}`}
                  title={track.title}
                  subtitle={track.artistName}
                  imageUrl={track.artworkUrl}
                  accentColor={track.accentColor}
                  isSelected={false}
                  isActiveTrack={isPlaying && currentTrack.id === track.id}
                  onPress={() => playTrack(track, recentlyPlayedTracks)}
                />
              ))}
            </View>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <NavItem
            icon={route.name === 'settings' ? 'settings' : 'settings-outline'}
            label="Settings"
            active={route.name === 'settings'}
            onPress={() => navigate({ name: 'settings' })}
            compact
          />
        </View>
      </View>
    </View>
  );
};

const NavItem: React.FC<{
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  active: boolean;
  compact?: boolean;
  onPress: () => void;
}> = ({ icon, label, active, compact, onPress }) => {
  const { themeColors } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.navItem,
        compact && styles.navItemCompact,
        active && styles.navItemActive,
        hovered && !active && styles.navItemHover,
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      <Ionicons
        name={icon}
        size={compact ? ICON_SIZES.md : ICON_SIZES.lg}
        color={active || hovered ? COLORS.textPrimary : COLORS.textSecondary}
      />
      <Text
        style={[
          styles.navLabel,
          compact && { fontSize: 13 },
          (active || hovered) && { color: COLORS.textPrimary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
};

const LibraryRow: React.FC<{
  title: string;
  subtitle: string;
  imageUrl: string;
  accentColor: string;
  isArtist?: boolean;
  isLikedSongs?: boolean;
  isSelected: boolean;
  isActiveTrack?: boolean;
  compact?: boolean;
  onPress: () => void;
}> = ({
  title,
  subtitle,
  imageUrl,
  accentColor,
  isArtist,
  isLikedSongs,
  isSelected,
  isActiveTrack,
  compact,
  onPress,
}) => {
  const { themeColors } = usePlayer();
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.libRow,
        compact && { paddingVertical: 4, gap: 8 },
        isSelected && styles.libRowSelected,
        hovered && !isSelected && styles.libRowHover,
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      <Artwork
        uri={imageUrl}
        size={46}
        rounded={isArtist ? 'full' : 'xs'}
        fallbackColor={accentColor}
        isLikedSongs={isLikedSongs}
      />
      <View style={styles.libRowMeta}>
        <Text
          numberOfLines={1}
          style={[styles.libRowTitle, isActiveTrack && { color: COLORS.accent }]}
        >
          {title}
        </Text>
        <Text numberOfLines={1} style={styles.libRowSub}>
          {subtitle}
        </Text>
      </View>
      {isActiveTrack && (
        <Ionicons name="volume-high" size={15} color={COLORS.accent} />
      )}
    </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  sidebar: {
    width: LAYOUT.sidebarWidth,
    gap: SPACING.xs,
    padding: SPACING.xs,
    paddingRight: 0,
    backgroundColor: COLORS.bgBase,
  },
  navCard: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    gap: 4,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 6,
    marginBottom: 4,
  },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 9,
    borderRadius: RADII.sm,
  },
  navItemCompact: {
    paddingVertical: 7,
  },
  navItemActive: {
    backgroundColor: COLORS.bgActive,
  },
  navItemHover: {
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  navLabel: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  libraryCard: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.md,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    paddingBottom: SPACING.xs,
    overflow: 'hidden',
  },
  libraryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  libraryTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  libraryTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  expandBtn: {
    padding: 6,
    borderRadius: RADII.pill,
  },
  filterScroll: {
    maxHeight: 34,
    marginBottom: SPACING.xs,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgElevated,
  },
  filterChipActive: {
    backgroundColor: COLORS.textPrimary,
  },
  filterText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  filterTextActive: {
    color: COLORS.textInverse,
  },
  libraryList: {
    flex: 1,
  },
  recentSection: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  recentHeading: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  recentSeeAll: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  libRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.xs,
    borderRadius: RADII.sm,
  },
  libRowSelected: {
    backgroundColor: COLORS.bgActive,
  },
  libRowHover: {
    backgroundColor: COLORS.bgElevated,
  },
  libRowMeta: {
    flex: 1,
    minWidth: 0,
  },
  libRowTitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  libRowSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: SPACING.xs,
    marginTop: SPACING.xs,
  },
});
