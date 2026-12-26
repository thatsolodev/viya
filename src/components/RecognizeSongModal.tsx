import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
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
  recognizeWithNativeShazam,
} from '../services/songRecognitionService';
import { COLORS, ICON_SIZES, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';
import { Artwork } from './Artwork';
import { ViyaLoader } from './ViyaLoader';

interface RecognizeSongModalProps {
  visible: boolean;
  onClose: () => void;
}

export const RecognizeSongModal: React.FC<RecognizeSongModalProps> = ({ visible, onClose }) => {
  const { isPlaying, togglePlayPause, playTrack, playNext, addToQueue, themeColors } = usePlayer();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [listening, setListening] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(6);
  const [lyricQuery, setLyricQuery] = useState('');
  const [result, setResult] = useState<SongRecognitionResult | null>(null);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupTimers = () => {
    if (stopTimerRef.current) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  useEffect(() => {
    if (!visible) {
      cleanupTimers();
      Promise.resolve().then(() => {
        setListening(false);
        setAnalyzing(false);
      });
    }
    return cleanupTimers;
  }, [visible]);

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
          message: 'No audio captured. Try again or type heard lyrics below.',
        });
      } else {
        const res = await recognizeRecordedAudio(uri);
        setResult(res);
      }
    } catch {
      setResult({
        status: 'error',
        tracks: [],
        message: 'Could not record audio. Type heard lyrics below to search.',
      });
    } finally {
      setAnalyzing(false);
    }
  };

  const startListening = async () => {
    if (listening || analyzing) return;
    setResult(null);

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setResult({
          status: 'error',
          tracks: [],
          message: 'Microphone permission denied. Enable mic access or type heard lyrics below.',
        });
        return;
      }

      if (isPlaying) {
        togglePlayPause();
      }

      if (Platform.OS === 'android') {
        setListening(true);
        setSecondsLeft(3);
        tickRef.current = setInterval(() => {
          setSecondsLeft((prev) => Math.max(1, prev - 1));
        }, 1000);
        const res = await recognizeWithNativeShazam();
        cleanupTimers();
        setListening(false);
        setResult(res);
        return;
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
        message: 'Could not start microphone. Type heard lyrics below to identify.',
      });
    }
  };

  const runLyricSearch = async () => {
    if (!lyricQuery.trim()) return;
    setAnalyzing(true);
    const res = await recognizeByLyricsOrPhrase(lyricQuery);
    setResult(res);
    setAnalyzing(false);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>Recognize Song</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close song recognizer">
              <Ionicons name="close" size={ICON_SIZES.md} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.micSection}>
            <Pressable
              onPress={() => (listening ? void stopAndRecognize() : void startListening())}
              style={[styles.micCircle, listening && styles.micCircleActive]}
            >
              {analyzing ? (
                <ViyaLoader size="large" color={COLORS.textInverse} />
              ) : (
                <Ionicons
                  name={listening ? 'radio' : 'mic'}
                  size={34}
                  color={COLORS.textInverse}
                />
              )}
            </Pressable>
            <Text style={styles.micStatus}>
              {listening
                ? `Listening… (${secondsLeft}s) Tap to match now`
                : analyzing
                  ? 'Matching audio…'
                  : 'Tap mic to listen to nearby music'}
            </Text>
          </View>

          <View style={styles.lyricRow}>
            <TextInput
              value={lyricQuery}
              onChangeText={setLyricQuery}
              onSubmitEditing={() => void runLyricSearch()}
              placeholder="Or type heard lyrics / song line…"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.lyricInput}
            />
            <Pressable onPress={() => void runLyricSearch()} style={styles.searchBtn}>
              <Ionicons name="search" size={18} color={COLORS.textInverse} />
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
                  style={styles.trackRow}
                >
                  <Artwork
                    uri={track.artworkUrl}
                    size={44}
                    rounded="xs"
                    fallbackColor={track.accentColor}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text numberOfLines={1} style={styles.trackTitle}>
                      {track.title}
                    </Text>
                    <Text numberOfLines={1} style={styles.trackArtist}>
                      {track.artistName}
                    </Text>
                  </View>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      playNext(track);
                    }}
                    style={styles.miniAction}
                    accessibilityLabel="Play next"
                  >
                    <Ionicons
                      name="return-down-forward-outline"
                      size={18}
                      color={COLORS.textSecondary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={(e) => {
                      e.stopPropagation();
                      addToQueue(track);
                    }}
                    style={styles.miniAction}
                    accessibilityLabel="Add to queue"
                  >
                    <Ionicons name="add-circle-outline" size={18} color={COLORS.textSecondary} />
                  </Pressable>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '82%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    ...TYPOGRAPHY.h2,
    color: COLORS.textPrimary,
  },
  micSection: {
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  micCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micCircleActive: {
    backgroundColor: COLORS.accentHover,
    transform: [{ scale: 1.06 }],
  },
  micStatus: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  lyricRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
    alignItems: 'center',
  },
  lyricInput: {
    flex: 1,
    backgroundColor: COLORS.bgInput,
    color: COLORS.textPrimary,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 10,
    ...TYPOGRAPHY.bodySmall,
  },
  searchBtn: {
    backgroundColor: COLORS.accent,
    borderRadius: RADII.sm,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultsWrap: {
    maxHeight: 240,
  },
  resultMsg: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 6,
  },
  trackTitle: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  trackArtist: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  miniAction: {
    padding: 4,
  },
});
