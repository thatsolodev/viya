import React, { useMemo,  useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { Artist } from '../types/music';
import { fetchArtistsForLanguages, searchSpotify } from '../services/spotifyService';
import { useTheme } from '../context/ThemeContext';
import { ThemePalette, LAYOUT, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { Artwork } from './Artwork';

const LANGUAGES: Array<{ name: string; native: string; color: string }> = [
  { name: 'English', native: 'English', color: '#2E6F5E' },
  { name: 'Hindi', native: 'हिन्दी', color: '#8C4A3B' },
  { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', color: '#5B4B8A' },
  { name: 'Tamil', native: 'தமிழ்', color: '#3B6E8C' },
  { name: 'Telugu', native: 'తెలుగు', color: '#7A5C38' },
  { name: 'Spanish', native: 'Español', color: '#7A3548' },
  { name: 'Korean', native: '한국어', color: '#4A5D8C' },
  { name: 'Japanese', native: '日本語', color: '#3A7D5C' },
  { name: 'Bengali', native: 'বাংলা', color: '#6E4C7A' },
  { name: 'Marathi', native: 'मराठी', color: '#8C6239' },
  { name: 'French', native: 'Français', color: '#3E5C76' },
  { name: 'Arabic', native: 'العربية', color: '#5E6B3C' },
];

export const OnboardingModal: React.FC = () => {
  const { colors: COLORS } = useTheme();
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const { width } = useWindowDimensions();
  const isDesktop = width >= LAYOUT.desktopBreakpoint;
  const {
    onboardingReady,
    onboardingCompleted,
    completeOnboarding,
    skipOnboarding,
    catalogArtists,
  } = usePlayer();

  const [step, setStep] = useState<'languages' | 'artists'>('languages');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [artistCandidates, setArtistCandidates] = useState<Artist[]>([]);
  const [selectedArtists, setSelectedArtists] = useState<Artist[]>([]);
  const [isLoadingArtists, setIsLoadingArtists] = useState(false);
  const [artistQuery, setArtistQuery] = useState('');
  const catalogArtistsRef = useRef(catalogArtists);
  useEffect(() => {
    catalogArtistsRef.current = catalogArtists;
  }, [catalogArtists]);

  useEffect(() => {
    if (!onboardingReady || onboardingCompleted || step !== 'artists') return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) setIsLoadingArtists(true);
    });
    fetchArtistsForLanguages(selectedLanguages)
      .then((fetched) => {
        if (!active) return;
        setArtistCandidates(
          fetched.length > 0 ? fetched : catalogArtistsRef.current.slice(0, 18)
        );
      })
      .catch(() => {
        if (active) setArtistCandidates(catalogArtistsRef.current.slice(0, 18));
      })
      .finally(() => {
        if (active) setIsLoadingArtists(false);
      });
    return () => {
      active = false;
    };
  }, [onboardingReady, onboardingCompleted, step, selectedLanguages]);

  // Optional artist search within Step 2
  useEffect(() => {
    if (onboardingCompleted || step !== 'artists') return;
    const q = artistQuery.trim();
    if (q.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      setIsLoadingArtists(true);
      searchSpotify(q, 12)
        .then((res) => {
          if (active && res.artists.length > 0) {
            setArtistCandidates(res.artists);
          }
        })
        .catch(() => {})
        .finally(() => {
          if (active) setIsLoadingArtists(false);
        });
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [onboardingCompleted, step, artistQuery]);

  if (!onboardingReady || onboardingCompleted) return null;

  const toggleLanguage = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang) ? prev.filter((l) => l !== lang) : [...prev, lang]
    );
  };

  const toggleArtist = (artist: Artist) => {
    setSelectedArtists((prev) =>
      prev.some((a) => a.id === artist.id)
        ? prev.filter((a) => a.id !== artist.id)
        : [...prev, artist]
    );
  };

  const handleFinish = () => {
    completeOnboarding(selectedLanguages, selectedArtists);
  };

  return (
    <Modal
      visible={!onboardingCompleted}
      transparent
      animationType="fade"
      onRequestClose={skipOnboarding}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, !isDesktop && styles.cardMobile]}>
          {/* Top bar */}
          <View style={styles.topRow}>
            <Text style={styles.stepLabel}>
              {step === 'languages' ? 'STEP 1 OF 2' : 'STEP 2 OF 2'}
            </Text>
            <Pressable
              onPress={skipOnboarding}
              style={[
                styles.skipBtn,
                Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
              ]}
            >
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>

          {step === 'languages' ? (
            <>
              <Text style={[styles.title, !isDesktop && styles.titleMobile]}>
                What music do you like?
              </Text>
              <Text style={styles.subtitle}>
                Choose one or more languages to personalize your recommendations.
              </Text>

              <ScrollView
                style={styles.scrollBody}
                contentContainerStyle={styles.langGrid}
                showsVerticalScrollIndicator={false}
              >
                {LANGUAGES.map((lang) => {
                  const active = selectedLanguages.includes(lang.name);
                  return (
                    <Pressable
                      key={lang.name}
                      onPress={() => toggleLanguage(lang.name)}
                      style={[
                        styles.langCard,
                        { backgroundColor: active ? COLORS.accent : lang.color },
                        !isDesktop && styles.langCardMobile,
                        Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                      ]}
                    >
                      <View style={styles.langCardTop}>
                        <Text
                          style={[
                            styles.langName,
                            active && { color: COLORS.textInverse },
                          ]}
                        >
                          {lang.name}
                        </Text>
                        {active && (
                          <Ionicons
                            name="checkmark-circle"
                            size={18}
                            color={COLORS.textInverse}
                          />
                        )}
                      </View>
                      <Text
                        style={[
                          styles.langNative,
                          active && { color: 'rgba(0,0,0,0.72)' },
                        ]}
                      >
                        {lang.native}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.footerRow}>
                <Text style={styles.selectionCount}>
                  {selectedLanguages.length === 0
                    ? 'Select languages or skip'
                    : `${selectedLanguages.length} selected`}
                </Text>
                <Pressable
                  onPress={() => setStep('artists')}
                  style={[
                    styles.primaryBtn,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>Next</Text>
                  <Ionicons name="arrow-forward" size={16} color={COLORS.textInverse} />
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text style={[styles.title, !isDesktop && styles.titleMobile]}>
                Choose artists you like
              </Text>
              <Text style={styles.subtitle}>
                {selectedLanguages.length > 0
                  ? `Showing ${selectedLanguages.join(', ')} artists for your Daily Mixes.`
                  : 'Pick a few artists to build your Daily Mixes.'}
              </Text>

              <View style={styles.searchWrap}>
                <Ionicons name="search" size={16} color={COLORS.textSecondary} />
                <TextInput
                  value={artistQuery}
                  onChangeText={setArtistQuery}
                  placeholder="Search for an artist..."
                  placeholderTextColor={COLORS.textMuted}
                  style={[
                    styles.searchInput,
                    Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
                  ]}
                />
                {artistQuery.length > 0 && (
                  <Pressable onPress={() => setArtistQuery('')}>
                    <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
                  </Pressable>
                )}
              </View>

              {isLoadingArtists ? (
                <View style={styles.loaderBox}>
                  <ActivityIndicator size="large" color={COLORS.accent} />
                  <Text style={styles.loaderText}>Finding artists…</Text>
                </View>
              ) : (
                <ScrollView
                  style={styles.scrollBody}
                  contentContainerStyle={styles.artistGrid}
                  showsVerticalScrollIndicator={false}
                >
                  {artistCandidates.map((artist) => {
                    const selected = selectedArtists.some((a) => a.id === artist.id);
                    return (
                      <Pressable
                        key={artist.id}
                        onPress={() => toggleArtist(artist)}
                        style={[
                          styles.artistCell,
                          !isDesktop && styles.artistCellMobile,
                          Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                        ]}
                      >
                        <View
                          style={[
                            styles.avatarWrap,
                            selected && styles.avatarWrapSelected,
                          ]}
                        >
                          <Artwork
                            uri={artist.imageUrl}
                            size={isDesktop ? 88 : 78}
                            rounded="full"
                            fallbackColor={artist.accentColor}
                          />
                          {selected && (
                            <View style={styles.checkBadge}>
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color={COLORS.textInverse}
                              />
                            </View>
                          )}
                        </View>
                        <Text
                          numberOfLines={2}
                          style={[
                            styles.artistName,
                            selected && { color: COLORS.accent },
                          ]}
                        >
                          {artist.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              )}

              <View style={styles.footerRow}>
                <Pressable
                  onPress={() => setStep('languages')}
                  style={[
                    styles.backBtn,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Ionicons name="arrow-back" size={16} color={COLORS.textPrimary} />
                  <Text style={styles.backBtnText}>Back</Text>
                </Pressable>

                <Pressable
                  onPress={handleFinish}
                  style={[
                    styles.primaryBtn,
                    Platform.OS === 'web' ? ({ cursor: 'pointer' } as object) : null,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {selectedArtists.length > 0
                      ? `Done (${selectedArtists.length})`
                      : 'Done'}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (COLORS: ThemePalette) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '88%',
    backgroundColor: COLORS.bgElevated,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: SPACING.xl,
  },
  cardMobile: {
    maxHeight: '92%',
    padding: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  stepLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.accent,
    fontWeight: '700',
    letterSpacing: 1,
  },
  skipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgHover,
  },
  skipText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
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
    marginTop: 4,
    marginBottom: SPACING.md,
  },
  scrollBody: {
    flexGrow: 0,
    flexShrink: 1,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  langCard: {
    width: '31.5%',
    minWidth: 130,
    flexGrow: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    justifyContent: 'space-between',
    minHeight: 74,
  },
  langCardMobile: {
    width: '47%',
    minWidth: 120,
  },
  langCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  langName: {
    ...TYPOGRAPHY.body,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  langNative: {
    ...TYPOGRAPHY.caption,
    color: 'rgba(255, 255, 255, 0.78)',
    marginTop: 6,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  searchInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    paddingVertical: 2,
  },
  loaderBox: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  loaderText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  artistGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
    justifyContent: 'flex-start',
  },
  artistCell: {
    width: 108,
    alignItems: 'center',
    gap: 6,
  },
  artistCellMobile: {
    width: '29%',
  },
  avatarWrap: {
    position: 'relative',
    borderRadius: 999,
    padding: 3,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  avatarWrapSelected: {
    borderColor: COLORS.accent,
  },
  checkBadge: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.bgElevated,
  },
  artistName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textPrimary,
    fontWeight: '600',
    textAlign: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  selectionCount: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.bgHover,
  },
  backBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
});
