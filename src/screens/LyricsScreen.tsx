import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { findActiveLyricIndex } from '../data/lyrics';
import { LyricsResult, fetchLyricsFromMeldSources } from '../services/lyricsService';
import { RADII, SPACING, ThemePalette } from '../theme/tokens';
import { LyricsStyleOption } from '../types/music';
import { Artwork } from '../components/Artwork';
import { ViyaLoader } from '../components/ViyaLoader';

const LYRICS_STYLE_ORDER: LyricsStyleOption[] = [
  'classic',
  'ship',
  'aesthetic',
  'typography',
  'messages',
  'code',
  'constellation',
  'slot',
];

const LYRICS_STYLE_LABELS: Record<LyricsStyleOption, string> = {
  classic: 'Lines',
  ship: 'Ship',
  aesthetic: 'Fisheye',
  typography: 'Typography',
  messages: 'Messages',
  code: 'Code',
  constellation: 'Constellation',
  slot: 'Slot Reel',
};

const SHIP_SMALL = new Set([
  'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'by', 'for', 'and', 'or', 'but', 'so', 'as', 'if',
  'is', 'am', 'are', 'was', 'be', 'i', "i'm", 'im', "i'll", "i've", "i'd", 'me', 'my', 'we', 'us',
  'our', 'you', 'your', "you're", 'it', 'its', "it's", 'he', 'she', 'his', 'her', 'they', 'them',
  'their', 'this', 'that', 'with', 'from', 'up', 'oh', 'ooh', 'ah', 'yeah', 'la', 'na', 'da', 'do',
  'just', 'then', 'than', 'there', 'when',
]);

const SHIP_MEDIUM = new Set([
  'could', 'would', 'should', 'will', 'can', 'have', 'has', 'had', 'been', 'were', 'what', 'where',
  'who', 'how', 'all', 'not', "don't", 'dont', "can't", 'cant', "won't", 'wont', 'every', 'some',
  'into', 'onto', 'over', 'like', 'know', 'got', 'get', 'let', 'make', 'made', 'said', 'say',
  'too', 'now', 'here', 'still', 'only',
]);

function shipWordScale(word: string): number {
  const w = word.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z']/g, '');
  if (!w) return 0.85;
  if (SHIP_SMALL.has(w)) return 0.56;
  if (SHIP_MEDIUM.has(w)) return 0.78;
  return w.length <= 2 ? 0.72 : 1;
}

const CODE_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

