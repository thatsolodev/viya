import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { usePlayer } from '../context/PlayerContext';
import {
  SongRecognitionResult,
  recognizeByLyricsOrPhrase,
  recognizeRecordedAudio,
} from '../services/songRecognitionService';
import { useTheme } from '../context/ThemeContext';
import {
  addNativeVoiceListener,
  startNativeVoiceSearch,
  stopNativeVoiceSearch,
} from '../../modules/viya-potoken';
import { ICON_SIZES, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { Artwork } from './Artwork';

interface RecognizeSongModalProps {
  visible: boolean;
  onClose: () => void;
  onVoiceQuery?: (query: string) => void;
}

type VoiceMode = 'identify' | 'voice';

function cleanVoiceText(raw: string): string {
  return raw
    .replace(/[.,!?;:।]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const RecognizeSongModal: React.FC<RecognizeSongModalProps> = ({
  visible,
  onClose,
  onVoiceQuery,
}) => {
  const { colors: COLORS, isDark } = useTheme();
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const insets = useSafeAreaInsets();
  const { isPlaying, togglePlayPause, playTrack, playNext, addToQueue } = usePlayer();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const [mode, setMode] = useState<VoiceMode>('voice');
  const [listening, setListening] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(6);
  const [lyricQuery, setLyricQuery] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [result, setResult] = useState<SongRecognitionResult | null>(null);

  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const speechRecRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const startVoiceSearchRef = useRef<() => Promise<void>>(async () => {});

  const [pulse1] = useState(() => new Animated.Value(0));
  const [pulse2] = useState(() => new Animated.Value(0));

  const cleanupTimers = () => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort?.();
      } catch {
        // Ignore
      }
      speechRecRef.current = null;
    }
    if (Platform.OS === 'android') {
      void stopNativeVoiceSearch();
    }
  };

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subPartial = addNativeVoiceListener('onVoicePartial', ({ text }) => {
      if (text) setLiveTranscript(cleanVoiceText(text));
    });
    const subResult = addNativeVoiceListener('onVoiceResult', ({ text }) => {
      setListening(false);
      const cleaned = text ? cleanVoiceText(text) : '';
      if (cleaned) {
        setLiveTranscript(cleaned);
        if (onVoiceQuery) {
          onVoiceQuery(cleaned);
          onClose();
        } else {
          setLyricQuery(cleaned);
          void recognizeByLyricsOrPhrase(cleaned).then(setResult);
        }
      }
    });
    const subError = addNativeVoiceListener('onVoiceError', ({ message }) => {
      setListening(false);
      setResult({
        status: 'error',
        tracks: [],
        message: message || 'Could not hear clearly. Try again.',
      });
    });
    return () => {
      subPartial.remove();
      subResult.remove();
      subError.remove();
    };
  }, [onVoiceQuery, onClose]);

  useEffect(() => {
    if (!visible) {
      cleanupTimers();
      Promise.resolve().then(() => {
        setListening(false);
        setAnalyzing(false);
        setLiveTranscript('');
      });
      return cleanupTimers;
    }
    if (mode === 'voice') {
      const autoTimer = setTimeout(() => {
        void startVoiceSearchRef.current();
      }, 160);
      return () => {
        clearTimeout(autoTimer);
        cleanupTimers();
      };
    }
    return cleanupTimers;
  }, [visible, mode]);

  useEffect(() => {
    if (!listening) {
      pulse1.setValue(0);
      pulse2.setValue(0);
      return;
    }
    const loop1 = Animated.loop(
      Animated.timing(pulse1, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      })
    );
    const loop2 = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(pulse2, {
          toValue: 1,
          duration: 1500,
          easing: Easing.out(Easing.ease),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    loop1.start();
    loop2.start();
    return () => {
      loop1.stop();
      loop2.stop();
    };
  }, [listening, pulse1, pulse2]);

  const stopAndRecognize = async () => {
    cleanupTimers();
    setListening(false);
    setAnalyzing(true);
    try {
      await recorder.stop();
      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMix',
        });
      }
      const uri = recorder.uri;
      if (!uri) {
        setResult({
          status: 'error',
          tracks: [],
          message: 'No audio captured. Try again or type a song name or lyrics below.',
        });
      } else {
        const res = await recognizeRecordedAudio(uri);
        setResult(res);
      }
    } catch {
      setResult({
        status: 'error',
        tracks: [],
        message: 'Could not record audio. Type a song name or lyrics below to search.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const startVoiceSearch = async () => {
    if (listening || analyzing) return;
    setResult(null);
    setLiveTranscript('');

    // On Web/Electron, use Web Speech API inside our custom page if supported
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

      if (SpeechRec) {
        try {
          if (isPlaying) togglePlayPause();
          const rec = new SpeechRec();
          rec.lang = 'en-US';
          rec.interimResults = true;
          rec.maxAlternatives = 1;
          speechRecRef.current = rec;
          setListening(true);

          rec.onresult = (event: any) => {
            const rawTranscript = Array.from(event.results as ArrayLike<any>)
              .map((r: any) => r[0]?.transcript || '')
              .join(' ');
            const transcript = cleanVoiceText(rawTranscript);
            setLiveTranscript(transcript);
            const last = event.results[event.results.length - 1];
            if (last?.isFinal && transcript) {
              setListening(false);
              if (onVoiceQuery) {
                onVoiceQuery(transcript);
                onClose();
              } else {
                setLyricQuery(transcript);
                void recognizeByLyricsOrPhrase(transcript).then(setResult);
              }
            }
          };
          rec.onerror = () => {
            setListening(false);
            setResult({
              status: 'error',
              tracks: [],
              message: 'Could not hear clearly. Try again or type below.',
            });
          };
          rec.onend = () => {
            setListening(false);
          };
          rec.start();
          return;
        } catch {
          // Fall through to audio capture
        }
      }
    }

    // Native Android headless SpeechRecognizer (custom UI, zero native Google popup)
    if (Platform.OS === 'android' && mode === 'voice') {
      try {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setResult({
            status: 'error',
            tracks: [],
            message: 'Microphone permission denied. Enable mic access or type below.',
          });
          return;
        }
        if (isPlaying) togglePlayPause();
        setListening(true);
        const started = await startNativeVoiceSearch();
        if (!started) {
          setListening(false);
        }
        return;
      } catch {
        setListening(false);
      }
    }

    // Native / fallback custom audio capture for Identify Song mode
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setResult({
          status: 'error',
          tracks: [],
          message: 'Microphone permission denied. Enable mic access or type below.',
        });
        return;
      }

      if (isPlaying) {
        togglePlayPause();
      }

      if (Platform.OS !== 'web') {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMix',
        });
      }

      await recorder.prepareToRecordAsync();
      recorder.record();
      setListening(true);
      setSecondsLeft(6);

      tickRef.current = setInterval(() => {
        setSecondsLeft((prev) => Math.max(1, prev - 1));
      }, 1000);

      stopTimerRef.current = setTimeout(() => {
        void stopAndRecognize();
      }, 6000);
    } catch {
      setListening(false);
      setResult({
        status: 'error',
        tracks: [],
        message: 'Could not start microphone. Type a song name or lyrics below.',
      });
    }
  };

  useEffect(() => {
    startVoiceSearchRef.current = startVoiceSearch;
  });

  const runPhraseSearch = async () => {
    const clean = lyricQuery.trim();
    if (!clean) return;
    if (mode === 'voice' && onVoiceQuery) {
      onVoiceQuery(clean);
      onClose();
      return;
    }
    setAnalyzing(true);
    const res = await recognizeByLyricsOrPhrase(clean);
    setResult(res);
    setAnalyzing(false);
  };

  const ring1Scale = pulse1.interpolate({ inputRange: [0, 1], outputRange: [1, 1.85] });
  const ring1Opacity = pulse1.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
  const ring2Scale = pulse2.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] });
  const ring2Opacity = pulse2.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] });

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.page,
          {
            paddingTop: Math.max(insets.top + 8, SPACING.lg),
            paddingBottom: Math.max(insets.bottom + 16, SPACING.lg),
          },
        ]}
      >
        {/* Top bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Close voice search"
          >
            <Ionicons name="chevron-down" size={24} color={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => setMode('voice')}
              style={[styles.modePill, mode === 'voice' && styles.modePillActive]}
            >
              <Text style={[styles.modeText, mode === 'voice' && styles.modeTextActive]}>
                Voice Search
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('identify')}
              style={[styles.modePill, mode === 'identify' && styles.modePillActive]}
            >
              <Text style={[styles.modeText, mode === 'identify' && styles.modeTextActive]}>
                Identify Song
              </Text>
            </Pressable>
          </View>

          <View style={{ width: 44 }} />
        </View>

        {/* Center animated mic stage */}
        <View style={styles.stage}>
          <Text style={styles.heroTitle}>
            {listening
              ? mode === 'voice'
                ? 'Listening…'
                : `Listening… ${secondsLeft}s`
              : analyzing
                ? 'Matching audio…'
                : mode === 'voice'
                  ? 'Speak a song or artist'
                  : 'Listen to nearby music'}
          </Text>
          <Text style={styles.heroSub}>
            {liveTranscript
              ? `“${liveTranscript}”`
              : listening
                ? 'Tap the mic anytime to finish'
                : mode === 'voice'
                  ? 'Tap the mic or type a phrase below'
                  : 'Hold near a speaker to identify what’s playing'}
          </Text>

          <View style={styles.micStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                {
                  transform: [{ scale: ring2Scale }],
                  opacity: ring2Opacity,
                },
              ]}
            />
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulseRing,
                {
                  transform: [{ scale: ring1Scale }],
                  opacity: ring1Opacity,
                },
              ]}
            />
            <Pressable
              onPress={() =>
                listening
                  ? mode === 'voice' && Platform.OS === 'android'
                    ? void stopNativeVoiceSearch().then(() => setListening(false))
                    : mode === 'voice' && speechRecRef.current
                      ? speechRecRef.current.stop?.()
                      : void stopAndRecognize()
                  : void startVoiceSearch()
              }
              style={({ pressed }) => [
                styles.micButton,
                listening && styles.micButtonActive,
                pressed && { transform: [{ scale: 0.95 }] },
              ]}
              accessibilityLabel={listening ? 'Stop listening' : 'Start listening'}
            >
              {analyzing ? (
                <ActivityIndicator size="large" color={COLORS.onPrimary} />
              ) : (
                <Ionicons
                  name={listening ? 'radio' : 'mic'}
                  size={40}
                  color={COLORS.onPrimary}
                />
              )}
            </Pressable>
          </View>
        </View>

        {/* Bottom phrase / lyric input + results */}
        <View style={styles.bottomArea}>
          <View style={styles.lyricRow}>
            <Ionicons name="musical-notes-outline" size={18} color={COLORS.textSecondary} />
            <TextInput
              value={lyricQuery}
              onChangeText={setLyricQuery}
              onSubmitEditing={() => void runPhraseSearch()}
              placeholder={
                mode === 'voice'
                  ? 'Or type a song, artist, or lyrics…'
                  : 'Or type heard lyrics / song line…'
              }
              placeholderTextColor={COLORS.textSecondary}
              style={[
                styles.lyricInput,
                Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
              ]}
            />
            <Pressable
              onPress={() => void runPhraseSearch()}
              style={styles.searchBtn}
              accessibilityLabel="Search phrase"
            >
              <Ionicons name="arrow-forward" size={18} color={COLORS.onPrimary} />
            </Pressable>
          </View>

          {result && (
            <ScrollView style={styles.resultsWrap} showsVerticalScrollIndicator={false}>
              <Text style={styles.resultMsg}>{result.message}</Text>
              {result.tracks.map((track) => (
                <Pressable
                  key={`rec-${track.id}`}
                  onPress={() => {
                    playTrack(track, result.tracks);
                    onClose();
                  }}
                  style={styles.resultRow}
                >
                  <Artwork
                    uri={track.artworkUrl}
                    size={48}
                    rounded="sm"
                    fallbackColor={track.accentColor}
                  />
                  <View style={styles.resultMeta}>
                    <Text numberOfLines={1} style={styles.resultTitle}>
                      {track.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.resultArtist}>
                      {track.artistName}
                    </Text>
                  </View>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      playNext(track);
                    }}
                    style={styles.actionBtn}
                    accessibilityLabel="Play next"
                  >
                    <Ionicons name="play-skip-forward" size={17} color={COLORS.textPrimary} />
                  </Pressable>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      addToQueue(track);
                    }}
                    style={styles.actionBtn}
                    accessibilityLabel="Add to queue"
                  >
                    <Ionicons name="add" size={19} color={COLORS.textPrimary} />
                  </Pressable>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette, _isDark: boolean) =>
  StyleSheet.create({
    page: {
      flex: 1,
      backgroundColor: COLORS.bgBase,
      paddingHorizontal: SPACING.md,
      justifyContent: 'space-between',
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    closeBtn: {
      width: 44,
      height: 44,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgElevated,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    modeSwitch: {
      flexDirection: 'row',
      backgroundColor: COLORS.bgElevated,
      borderRadius: RADII.pill,
      padding: 3,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    modePill: {
      minHeight: 38,
      paddingHorizontal: 14,
      borderRadius: RADII.pill,
      justifyContent: 'center',
    },
    modePillActive: {
      backgroundColor: COLORS.primary,
    },
    modeText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    modeTextActive: {
      color: COLORS.onPrimary,
      fontWeight: '700',
    },
    stage: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: SPACING.md,
      gap: SPACING.sm,
    },
    heroTitle: {
      fontSize: 24,
      fontWeight: '700',
      color: COLORS.textPrimary,
      textAlign: 'center',
    },
    heroSub: {
      fontSize: 14,
      color: COLORS.textSecondary,
      textAlign: 'center',
      minHeight: 22,
    },
    micStage: {
      width: 210,
      height: 210,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: SPACING.md,
    },
    pulseRing: {
      position: 'absolute',
      width: 112,
      height: 112,
      borderRadius: 56,
      backgroundColor: COLORS.primary,
    },
    micButton: {
      width: 108,
      height: 108,
      borderRadius: 54,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    micButtonActive: {
      backgroundColor: COLORS.accentHover,
    },
    bottomArea: {
      gap: SPACING.sm,
    },
    lyricRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.bgElevated,
      borderRadius: RADII.pill,
      paddingLeft: SPACING.md,
      paddingRight: 6,
      minHeight: 52,
      gap: SPACING.sm,
      borderWidth: 1,
      borderColor: COLORS.borderSubtle,
    },
    lyricInput: {
      flex: 1,
      color: COLORS.textPrimary,
      fontSize: 14,
      paddingVertical: 10,
    },
    searchBtn: {
      width: 40,
      height: 40,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    resultsWrap: {
      maxHeight: 220,
    },
    resultMsg: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
      marginBottom: SPACING.xs,
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.borderSubtle,
    },
    resultMeta: {
      flex: 1,
      minWidth: 0,
    },
    resultTitle: {
      ...TYPOGRAPHY.body,
      color: COLORS.textPrimary,
      fontWeight: '600',
    },
    resultArtist: {
      ...TYPOGRAPHY.caption,
      color: COLORS.textSecondary,
    },
    actionBtn: {
      width: 40,
      height: 40,
      borderRadius: RADII.pill,
      backgroundColor: COLORS.bgElevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
