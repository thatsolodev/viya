import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { findActiveLyricIndex } from '../data/lyrics';
import { LyricsResult, fetchLyricsFromMeldSources } from '../services/lyricsService';
import { COLORS, SPACING } from '../theme/tokens';
import { Artwork } from '../components/Artwork';

interface LyricsScreenProps {
  isDesktop: boolean;
}

export const LyricsScreen: React.FC<LyricsScreenProps> = ({ isDesktop }) => {
  const { currentTrack, positionSec, seekTo, goBack, navigate } = usePlayer();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lineYRef = useRef<Record<number, number>>({});

  useEffect(() => {
    let active = true;
    lineYRef.current = {};
    Promise.resolve().then(() => {
      if (!active) return;
      setLoading(true);
      setLyricsResult(null);
    });

    fetchLyricsFromMeldSources(
      currentTrack.id,
      currentTrack.title,
      currentTrack.artistName,
      currentTrack.albumTitle,
      currentTrack.durationSec
    )
      .then((res) => {
        if (active) setLyricsResult(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    currentTrack.id,
    currentTrack.title,
    currentTrack.artistName,
    currentTrack.albumTitle,
    currentTrack.durationSec,
  ]);

  const lines = lyricsResult?.lines || [];
  const isSynced = Boolean(lyricsResult?.synced);

  const activeIndex = useMemo(
    () => (isSynced ? findActiveLyricIndex(lines, positionSec) : -1),
    [isSynced, lines, positionSec]
  );

  useEffect(() => {
    if (activeIndex < 0) return;
    const y = lineYRef.current[activeIndex];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, y - 160),
        animated: true,
      });
    }
  }, [activeIndex]);

  const eyebrowLabel = lyricsResult
    ? `${lyricsResult.synced ? 'SYNCED LYRICS' : 'LYRICS'} · ${lyricsResult.source}`
    : 'LYRICS';

  return (
    <View style={styles.container}>
      <Image
        source={{ uri: currentTrack.artworkUrl }}
        style={[
          styles.backdropArt,
          Platform.OS === 'web'
            ? ({ filter: 'blur(54px) saturate(1.5) brightness(0.6)' } as object)
            : null,
        ]}
        blurRadius={Platform.OS === 'web' ? 50 : 35}
        resizeMode="cover"
      />
      <View
        style={[
          styles.backdropTint,
          { backgroundColor: `${currentTrack.accentColor}55` },
        ]}
      />
      <View style={styles.backdropScrim} />

      <View style={[styles.header, !isDesktop && styles.headerMobile]}>
        <View style={styles.trackMeta}>
          <Artwork
            uri={currentTrack.artworkUrl}
            size={48}
            rounded="sm"
            fallbackColor={currentTrack.accentColor}
          />
          <View style={styles.metaText}>
            <Text style={styles.eyebrow}>{eyebrowLabel}</Text>
            <Text numberOfLines={1} style={styles.title}>
              {currentTrack.title}
            </Text>
            <Pressable onPress={() => navigate({ name: 'artist', id: currentTrack.artistId })}>
              <Text numberOfLines={1} style={styles.artist}>
                {currentTrack.artistName}
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={goBack}
          style={({ pressed }) => [
            styles.closeBtn,
            pressed && { opacity: 0.75 },
            Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
          ]}
          accessibilityLabel="Close lyrics"
        >
          <Ionicons name="close" size={20} color={COLORS.textPrimary} />
        </Pressable>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, !isDesktop && styles.scrollContentMobile]}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.stateBox}>
            <Ionicons name="pulse" size={24} color={COLORS.accent} />
            <Text style={styles.stateTitle}>Finding lyrics for this track…</Text>
          </View>
        )}

        {!loading && lines.length === 0 && (
          <View style={styles.stateBox}>
            <Ionicons name="document-text-outline" size={26} color={COLORS.accent} />
            <Text style={styles.stateTitle}>
              Looks like we don’t have the lyrics for this one yet.
            </Text>
            <Text style={styles.stateSub}>
              Try another track from search or your recommendations.
            </Text>
          </View>
        )}

        {!loading && lines.length > 0 && (
          <View style={styles.linesColumn}>
            {lines.map((line, index) => {
              const lineSynced = isSynced && line.timeSec >= 0;
              const isActive = lineSynced && index === activeIndex;
              const isPast = lineSynced && activeIndex >= 0 && index < activeIndex;
              const isHovered = hoveredIdx === index;

              return (
                <Pressable
                  key={`${currentTrack.id}-${line.timeSec}-${index}`}
                  onLayout={(e) => {
                    lineYRef.current[index] = e.nativeEvent.layout.y;
                  }}
                  disabled={!lineSynced}
                  onPress={() => lineSynced && seekTo(line.timeSec)}
                  onHoverIn={() => lineSynced && setHoveredIdx(index)}
                  onHoverOut={() => setHoveredIdx(null)}
                  style={[
                    styles.lineBtn,
                    isHovered && !isActive && styles.lineBtnHover,
                    isActive && styles.lineBtnActive,
                    Platform.OS === 'web' && lineSynced
                      ? ({
                          cursor: 'pointer',
                          transition: 'transform 220ms ease, opacity 220ms ease',
                        } as object)
                      : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.lineText,
                      !isDesktop && styles.lineTextMobile,
                      !lineSynced
                        ? styles.linePlain
                        : isActive
                          ? styles.lineActive
                          : isHovered
                            ? styles.lineHoverText
                            : isPast
                              ? styles.linePast
                              : styles.lineUpcoming,
                    ]}
                  >
                    {line.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
    position: 'relative',
    overflow: 'hidden',
  },
  backdropArt: {
    ...StyleSheet.absoluteFill,
    opacity: 0.45,
    transform: [{ scale: 1.15 }],
  },
  backdropTint: {
    ...StyleSheet.absoluteFill,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(13, 14, 16, 0.56)',
  },
  header: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 36,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: 'rgba(12, 13, 15, 0.28)',
  },
  headerMobile: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
  },
  trackMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
    minWidth: 0,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.accent,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  artist: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.68)',
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
    zIndex: 1,
  },
  scrollContent: {
    paddingHorizontal: 40,
    paddingTop: 48,
    paddingBottom: 120,
    alignItems: 'center',
  },
  scrollContentMobile: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 32,
    paddingBottom: 96,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 260,
    maxWidth: 420,
    gap: 10,
    marginTop: 32,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.62)',
    textAlign: 'center',
  },
  linesColumn: {
    width: '100%',
    maxWidth: 780,
    gap: 18,
  },
  lineBtn: {
    paddingVertical: 4,
  },
  lineBtnHover: {
    transform: [{ translateX: 4 }],
  },
  lineBtnActive: {
    transform: [{ scale: 1.02 }],
  },
  lineText: {
    fontSize: 32,
    lineHeight: 43,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  lineTextMobile: {
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  lineActive: {
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 20,
  },
  lineHoverText: {
    color: 'rgba(255, 255, 255, 0.94)',
  },
  linePast: {
    color: 'rgba(255, 255, 255, 0.34)',
  },
  lineUpcoming: {
    color: 'rgba(255, 255, 255, 0.6)',
  },
  linePlain: {
    color: 'rgba(255, 255, 255, 0.86)',
  },
});