function formatTimestamp(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface LyricsScreenProps {
  isDesktop: boolean;
}

export const LyricsScreen: React.FC<LyricsScreenProps> = ({ isDesktop }) => {
  const {
    currentTrack,
    positionSec,
    seekTo,
    goBack,
    navigate,
    settings,
    updateSettings,
    themeColors,
    resolvedColorMode,
  } = usePlayer();
  const isLight = resolvedColorMode === 'light';
  const COLORS = themeColors;
  const styles = useMemo(() => createStyles(themeColors, isLight), [themeColors, isLight]);
  const lyricsStyle: LyricsStyleOption = settings.lyricsStyle || 'classic';
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [lyricsResult, setLyricsResult] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lineYRef = useRef<Record<number, number>>({});

  const cycleLyricsStyle = () => {
    const idx = LYRICS_STYLE_ORDER.indexOf(lyricsStyle);
    const next = LYRICS_STYLE_ORDER[(idx + 1) % LYRICS_STYLE_ORDER.length];
    updateSettings({ lyricsStyle: next });
  };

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

  const lines = useMemo(() => lyricsResult?.lines || [], [lyricsResult]);
  const isSynced = Boolean(lyricsResult?.synced);

  const activeIndex = useMemo(() => {
    if (isSynced) return findActiveLyricIndex(lines, positionSec);
    if (lines.length === 0) return -1;
    const dur = Math.max(1, currentTrack.durationSec || 180);
    return Math.min(lines.length - 1, Math.max(0, Math.floor((positionSec / dur) * lines.length)));
  }, [isSynced, lines, positionSec, currentTrack.durationSec]);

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

  return (
    <View style={styles.container}>
      <Image
        source={{ uri: currentTrack.artworkUrl }}
        style={[
          styles.backdropArt,
          Platform.OS === 'web'
            ? ({ filter: 'blur(72px) saturate(1.4) brightness(0.65)' } as object)
            : null,
        ]}
        blurRadius={Platform.OS === 'web' ? 72 : 55}
        resizeMode="cover"
      />
      <View
        style={[
          styles.backdropTint,
          { backgroundColor: `${currentTrack.accentColor}38` },
        ]}
      />
      <View style={styles.backdropScrim} />

      <View style={[styles.header, !isDesktop && styles.headerMobile]}>
        <View style={styles.trackMeta}>
          <Artwork
            uri={currentTrack.artworkUrl}
            size={44}
            rounded="sm"
            fallbackColor={currentTrack.accentColor}
          />
          <View style={styles.metaText}>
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

        <View style={styles.headerActions}>
          <Pressable
            onPress={cycleLyricsStyle}
            style={({ pressed }) => [
              styles.styleChip,
              {
                borderColor: COLORS.borderSubtle,
                backgroundColor: isLight ? 'rgba(11, 11, 18, 0.06)' : 'rgba(255, 255, 255, 0.09)',
              },
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
            accessibilityLabel="Switch lyrics style"
          >
            <Text style={[styles.styleChipText, { color: themeColors.textPrimary }]}>
              {LYRICS_STYLE_LABELS[lyricsStyle]}
            </Text>
          </Pressable>

          <Pressable
            onPress={goBack}
            style={({ pressed }) => [
              styles.closeBtn,
              pressed && { opacity: 0.75 },
              Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
            ]}
            accessibilityLabel="Close lyrics"
          >
            <Ionicons name={isDesktop ? 'close' : 'chevron-down'} size={20} color={COLORS.textPrimary} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, !isDesktop && styles.scrollContentMobile]}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <View style={styles.stateBox}>
            <ViyaLoader size="medium" label="Finding lyrics for this track…" />
          </View>
        )}

        {!loading && lines.length === 0 && (
          <View style={styles.stateBox}>
            <Ionicons name="document-text-outline" size={26} color={themeColors.accent} />
            <Text style={styles.stateTitle}>
              Looks like we don’t have the lyrics for this one yet.
            </Text>
            <Text style={styles.stateSub}>
              Try another track from search or your recommendations.
            </Text>
          </View>
        )}

        {!loading && lines.length > 0 && (
          <View
            style={[
              styles.linesColumn,
              lyricsStyle === 'ship' && styles.linesColumnShip,
              lyricsStyle === 'aesthetic' && styles.linesColumnAesthetic,
              lyricsStyle === 'typography' && styles.linesColumnTypography,
              lyricsStyle === 'messages' && styles.linesColumnMessages,
              lyricsStyle === 'code' && styles.linesColumnCode,
              lyricsStyle === 'constellation' && styles.linesColumnConstellation,
              lyricsStyle === 'slot' && styles.linesColumnSlot,
            ]}
          >
            {lyricsStyle === 'code' && (
              <View style={styles.codeHeader}>
                <View style={styles.codeDots}>
                  <View style={[styles.codeDot, { backgroundColor: '#FF5F56' }]} />
                  <View style={[styles.codeDot, { backgroundColor: '#FFBD2E' }]} />
                  <View style={[styles.codeDot, { backgroundColor: '#27C93F' }]} />
                </View>
                <Text style={styles.codeFileName} numberOfLines={1}>
                  {`${currentTrack.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.lyrics.ts`}
                </Text>
              </View>
            )}

            {lines.map((line, index) => {
              const lineSynced = isSynced && line.timeSec >= 0;
              const isActive = activeIndex >= 0 && index === activeIndex;
              const isPast = activeIndex >= 0 && index < activeIndex;
              const isHovered = hoveredIdx === index;
              const distance = activeIndex >= 0 ? Math.abs(index - activeIndex) : 0;

              const onLayoutLine = (e: { nativeEvent: { layout: { y: number } } }) => {
                lineYRef.current[index] = e.nativeEvent.layout.y;
              };

              if (lyricsStyle === 'ship') {
                const words = line.text.split(/\s+/).filter(Boolean);
                const baseSize = isDesktop ? 36 : 28;
                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.shipLineBtn,
                      {
                        opacity: !lineSynced
                          ? 0.88
                          : isActive
                            ? 1
                            : isHovered
                              ? 0.85
                              : isPast
                                ? 0.28
                                : 0.48,
                      },
                      Platform.OS === 'web' && lineSynced ? ({ cursor: 'pointer' } as object) : null,
                    ]}
                  >
                    <View style={styles.shipWordsRow}>
                      {words.map((word, wi) => {
                        const rawScale = shipWordScale(word);
                        const scale = rawScale >= 1 ? 1.18 : rawScale <= 0.6 ? 0.52 : 0.78;
                        const fontSize = Math.round(baseSize * scale * (isActive ? 1.12 : 0.96));
                        const isSmall = rawScale <= 0.6;
                        return (
                          <Text
                            key={`${index}-w-${wi}`}
                            style={[
                              styles.shipWord,
                              {
                                fontSize,
                                lineHeight: Math.round(fontSize * 1.15),
                                fontWeight: isSmall ? '400' : rawScale >= 1 ? '900' : '600',
                                opacity: isSmall ? 0.65 : 1,
                                color:
                                  isActive && rawScale >= 1
                                    ? themeColors.accent === '#FFFFFF'
                                      ? COLORS.textPrimary
                                      : themeColors.accent
                                    : COLORS.textPrimary,
                              },
                            ]}
                          >
                            {word}
                          </Text>
                        );
                      })}
                    </View>
                  </Pressable>
                );
              }

              if (lyricsStyle === 'constellation') {
                const starSize = isActive ? 14 : distance === 1 ? 9 : 6;
                const offsetRight = index % 2 === 1 ? 22 : 0;
                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.constellationRow,
                      Platform.OS === 'web' && lineSynced ? ({ cursor: 'pointer' } as object) : null,
                    ]}
                  >
                    <View style={styles.constellationRail}>
                      <View
                        style={[
                          styles.constellationLine,
                          { opacity: index === 0 ? 0 : 0.32 },
                        ]}
                      />
                      <View
                        style={[
                          styles.constellationStar,
                          {
                            width: starSize,
                            height: starSize,
                            borderRadius: starSize / 2,
                            backgroundColor: isActive ? themeColors.accent : COLORS.textMuted,
                            shadowColor: themeColors.accent,
                            shadowOpacity: isActive ? 0.9 : 0,
                            shadowRadius: isActive ? 10 : 0,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.constellationLine,
                          { opacity: index === lines.length - 1 ? 0 : 0.32 },
                        ]}
                      />
                    </View>
                    <View
                      style={[
                        styles.constellationCard,
                        { marginLeft: offsetRight },
                        isActive && styles.constellationCardActive,
                        { opacity: isActive ? 1 : isPast ? 0.34 : 0.62 },
                      ]}
                    >
                      <Text style={[styles.constellationText, !isDesktop && styles.constellationTextMobile]}>
                        {line.text}
                      </Text>
                    </View>
                  </Pressable>
                );
              }

              if (lyricsStyle === 'slot') {
                const slotScale = isActive ? 1.1 : distance === 1 ? 0.88 : 0.74;
                const slotOpacity = isActive ? 1 : distance === 1 ? 0.48 : 0.22;
                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.slotRow,
                      isActive && [
                        styles.slotRowActive,
                        { borderColor: themeColors.accent },
                      ],
                      {
                        opacity: slotOpacity,
                        transform: [{ scale: slotScale }],
                      },
                      Platform.OS === 'web' && lineSynced ? ({ cursor: 'pointer' } as object) : null,
                    ]}
                  >
                    <Text style={styles.slotMarker}>{isActive ? '▸' : ' '}</Text>
                    <Text
                      style={[
                        styles.slotText,
                        !isDesktop && styles.slotTextMobile,
                        isActive && styles.slotTextActive,
                      ]}
                    >
                      {line.text}
                    </Text>
                    <Text style={styles.slotMarker}>{isActive ? '◂' : ' '}</Text>
                  </Pressable>
                );
              }

              if (lyricsStyle === 'aesthetic') {
                const fisheyeFontSize =
                  distance === 0
                    ? isDesktop ? 36 : 29
                    : distance === 1
                      ? isDesktop ? 25 : 21
                      : distance === 2
                        ? isDesktop ? 19 : 16
                        : isDesktop ? 15 : 13;
                const fisheyeLineHeight = Math.round(fisheyeFontSize * 1.28);
                const fisheyeOpacity = isActive
                  ? 1
                  : distance === 1
                    ? 0.56
                    : distance === 2
                      ? 0.30
                      : 0.16;
                const fisheyePadY =
                  distance === 0 ? 14 : distance === 1 ? 8 : distance === 2 ? 5 : 3;

                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.aestheticLineBtn,
                      !isActive && isHovered && styles.aestheticLineHover,
                      {
                        opacity: isHovered && !isActive ? 0.85 : fisheyeOpacity,
                        paddingVertical: fisheyePadY,
                      },
                      Platform.OS === 'web' && lineSynced
                        ? ({
                            cursor: 'pointer',
                            transition: 'opacity 240ms ease, padding 240ms ease',
                          } as object)
                        : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.aestheticText,
                        {
                          fontSize: fisheyeFontSize,
                          lineHeight: fisheyeLineHeight,
                          fontWeight: isActive ? '800' : distance === 1 ? '600' : '500',
                          color: COLORS.textPrimary,
                        },
                      ]}
                    >
                      {line.text}
                    </Text>
                  </Pressable>
                );
              }

              if (lyricsStyle === 'typography') {
                const isSerifBeat = index % 2 === 1;
                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.typoLineBtn,
                      isActive && [
                        styles.typoLineActive,
                        { borderLeftColor: themeColors.accent },
                      ],
                      Platform.OS === 'web' && lineSynced
                        ? ({
                            cursor: 'pointer',
                            transition: 'transform 220ms ease, opacity 220ms ease',
                          } as object)
                        : null,
                    ]}
                  >
                    <View style={styles.typoRow}>
                      <Text
                        style={[
                          styles.typoIndex,
                          { color: isActive ? themeColors.accent : COLORS.textMuted },
                        ]}
                      >
                        {String(index + 1).padStart(2, '0')}
                      </Text>
                      <Text
                        style={[
                          styles.typoText,
                          !isDesktop && styles.typoTextMobile,
                          isSerifBeat && {
                            fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' }),
                            fontStyle: 'italic',
                            fontWeight: '400',
                          },
                          !isSerifBeat && {
                            textTransform: 'uppercase',
                            letterSpacing: -0.8,
                          },
                          isActive
                            ? styles.typoTextActive
                            : isHovered
                              ? styles.lineHoverText
                              : isPast
                                ? styles.typoTextPast
                                : styles.typoTextUpcoming,
                        ]}
                      >
                        {line.text}
                      </Text>
                    </View>
                  </Pressable>
                );
              }

              if (lyricsStyle === 'messages') {
                const isSelf = index % 2 === 1;
                return (
                  <React.Fragment key={`${currentTrack.id}-${line.timeSec}-${index}`}>
                    <Pressable
                      onLayout={onLayoutLine}
                      disabled={!lineSynced}
                      onPress={() => lineSynced && seekTo(line.timeSec)}
                      onHoverIn={() => lineSynced && setHoveredIdx(index)}
                      onHoverOut={() => setHoveredIdx(null)}
                      style={[
                        styles.msgBubble,
                        isSelf ? styles.msgBubbleRight : styles.msgBubbleLeft,
                        isActive
                          ? {
                              backgroundColor: themeColors.accent,
                              borderColor: themeColors.accent,
                            }
                          : isPast
                            ? styles.msgBubblePast
                            : styles.msgBubbleUpcoming,
                        isHovered && !isActive && styles.msgBubbleHover,
                        Platform.OS === 'web' && lineSynced
                          ? ({
                              cursor: 'pointer',
                              transition: 'transform 200ms ease, opacity 200ms ease',
                            } as object)
                          : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.msgText,
                          !isDesktop && styles.msgTextMobile,
                          isActive
                            ? styles.msgTextActive
                            : isPast
                              ? styles.msgTextPast
                              : styles.msgTextUpcoming,
                        ]}
                      >
                        {line.text}
                      </Text>
                      {lineSynced && (
                        <Text
                          style={[
                            styles.msgTime,
                            isActive ? styles.msgTimeActive : styles.msgTimeMuted,
                          ]}
                        >
                          {formatTimestamp(line.timeSec)}
                        </Text>
                      )}
                    </Pressable>
                    {isActive && index < lines.length - 1 && (
                      <View
                        style={[
                          styles.msgTypingBubble,
                          isSelf ? styles.msgBubbleLeft : styles.msgBubbleRight,
                        ]}
                      >
                        <Text style={[styles.msgTypingDots, { color: themeColors.accent }]}>
                          • • •
                        </Text>
                      </View>
                    )}
                  </React.Fragment>
                );
              }

              if (lyricsStyle === 'code') {
                return (
                  <Pressable
                    key={`${currentTrack.id}-${line.timeSec}-${index}`}
                    onLayout={onLayoutLine}
                    disabled={!lineSynced}
                    onPress={() => lineSynced && seekTo(line.timeSec)}
                    onHoverIn={() => lineSynced && setHoveredIdx(index)}
                    onHoverOut={() => setHoveredIdx(null)}
                    style={[
                      styles.codeLineBtn,
                      isActive && [
                        styles.codeLineActive,
                        {
                          backgroundColor: themeColors.accentMuted,
                          borderLeftColor: themeColors.accent,
                        },
                      ],
                      isHovered && !isActive && styles.codeLineHover,
                      Platform.OS === 'web' && lineSynced
                        ? ({
                            cursor: 'pointer',
                            transition: 'background-color 180ms ease',
                          } as object)
                        : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.codeLineNum,
                        isActive && { color: themeColors.accent },
                      ]}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </Text>
                    <Text
                      style={[
                        styles.codeText,
                        !isDesktop && styles.codeTextMobile,
                        isPast && styles.codeTextPast,
                      ]}
                    >
                      <Text style={{ color: isActive ? themeColors.accent : isLight ? '#0369A1' : '#7DD3FC' }}>
                        {isActive ? 'play' : 'line'}
                      </Text>
                      <Text style={styles.codePunct}>{'('}</Text>
                      <Text
                        style={[
                          styles.codeString,
                          isActive && styles.codeStringActive,
                          isPast && styles.codeTextPast,
                        ]}
                      >
                        {`"${line.text}"`}
                      </Text>
                      <Text style={styles.codePunct}>{');'}</Text>
                      {isActive && (
                        <Text style={[styles.codeCursor, { color: themeColors.accent }]}> _</Text>
                      )}
                    </Text>
                  </Pressable>
                );
              }

              return (
                <Pressable
                  key={`${currentTrack.id}-${line.timeSec}-${index}`}
                  onLayout={onLayoutLine}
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

const createStyles = (COLORS: ThemePalette, isLight: boolean) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgBase,
    position: 'relative',
    overflow: 'hidden',
  },
  backdropArt: {
    ...StyleSheet.absoluteFill,
    opacity: isLight ? 0.22 : 0.48,
    transform: [{ scale: 1.2 }],
  },
  backdropTint: {
    ...StyleSheet.absoluteFill,
  },
  backdropScrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: isLight ? 'rgba(244, 244, 248, 0.78)' : 'rgba(8, 9, 12, 0.58)',
  },
  header: {
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 36,
    paddingTop: 18,
    paddingBottom: 14,
  },
  headerMobile: {
    paddingHorizontal: SPACING.md,
    paddingTop: 14,
    paddingBottom: 10,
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
    color: COLORS.textPrimary,
  },
  artist: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  styleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  styleChipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  scroll: {
    flex: 1,
    zIndex: 1,
  },
  scrollContent: {
    paddingHorizontal: 40,
    paddingTop: 32,
    paddingBottom: 160,
    alignItems: 'center',
  },
  scrollContentMobile: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 20,
    paddingBottom: 168,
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
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  linesColumn: {
    width: '100%',
    maxWidth: 740,
    gap: 22,
  },
  lineBtn: {
    paddingVertical: 4,
  },
  lineBtnHover: {
    transform: [{ translateX: 4 }],
  },
  lineBtnActive: {
    transform: [{ scale: 1.015 }],
  },
  lineText: {
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  lineTextMobile: {
    fontSize: 25,
    lineHeight: 34,
    letterSpacing: -0.4,
  },
  lineActive: {
    color: COLORS.textPrimary,
  },
  lineHoverText: {
    color: COLORS.textPrimary,
  },
  linePast: {
    color: COLORS.textMuted,
  },
  lineUpcoming: {
    color: COLORS.textSecondary,
  },
  linePlain: {
    color: COLORS.textPrimary,
  },
  // Fisheye lens focus style
  linesColumnAesthetic: {
    alignItems: 'center',
    gap: 4,
  },
  aestheticLineBtn: {
    width: '100%',
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  aestheticLineActive: {
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 24,
  },
  aestheticLineHover: {
    backgroundColor: COLORS.bgHover,
  },
  aestheticText: {
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  aestheticTextMobile: {
    fontSize: 22,
    lineHeight: 30,
  },
  // Typography editorial poster style
  linesColumnTypography: {
    gap: 22,
  },
  typoLineBtn: {
    paddingVertical: 6,
    paddingLeft: 14,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  typoLineActive: {
    paddingLeft: 18,
  },
  typoRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 14,
  },
  typoIndex: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    width: 24,
  },
  typoText: {
    flex: 1,
    fontSize: 38,
    lineHeight: 46,
    fontWeight: '900',
    letterSpacing: -1.3,
  },
  typoTextMobile: {
    fontSize: 27,
    lineHeight: 34,
    letterSpacing: -0.9,
  },
  typoTextActive: {
    color: COLORS.textPrimary,
    fontStyle: 'italic',
  },
  typoTextPast: {
    color: COLORS.textMuted,
  },
  typoTextUpcoming: {
    color: COLORS.textSecondary,
  },
  // Messages chat-bubble style (inspired by theaestheticslyrics Messages)
  linesColumnMessages: {
    gap: 12,
  },
  msgBubble: {
    maxWidth: '82%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: 4,
  },
  msgBubbleLeft: {
    alignSelf: 'flex-start',
    borderBottomLeftRadius: 6,
  },
  msgBubbleRight: {
    alignSelf: 'flex-end',
    borderBottomRightRadius: 6,
  },
  msgBubblePast: {
    backgroundColor: COLORS.bgSubtle,
  },
  msgBubbleUpcoming: {
    backgroundColor: COLORS.bgElevated,
  },
  msgBubbleHover: {
    backgroundColor: COLORS.bgHover,
  },
  msgText: {
    fontSize: 19,
    lineHeight: 26,
    fontWeight: '600',
  },
  msgTextMobile: {
    fontSize: 16,
    lineHeight: 22,
  },
  msgTextActive: {
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  msgTextPast: {
    color: COLORS.textMuted,
  },
  msgTextUpcoming: {
    color: COLORS.textPrimary,
  },
  msgTime: {
    fontSize: 10,
    fontWeight: '600',
    alignSelf: 'flex-end',
  },
  msgTimeActive: {
    color: COLORS.textInverse,
    opacity: 0.72,
  },
  msgTimeMuted: {
    color: COLORS.textMuted,
  },
  msgTypingBubble: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: COLORS.bgSubtle,
  },
  msgTypingDots: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 2,
  },
  // Code Editor style (inspired by theaestheticslyrics Code)
  linesColumnCode: {
    backgroundColor: isLight ? 'rgba(255, 255, 255, 0.86)' : 'rgba(10, 12, 16, 0.78)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingVertical: 14,
    paddingHorizontal: 12,
    gap: 4,
  },
  codeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  codeDots: {
    flexDirection: 'row',
    gap: 6,
  },
  codeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  codeFileName: {
    fontFamily: CODE_FONT,
    fontSize: 12,
    color: COLORS.textSecondary,
    flex: 1,
  },
  codeLineBtn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderLeftWidth: 2,
    borderLeftColor: 'transparent',
  },
  codeLineActive: {},
  codeLineHover: {
    backgroundColor: COLORS.bgHover,
  },
  codeLineNum: {
    fontFamily: CODE_FONT,
    fontSize: 12,
    lineHeight: 22,
    color: COLORS.textMuted,
    width: 24,
    textAlign: 'right',
  },
  codeText: {
    fontFamily: CODE_FONT,
    fontSize: 16,
    lineHeight: 22,
    flex: 1,
  },
  codeTextMobile: {
    fontSize: 13,
    lineHeight: 20,
  },
  codePunct: {
    color: COLORS.textSecondary,
  },
  codeString: {
    color: isLight ? '#047857' : '#A7F3D0',
  },
  codeStringActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  codeTextPast: {
    opacity: 0.42,
  },
  codeCursor: {
    fontWeight: '900',
  },
  // Ship kinetic emphasis style (theaestheticslyrics Ship)
  linesColumnShip: {
    gap: 24,
  },
  shipLineBtn: {
    paddingVertical: 6,
  },
  shipWordsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    columnGap: 10,
    rowGap: 4,
  },
  shipWord: {
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  // Constellation starry timeline style (theaestheticslyrics Constellation)
  linesColumnConstellation: {
    gap: 0,
  },
  constellationRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 16,
  },
  constellationRail: {
    width: 20,
    alignItems: 'center',
  },
  constellationLine: {
    width: 1.5,
    flex: 1,
    backgroundColor: COLORS.borderFocus,
  },
  constellationStar: {
    marginVertical: 4,
  },
  constellationCard: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    marginVertical: 4,
  },
  constellationCardActive: {
    backgroundColor: COLORS.bgSubtle,
    borderWidth: 1,
    borderColor: COLORS.borderFocus,
  },
  constellationText: {
    fontSize: 22,
    lineHeight: 30,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  constellationTextMobile: {
    fontSize: 18,
    lineHeight: 25,
  },
  // Slot Machine reel style (theaestheticslyrics Slot)
  linesColumnSlot: {
    gap: 10,
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 10,
  },
  slotRowActive: {
    backgroundColor: COLORS.bgSubtle,
    borderColor: COLORS.borderFocus,
  },
  slotMarker: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.accent,
    width: 18,
    textAlign: 'center',
  },
  slotText: {
    flex: 1,
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  slotTextMobile: {
    fontSize: 19,
    lineHeight: 26,
  },
  slotTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '800',
  },
});
