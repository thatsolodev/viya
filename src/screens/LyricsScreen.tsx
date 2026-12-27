import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlaybackProgress, usePlayer } from '../context/PlayerContext';
import { useTheme } from '../context/ThemeContext';
import { findActiveLyricIndex } from '../data/lyrics';
import {
  DEMO_TIMED_WORDS,
  KineticThemeId,
  lrcLinesToTimedWords,
} from '../services/kineticLyricsEngine';
import { LyricsResult, fetchLyricsFromMeldSources } from '../services/lyricsService';
import { COLORS, RADII, SPACING } from '../theme/tokens';
import { Artwork } from '../components/Artwork';
import { KineticLyricsView } from '../components/KineticLyricsView';

interface LyricsScreenProps {
  isDesktop: boolean;
}

const DEMO_DURATION_SEC = 12.1;

export const LyricsScreen: React.FC<LyricsScreenProps> = ({ isDesktop }) => {
  const { positionSec } = usePlaybackProgress();
  const { currentTrack, durationSec, isPlaying, seekTo, goBack, navigate } = usePlayer();
  const { colors, isDark } = useTheme();
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [kineticTheme, setKineticTheme] = useState<KineticThemeId>('classic');
  const [reduceMotion, setReduceMotion] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [demoTimeSec, setDemoTimeSec] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(true);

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

  // Demo clock when previewing built-in placeholder timed lyrics
  useEffect(() => {
    if (!demoMode || !demoPlaying) return;
    const interval = setInterval(() => {
      setDemoTimeSec((prev) => {
        const next = prev + 0.05;
        return next >= DEMO_DURATION_SEC ? 0 : next;
      });
    }, 50);
    return () => clearInterval(interval);
  }, [demoMode, demoPlaying]);

  const lines = useMemo(() => lyricsResult?.lines || [], [lyricsResult?.lines]);
  const isSynced = Boolean(lyricsResult?.synced);

  const timedWords = useMemo(() => {
    if (demoMode) return DEMO_TIMED_WORDS;
    if (!isSynced) return [];
    return lrcLinesToTimedWords(lines, durationSec || currentTrack.durationSec);
  }, [demoMode, isSynced, lines, durationSec, currentTrack.durationSec]);

  const activeIndex = useMemo(
    () => (isSynced ? findActiveLyricIndex(lines, positionSec) : -1),
    [isSynced, lines, positionSec]
  );

  useEffect(() => {
    if (kineticTheme !== 'classic' || activeIndex < 0) return;
    const y = lineYRef.current[activeIndex];
    if (typeof y === 'number' && scrollRef.current) {
      scrollRef.current.scrollTo({
        y: Math.max(0, y - 160),
        animated: true,
      });
    }
  }, [activeIndex, kineticTheme]);

  const showKineticCanvas = kineticTheme !== 'classic' && (demoMode || timedWords.length > 0);
  const headerTextPrimary = colors.textPrimary;
  const headerTextSecondary = colors.textSecondary;
  const headerBg = isDark
    ? 'rgba(8, 8, 10, 0.72)'
    : 'rgba(255, 255, 255, 0.88)';
  const headerBorder = colors.borderSubtle;

  const eyebrowLabel = demoMode
    ? 'KINETIC DEMO · TIMED JSON'
    : lyricsResult
      ? `${lyricsResult.synced ? 'SYNCED LYRICS' : 'LYRICS'} · ${lyricsResult.source}`
      : 'LYRICS';

  const themeChoices: { id: KineticThemeId; label: string }[] = [
    { id: 'classic', label: 'Classic' },
    { id: 'pop-grid', label: 'Pop Grid' },
    { id: 'focus-zoom', label: 'Focus Zoom' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.bgSurface }]}>
      {!showKineticCanvas && (
        <>
          <Image
            source={{ uri: currentTrack.artworkUrl }}
            style={[
              styles.backdropArt,
              { opacity: isDark ? 0.45 : 0.22 },
              Platform.OS === 'web'
                ? ({
                    filter: isDark
                      ? 'blur(54px) saturate(1.5) brightness(0.6)'
                      : 'blur(54px) saturate(1.3) brightness(1.08)',
                  } as object)
                : null,
            ]}
            blurRadius={Platform.OS === 'web' ? 50 : 35}
            resizeMode="cover"
          />
          <View
            style={[
              styles.backdropTint,
              { backgroundColor: `${currentTrack.accentColor}${isDark ? '55' : '24'}` },
            ]}
          />
          <View
            style={[
              styles.backdropScrim,
              {
                backgroundColor: isDark
                  ? 'rgba(8, 8, 10, 0.62)'
                  : 'rgba(248, 249, 252, 0.78)',
              },
            ]}
          />
        </>
      )}

      <View
        style={[
          styles.header,
          !isDesktop && styles.headerMobile,
          { borderBottomColor: headerBorder, backgroundColor: headerBg },
        ]}
      >
        <View style={styles.headerTopRow}>
          <View style={styles.trackMeta}>
            <Artwork
              uri={currentTrack.artworkUrl}
              size={44}
              rounded="sm"
              fallbackColor={currentTrack.accentColor}
            />
            <View style={styles.metaText}>
              <Text style={[styles.eyebrow, { color: colors.accent }]}>{eyebrowLabel}</Text>
              <Text numberOfLines={1} style={[styles.title, { color: headerTextPrimary }]}>
                {demoMode ? 'Neon Horizon (Kinetic Demo)' : currentTrack.title}
              </Text>
              <Pressable onPress={() => navigate({ name: 'artist', id: currentTrack.artistId })}>
                <Text numberOfLines={1} style={[styles.artist, { color: headerTextSecondary }]}>
                  {currentTrack.artistName}
                </Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={goBack}
            style={({ pressed }) => [
              styles.closeBtn,
              {
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.1)'
                  : 'rgba(17, 19, 21, 0.08)',
              },
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
            accessibilityLabel="Close lyrics"
          >
            <Ionicons name="close" size={20} color={headerTextPrimary} />
          </Pressable>
        </View>

        {/* Kinetic Theme Switcher + Reduce Motion + Demo */}
        <View style={styles.controlsBar}>
          <View style={styles.pillGroup}>
            {themeChoices.map((tc) => {
              const active = kineticTheme === tc.id;
              return (
                <Pressable
                  key={tc.id}
                  onPress={() => setKineticTheme(tc.id)}
                  style={[
                    styles.modePill,
                    {
                      backgroundColor: active
                        ? colors.accent
                        : isDark
                          ? 'rgba(255, 255, 255, 0.08)'
                          : 'rgba(17, 19, 21, 0.06)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.modePillText,
                      { color: active ? '#FFFFFF' : headerTextPrimary },
                    ]}
                  >
                    {tc.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.pillGroup}>
            {kineticTheme !== 'classic' && (
              <Pressable
                onPress={() => setReduceMotion((v) => !v)}
                style={[
                  styles.modePill,
                  {
                    backgroundColor: reduceMotion
                      ? colors.accentMuted
                      : isDark
                        ? 'rgba(255, 255, 255, 0.08)'
                        : 'rgba(17, 19, 21, 0.06)',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.modePillText,
                    { color: reduceMotion ? colors.accent : headerTextSecondary },
                  ]}
                >
                  Reduce motion
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => {
                setDemoMode((prev) => {
                  const next = !prev;
                  if (next && kineticTheme === 'classic') {
                    setKineticTheme('pop-grid');
                  }
                  setDemoTimeSec(0);
                  setDemoPlaying(true);
                  return next;
                });
              }}
              style={[
                styles.modePill,
                {
                  backgroundColor: demoMode
                    ? '#1F7A99'
                    : isDark
                      ? 'rgba(255, 255, 255, 0.08)'
                      : 'rgba(17, 19, 21, 0.06)',
                },
              ]}
            >
              <Text
                style={[
                  styles.modePillText,
                  { color: demoMode ? '#FFFFFF' : headerTextSecondary },
                ]}
              >
                {demoMode ? 'Demo On' : 'Demo'}
              </Text>
            </Pressable>

            {demoMode && (
              <Pressable
                onPress={() => setDemoPlaying((p) => !p)}
                style={[styles.modePill, { backgroundColor: 'rgba(17, 19, 21, 0.08)' }]}
              >
                <Ionicons
                  name={demoPlaying ? 'pause' : 'play'}
                  size={13}
                  color={headerTextPrimary}
                />
              </Pressable>
            )}
          </View>
        </View>
      </View>

      {kineticTheme !== 'classic' && timedWords.length > 0 ? (
        <KineticLyricsView
          theme={kineticTheme}
          words={timedWords}
          songId={demoMode ? 'viya-kinetic-demo' : currentTrack.id}
          positionSec={demoMode ? demoTimeSec : positionSec}
          isPlaying={demoMode ? demoPlaying : isPlaying}
          reduceMotion={reduceMotion}
          onSeekTo={demoMode ? (t) => setDemoTimeSec(t) : seekTo}
        />
      ) : (
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, !isDesktop && styles.scrollContentMobile]}
          showsVerticalScrollIndicator={false}
        >
          {loading && !demoMode && (
            <View style={styles.stateBox}>
              <Ionicons name="pulse" size={24} color={colors.accent} />
              <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
                Finding lyrics for this track…
              </Text>
            </View>
          )}

          {!loading && lines.length === 0 && !demoMode && (
            <View style={styles.stateBox}>
              <Ionicons name="document-text-outline" size={26} color={colors.accent} />
              <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
                Looks like we don’t have the lyrics for this one yet.
              </Text>
              <Text style={[styles.stateSub, { color: colors.textSecondary }]}>
                Tap “Demo” above to preview Pop Grid & Focus Zoom kinetic lyrics.
              </Text>
            </View>
          )}

          {!loading && kineticTheme !== 'classic' && !isSynced && lines.length > 0 && !demoMode && (
            <View style={styles.plainFallbackBanner}>
              <Text style={[styles.plainFallbackText, { color: colors.textSecondary }]}>
                No word or LRC timestamps found for this track — showing plain lyrics. Tap Demo to preview kinetic themes.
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
                          ? {
                              color: isDark
                                ? 'rgba(255, 255, 255, 0.86)'
                                : 'rgba(17, 19, 21, 0.86)',
                            }
                          : isActive
                            ? [
                                styles.lineActive,
                                {
                                  color: colors.textPrimary,
                                  textShadowColor: isDark
                                    ? 'rgba(0, 0, 0, 0.45)'
                                    : 'rgba(0, 0, 0, 0.08)',
                                },
                              ]
                            : isHovered
                              ? {
                                  color: isDark
                                    ? 'rgba(255, 255, 255, 0.94)'
                                    : 'rgba(17, 19, 21, 0.92)',
                                }
                              : isPast
                                ? {
                                    color: isDark
                                      ? 'rgba(255, 255, 255, 0.34)'
                                      : 'rgba(17, 19, 21, 0.34)',
                                  }
                                : {
                                    color: isDark
                                      ? 'rgba(255, 255, 255, 0.6)'
                                      : 'rgba(17, 19, 21, 0.56)',
                                  },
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
      )}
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
    zIndex: 4,
    paddingHorizontal: 36,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  headerMobile: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  controlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pillGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  modePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  modePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  trackMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    fontSize: 16,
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
  plainFallbackBanner: {
    marginBottom: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(128, 128, 128, 0.14)',
  },
  plainFallbackText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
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
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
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
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 20,
  },
});
