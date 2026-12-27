import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import {
  FOCUS_ZOOM_PALETTE,
  FocusZoomLine,
  KineticThemeId,
  POP_GRID_PALETTE,
  PopGridPage,
  PopGridWordNode,
  TimedWord,
  buildFocusZoomLines,
  buildPopGridPages,
  getFocusZoomFontSize,
} from '../services/kineticLyricsEngine';

interface KineticLyricsViewProps {
  theme: Exclude<KineticThemeId, 'classic'>;
  words: TimedWord[];
  songId: string;
  positionSec: number;
  isPlaying: boolean;
  reduceMotion: boolean;
  onSeekTo?: (sec: number) => void;
}

/**
 * 60fps audio-clocked kinetic typography renderer supporting:
 * - "pop-grid": fisheye off-white grid, condensed collage, whip-pan camera
 * - "focus-zoom": white vignette, 3D-tilted rounded sans, L->R teal fill, editor cutout
 */
export const KineticLyricsView: React.FC<KineticLyricsViewProps> = ({
  theme,
  words,
  songId,
  positionSec,
  isPlaying,
  reduceMotion,
  onSeekTo,
}) => {
  const { isDark } = useTheme();
  const { width: winW, height: winH } = useWindowDimensions();
  const [stageLayout, setStageLayout] = useState<{ w: number; h: number } | null>(null);
  const stageW = stageLayout?.w ?? Math.max(300, winW);
  const stageH = stageLayout?.h ?? Math.max(360, winH - 220);

  // Smooth 60fps clock anchored to audio player's positionSec
  const [rafTick, setRafTick] = useState<{ pos: number; elapsed: number }>({
    pos: positionSec,
    elapsed: 0,
  });
  const anchorPosRef = useRef(positionSec);
  const anchorPerfRef = useRef(0);

  useEffect(() => {
    anchorPosRef.current = positionSec;
    anchorPerfRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }, [positionSec, songId]);

  useEffect(() => {
    if (!isPlaying) return;
    anchorPerfRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let rafId = 0;
    const tick = () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsed = Math.max(0, (now - anchorPerfRef.current) / 1000);
      setRafTick({ pos: anchorPosRef.current, elapsed });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, positionSec]);

  const smoothTime = isPlaying && rafTick.pos === positionSec
    ? rafTick.pos + rafTick.elapsed
    : positionSec;

  return (
    <View
      style={{ flex: 1 }}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setStageLayout((prev) =>
            prev && Math.abs(prev.w - width) < 2 && Math.abs(prev.h - height) < 2
              ? prev
              : { w: width, h: height }
          );
        }
      }}
    >
      {theme === 'pop-grid' ? (
        <PopGridStage
          words={words}
          songId={songId}
          currentTime={smoothTime}
          stageW={stageW}
          stageH={stageH}
          isDark={isDark}
          reduceMotion={reduceMotion}
          onSeekTo={onSeekTo}
        />
      ) : (
        <FocusZoomStage
          words={words}
          songId={songId}
          currentTime={smoothTime}
          stageW={stageW}
          stageH={stageH}
          isDark={isDark}
          reduceMotion={reduceMotion}
          onSeekTo={onSeekTo}
        />
      )}
    </View>
  );
};

// ============================================================================
// THEME 1: POP GRID
// ============================================================================

