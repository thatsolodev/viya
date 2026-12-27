import React, { useMemo,  useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Track } from '../types/music';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, ICON_SIZES, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { formatDuration } from '../utils/format';
import { usePlayer } from '../context/PlayerContext';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: Track;
  index: number;
  queueOffset?: number;
  showIndex?: boolean;
  showArtwork?: boolean;
  showAlbum?: boolean;
  showPlays?: boolean;
  compact?: boolean;
  onPlay: () => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  index,
  queueOffset,
  showIndex = true,
  showArtwork = true,
  showAlbum = true,
  showPlays = false,
  compact = false,
  onPlay,
}) => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const [hovered, setHovered] = useState(false);
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    isTrackLiked,
    toggleLikeTrack,
    playNext,
    addToQueue,
    radioSeed,
    toggleSongRadio,
    setMenuTrack,
    navigate,
    settings,
  } = usePlayer();

  const isCurrent = currentTrack.id === track.id;
  const isCurrentPlaying = isCurrent && isPlaying;
  const liked = isTrackLiked(track.id);
  const blockedExplicit = !settings.showExplicit && Boolean(track.explicit);

  const handleRowPress = () => {
    if (isCurrent) {
      togglePlayPause();
    } else {
      onPlay();
    }
  };

  return (
    <Pressable
      onPress={handleRowPress}
      onLongPress={() => setMenuTrack({ track, queueOffset })}
      delayLongPress={260}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.row,
        compact && styles.rowCompact,
        (hovered || pressed) && styles.rowHovered,
        blockedExplicit && { opacity: 0.45 },
        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
      ]}
    >
      {showIndex && (
        <View style={styles.indexCol}>
          {hovered ? (
            <Ionicons
              name={isCurrentPlaying ? 'pause' : 'play'}
              size={14}
              color={COLORS.textPrimary}
            />
          ) : isCurrentPlaying ? (
            <Ionicons name="volume-high" size={14} color={COLORS.accent} />
          ) : (
            <Text style={[styles.indexText, isCurrent && { color: COLORS.accent }]}>
              {index + 1}
            </Text>
          )}
        </View>
      )}

      <View style={styles.mainCol}>
        {showArtwork && (
          <Artwork
            uri={track.artworkUrl}
            size={compact ? 36 : 42}
            rounded="xs"
            fallbackColor={track.accentColor}
            style={styles.artwork}
          />
        )}
        <View style={styles.meta}>
          <Text
            numberOfLines={1}
            style={[styles.title, isCurrent && { color: COLORS.accent }]}
          >
            {track.title}
          </Text>
          <View style={styles.artistLine}>
            {track.explicit && (
              <View style={styles.explicitBadge}>
                <Text style={styles.explicitText}>E</Text>
              </View>
            )}
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                navigate({ name: 'artist', id: track.artistId });
              }}
            >
              <Text numberOfLines={1} style={styles.artistName}>
                {track.artistName}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {showAlbum && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            navigate({ name: 'album', id: track.albumId });
          }}
          style={styles.albumCol}
        >
          <Text numberOfLines={1} style={styles.albumText}>
            {track.albumTitle}
          </Text>
        </Pressable>
      )}

      {showPlays && (
        <View style={styles.playsCol}>
          <Text numberOfLines={1} style={styles.playsText}>
            {track.plays}
          </Text>
        </View>
      )}

      <View style={styles.actionsCol}>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            toggleLikeTrack(track.id);
          }}
          style={[
            styles.iconBtn,
            !liked && !hovered && { opacity: Platform.OS === 'web' ? 0 : 0.7 },
          ]}
          accessibilityLabel={liked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
        >
          <Ionicons
            name={liked ? 'heart' : 'heart-outline'}
            size={ICON_SIZES.sm}
            color={liked ? COLORS.accent : COLORS.textSecondary}
          />
        </Pressable>

        {hovered && (
          <>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                toggleSongRadio(track);
              }}
              style={styles.iconBtn}
              accessibilityLabel={
                radioSeed?.id === track.id ? 'Stop Song Radio' : 'Start Song Radio'
              }
            >
              <Ionicons
                name="radio-outline"
                size={ICON_SIZES.sm}
                color={radioSeed?.id === track.id ? COLORS.accent : COLORS.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                playNext(track);
              }}
              style={styles.iconBtn}
              accessibilityLabel="Play next"
            >
              <Ionicons name="return-down-forward-outline" size={ICON_SIZES.sm} color={COLORS.textSecondary} />
            </Pressable>
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                addToQueue(track);
              }}
              style={styles.iconBtn}
              accessibilityLabel="Add to queue"
            >
              <Ionicons name="add-circle-outline" size={ICON_SIZES.sm} color={COLORS.textSecondary} />
            </Pressable>
          </>
        )}

        <Text style={styles.duration}>{formatDuration(track.durationSec)}</Text>
      </View>
    </Pressable>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.xs,
    gap: SPACING.sm,
  },
  rowCompact: {
    paddingVertical: 6,
    paddingHorizontal: SPACING.sm,
  },
  rowHovered: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  indexCol: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  mainCol: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  artwork: {
    marginRight: SPACING.sm,
  },
  meta: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  artistLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  explicitBadge: {
    backgroundColor: 'rgba(255,255,255,0.65)',
    borderRadius: 2,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  explicitText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.bgBase,
  },
  artistName: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  albumCol: {
    flex: 1.2,
    minWidth: 0,
  },
  albumText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  playsCol: {
    flex: 0.9,
    alignItems: 'flex-end',
  },
  playsText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  actionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    minWidth: 96,
  },
  iconBtn: {
    padding: 4,
  },
  duration: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
    width: 38,
    textAlign: 'right',
  },
});