const PopGridStage: React.FC<{
  words: TimedWord[];
  songId: string;
  currentTime: number;
  stageW: number;
  stageH: number;
  isDark: boolean;
  reduceMotion: boolean;
  onSeekTo?: (sec: number) => void;
}> = ({ words, songId, currentTime, stageW, stageH, isDark, reduceMotion, onSeekTo }) => {
  const palette = isDark ? POP_GRID_PALETTE.dark : POP_GRID_PALETTE.light;
  const pages = useMemo<PopGridPage[]>(
    () => buildPopGridPages(words, songId, stageW, stageH, isDark),
    [words, songId, stageW, stageH, isDark]
  );

  // Determine active page & active word
  const activePageIndex = useMemo(() => {
    if (!pages.length) return 0;
    for (let i = pages.length - 1; i >= 0; i--) {
      if (currentTime >= pages[i].startTime - 0.08) return i;
    }
    return 0;
  }, [pages, currentTime]);

  const currentPage = pages[activePageIndex] || null;

  const activeWord = useMemo<PopGridWordNode | null>(() => {
    if (!currentPage) return null;
    for (let i = currentPage.nodes.length - 1; i >= 0; i--) {
      if (currentTime >= currentPage.nodes[i].start) return currentPage.nodes[i];
    }
    return currentPage.nodes[0] || null;
  }, [currentPage, currentTime]);

  // Camera transform (transform + opacity only for 60fps)
  const [camX] = useState(() => new Animated.Value(0));
  const [camY] = useState(() => new Animated.Value(0));
  const [camScale] = useState(() => new Animated.Value(1));
  const [whipX] = useState(() => new Animated.Value(0));
  const [motionBlurOpacity] = useState(() => new Animated.Value(1));
  const prevPageRef = useRef(activePageIndex);

  useEffect(() => {
    if (reduceMotion) {
      camX.setValue(0);
      camY.setValue(0);
      camScale.setValue(1);
      whipX.setValue(0);
      motionBlurOpacity.setValue(1);
      return;
    }

    if (prevPageRef.current !== activePageIndex) {
      const dir = activePageIndex > prevPageRef.current ? 1 : -1;
      prevPageRef.current = activePageIndex;
      whipX.setValue(dir * stageW * 0.45);
      motionBlurOpacity.setValue(0.82);
      Animated.parallel([
        Animated.timing(whipX, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(motionBlurOpacity, {
          toValue: 1,
          duration: 240,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [activePageIndex, reduceMotion, stageW, whipX, camX, camY, camScale, motionBlurOpacity]);

  useEffect(() => {
    if (!activeWord || reduceMotion || !currentPage) return;
    const total = Math.max(1, currentPage.nodes.length);
    const posInPage = currentPage.nodes.findIndex((n) => n.index === activeWord.index);
    const norm = total > 1 ? posInPage / (total - 1) - 0.5 : 0;
    const targetX = Math.max(-14, Math.min(14, -norm * 20));
    const targetY = Math.max(-10, Math.min(10, (activeWord.staggerY || 0) * -0.8));

    Animated.parallel([
      Animated.spring(camX, {
        toValue: targetX,
        speed: 24,
        bounciness: 3,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(camY, {
        toValue: targetY,
        speed: 24,
        bounciness: 3,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.sequence([
        Animated.timing(camScale, {
          toValue: 1.03,
          duration: 100,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(camScale, {
          toValue: 1.0,
          duration: 170,
          easing: Easing.out(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    ]).start();
  }, [activeWord?.index, reduceMotion, currentPage, camX, camY, camScale, activeWord]);

  return (
    <View style={[styles.stage, { backgroundColor: palette.background }]}>
      <FisheyeGridBackdrop width={stageW} height={stageH} gridColor={palette.gridLine} />

      <Animated.View
        style={[
          styles.popCollageContainer,
          {
            opacity: motionBlurOpacity,
            transform: [
              { translateX: whipX },
              { translateX: camX },
              { translateY: camY },
              { scale: camScale },
            ],
          },
        ]}
      >
        {currentPage?.lines.map((row) => (
          <View key={`pop-line-${currentPage.pageIndex}-${row.lineNumber}`} style={styles.popLineRow}>
            {row.words.map((node) => {
              const revealed = currentTime >= node.start - 0.02;
              const isCurrent = activeWord?.index === node.index;
              return (
                <Pressable
                  key={`pop-w-${node.pageIndex}-${node.index}`}
                  onPress={() => onSeekTo?.(node.start)}
                  style={[
                    styles.popWordBox,
                    {
                      opacity: revealed ? (isCurrent ? 1 : 0.9) : 0,
                      transform: [
                        { translateY: node.staggerY },
                        { rotate: `${node.rotationDeg}deg` },
                        { scale: revealed ? (isCurrent && !reduceMotion ? 1.06 : 1) : 0.72 },
                      ],
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.popWordText,
                      {
                        fontSize: node.fontSize,
                        lineHeight: Math.round(node.fontSize * 1.02),
                        color: node.color,
                        fontFamily:
                          Platform.OS === 'web'
                            ? '"Anton", "Impact", "Arial Narrow", sans-serif'
                            : 'sans-serif-condensed',
                      },
                    ]}
                  >
                    {node.displayText}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ))}
      </Animated.View>
    </View>
  );
};

const FisheyeGridBackdrop: React.FC<{ width: number; height: number; gridColor: string }> = ({
  width,
  height,
  gridColor,
}) => {
  const cols = 7;
  const rows = 11;
  const minDim = Math.min(width, height);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Subtle fisheye lens distortion rings */}
      {[1.15, 0.86, 0.56].map((factor, idx) => {
        const size = minDim * factor;
        return (
          <View
            key={`ring-${idx}`}
            style={{
              position: 'absolute',
              left: (width - size) / 2,
              top: (height - size) / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 1,
              borderColor: gridColor,
            }}
          />
        );
      })}

      {Array.from({ length: cols }).map((_, i) => {
        const ratio = (i + 1) / (cols + 1);
        return (
          <View
            key={`v-${i}`}
            style={{
              position: 'absolute',
              left: ratio * width,
              top: 0,
              bottom: 0,
              width: 1,
              backgroundColor: gridColor,
            }}
          />
        );
      })}
      {Array.from({ length: rows }).map((_, i) => {
        const ratio = (i + 1) / (rows + 1);
        return (
          <View
            key={`h-${i}`}
            style={{
              position: 'absolute',
              top: ratio * height,
              left: 0,
              right: 0,
              height: 1,
              backgroundColor: gridColor,
            }}
          />
        );
      })}
    </View>
  );
};

// ============================================================================
// THEME 2: FOCUS ZOOM
// ============================================================================

const FocusZoomStage: React.FC<{
  words: TimedWord[];
  songId: string;
  currentTime: number;
  stageW: number;
  stageH: number;
  isDark: boolean;
  reduceMotion: boolean;
  onSeekTo?: (sec: number) => void;
}> = ({ words, songId, currentTime, stageW, stageH, isDark, reduceMotion, onSeekTo }) => {
  const fzPalette = isDark ? FOCUS_ZOOM_PALETTE.dark : FOCUS_ZOOM_PALETTE.light;
  const lines = useMemo<FocusZoomLine[]>(
    () => buildFocusZoomLines(words, songId),
    [words, songId]
  );

  const activeLineIdx = useMemo(() => {
    if (!lines.length) return 0;
    for (let i = lines.length - 1; i >= 0; i--) {
      if (currentTime >= lines[i].startTime - 0.05) return i;
    }
    return 0;
  }, [lines, currentTime]);

  const activeLine = lines[activeLineIdx] || null;
  const prevLine = activeLineIdx > 0 ? lines[activeLineIdx - 1] : null;
  const nextLine = activeLineIdx + 1 < lines.length ? lines[activeLineIdx + 1] : null;

  const activeWord = useMemo(() => {
    if (!activeLine) return null;
    for (let i = activeLine.words.length - 1; i >= 0; i--) {
      if (currentTime >= activeLine.words[i].start) return activeLine.words[i];
    }
    return activeLine.words[0] || null;
  }, [activeLine, currentTime]);

  const isEditorCutout = Boolean(activeWord?.isEditorCutout);

  // Smooth camera glide between words
  const [glideX] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!activeLine || !activeWord || reduceMotion) {
      glideX.setValue(0);
      return;
    }
    const wordIdx = activeLine.words.findIndex((w) => w.index === activeWord.index);
    const count = Math.max(1, activeLine.words.length);
    const norm = count > 1 ? wordIdx / (count - 1) - 0.5 : 0;
    Animated.timing(glideX, {
      toValue: -norm * Math.min(72, stageW * 0.16),
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [activeWord?.index, activeLine, reduceMotion, stageW, glideX, activeWord]);

  // Auto-fit font size for active line or editor cutout word
  const cutoutFontSize = activeWord
    ? Math.max(
        28,
        Math.min(62, Math.floor((stageW * 0.72) / Math.max(3, activeWord.word.length * 0.62)))
      )
    : 46;

  return (
    <View style={[styles.stage, { backgroundColor: fzPalette.background }]}>
      {/* Soft radial vignette */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          Platform.OS === 'web'
            ? ({
                backgroundImage: isDark
                  ? `radial-gradient(circle at 50% 50%, rgba(8,8,10,0) 42%, ${fzPalette.vignette} 100%)`
                  : `radial-gradient(circle at 50% 50%, rgba(255,255,255,0) 42%, ${fzPalette.vignette} 100%)`,
              } as object)
            : {
                borderWidth: 26,
                borderColor: fzPalette.vignetteNativeBorder,
              },
        ]}
      />

      {isEditorCutout && activeWord ? (
        <View style={styles.cutoutCenter}>
          <View style={[styles.editorBox, { backgroundColor: fzPalette.editorBg }]}>
            {/* Yellow rotation arc & top handle */}
            <View style={styles.rotationStem} />
            <View style={styles.rotationArc} />

            {/* Blue corner & edge handles */}
            <View style={[styles.blueHandle, { top: -5, left: -5 }]} />
            <View style={[styles.blueHandle, { top: -5, right: -5 }]} />
            <View style={[styles.blueHandle, { bottom: -5, left: -5 }]} />
            <View style={[styles.blueHandle, { bottom: -5, right: -5 }]} />
            <View style={[styles.blueHandle, { top: -5, left: '50%', marginLeft: -4 }]} />
            <View style={[styles.blueHandle, { bottom: -5, left: '50%', marginLeft: -4 }]} />

            {/* Red X-axis & Green Y-axis arrows */}
            <View style={styles.xAxisArrow}>
              <View style={styles.xAxisLine} />
              <View style={styles.xAxisHead} />
            </View>
            <View style={styles.yAxisArrow}>
              <View style={styles.yAxisHead} />
              <View style={styles.yAxisLine} />
            </View>

            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.cutoutText,
                {
                  color: fzPalette.black,
                  fontSize: cutoutFontSize,
                  fontFamily:
                    Platform.OS === 'web'
                      ? '"Inter", "Nunito", system-ui, sans-serif'
                      : 'sans-serif-medium',
                },
              ]}
            >
              {activeWord.word.toUpperCase()}
            </Text>
          </View>
        </View>
      ) : (
        <Animated.View
          style={[
            styles.focusViewport,
            {
              transform: reduceMotion
                ? []
                : [
                    { perspective: 900 },
                    { rotateX: '4deg' },
                    { rotateY: '-3deg' },
                    { scale: 1.12 },
                    { translateX: glideX },
                  ],
            },
          ]}
        >
          {/* Previous blurred line (depth of field) */}
          <View
            style={[
              styles.blurLineWrap,
              Platform.OS === 'web' && !reduceMotion
                ? ({ filter: 'blur(2.5px)' } as object)
                : null,
            ]}
          >
            <Text numberOfLines={2} style={[styles.blurLineText, { color: fzPalette.grey }]}>
              {prevLine ? prevLine.words.map((w) => w.word).join(' ') : ' '}
            </Text>
          </View>

          {/* Active centered line with word-by-word L->R teal fill */}
          <View style={styles.activeLineWrap}>
            {activeLine?.words.map((w) => {
              const isPast = currentTime >= w.end;
              const isCurrent = currentTime >= w.start && currentTime < w.end;
              const fillRatio = isPast
                ? 1
                : isCurrent
                  ? Math.max(0, Math.min(1, (currentTime - w.start) / Math.max(0.08, w.end - w.start)))
                  : 0;
              const lineFontSize = getFocusZoomFontSize(activeLine, stageW, stageH);
              const wordFontSize = Math.min(
                lineFontSize,
                Math.floor((stageW * 0.84) / Math.max(3, w.word.length * 0.62))
              );

              return (
                <Pressable
                  key={`fz-${w.index}`}
                  onPress={() => onSeekTo?.(w.start)}
                  style={styles.focusWordContainer}
                >
                  <Text
                    style={[
                      styles.focusWordBase,
                      {
                        fontSize: wordFontSize,
                        color: fzPalette.grey,
                        fontFamily:
                          Platform.OS === 'web'
                            ? '"Inter", "Nunito", system-ui, sans-serif'
                            : 'sans-serif-medium',
                      },
                    ]}
                  >
                    {w.word}
                  </Text>
                  {fillRatio > 0 && (
                    <View
                      style={[
                        styles.focusWordFillClip,
                        { width: `${Math.round(fillRatio * 100)}%` },
                      ]}
                      pointerEvents="none"
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.focusWordBase,
                          {
                            fontSize: wordFontSize,
                            color: fzPalette.teal,
                            fontFamily:
                              Platform.OS === 'web'
                                ? '"Inter", "Nunito", system-ui, sans-serif'
                                : 'sans-serif-medium',
                          },
                        ]}
                      >
                        {w.word}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>

          {/* Next blurred line (depth of field) */}
          <View
            style={[
              styles.blurLineWrap,
              Platform.OS === 'web' && !reduceMotion
                ? ({ filter: 'blur(2.5px)' } as object)
                : null,
            ]}
          >
            <Text numberOfLines={2} style={[styles.blurLineText, { color: fzPalette.grey }]}>
              {nextLine ? nextLine.words.map((w) => w.word).join(' ') : ' '}
            </Text>
          </View>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  popCollageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 20,
    gap: 10,
  },
  popLineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'baseline',
    columnGap: 10,
    rowGap: 4,
    maxWidth: '100%',
  },
  popWordBox: {
    paddingHorizontal: 3,
    paddingVertical: 1,
    maxWidth: '100%',
  },
  popWordText: {
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  focusViewport: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 28,
  },
  blurLineWrap: {
    opacity: 0.28,
    transform: [{ scale: 0.88 }],
    paddingHorizontal: 16,
  },
  blurLineText: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
  },
  activeLineWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    columnGap: 12,
    rowGap: 6,
    maxWidth: '104%',
  },
  focusWordContainer: {
    position: 'relative',
    overflow: 'hidden',
  },
  focusWordBase: {
    fontWeight: '800',
    letterSpacing: -0.9,
  },
  focusWordFillClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  cutoutCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  editorBox: {
    borderWidth: 2,
    borderColor: FOCUS_ZOOM_PALETTE.handleBlue,
    paddingHorizontal: 24,
    paddingVertical: 14,
    position: 'relative',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  cutoutText: {
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  blueHandle: {
    position: 'absolute',
    width: 9,
    height: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: FOCUS_ZOOM_PALETTE.handleBlue,
  },
  rotationStem: {
    position: 'absolute',
    top: -22,
    left: '50%',
    marginLeft: -1,
    width: 2,
    height: 18,
    backgroundColor: FOCUS_ZOOM_PALETTE.arcYellow,
  },
  rotationArc: {
    position: 'absolute',
    top: -32,
    left: '50%',
    marginLeft: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: FOCUS_ZOOM_PALETTE.arcYellow,
    borderBottomColor: 'transparent',
  },
  xAxisArrow: {
    position: 'absolute',
    right: -36,
    top: '50%',
    marginTop: -1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  xAxisLine: {
    width: 26,
    height: 2.5,
    backgroundColor: FOCUS_ZOOM_PALETTE.axisRed,
  },
  xAxisHead: {
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderLeftWidth: 7,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: FOCUS_ZOOM_PALETTE.axisRed,
  },
  yAxisArrow: {
    position: 'absolute',
    top: -54,
    right: 10,
    alignItems: 'center',
  },
  yAxisLine: {
    width: 2.5,
    height: 24,
    backgroundColor: FOCUS_ZOOM_PALETTE.axisGreen,
  },
  yAxisHead: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: FOCUS_ZOOM_PALETTE.axisGreen,
  },
});
