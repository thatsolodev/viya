import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../context/PlayerContext';
import { COLORS, RADII, SPACING, TYPOGRAPHY, ThemePalette } from '../theme/tokens';

export const JamModal: React.FC = () => {
  const {
    isJamModalOpen,
    setJamModalOpen,
    jamSession,
    startAudioJam,
    joinAudioJam,
    leaveAudioJam,
    notify,
    themeColors,
  } = usePlayer();
  const styles = useMemo(() => createStyles(themeColors), [themeColors]);

  const [codeInput, setCodeInput] = useState('');
  const [copied, setCopied] = useState(false);

  if (!isJamModalOpen) return null;

  const handleCopy = async () => {
    if (!jamSession) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(jamSession.code);
      } catch {
        // ignore clipboard permission errors
      }
    }
    setCopied(true);
    notify('Jam code copied');
    setTimeout(() => setCopied(false), 1800);
  };

  const handleJoin = () => {
    const ok = joinAudioJam(codeInput);
    if (ok) {
      setCodeInput('');
    }
  };

  const normalizedLen = codeInput.replace(/[^a-zA-Z0-9]/g, '').length;

  return (
    <Modal
      visible={isJamModalOpen}
      transparent
      animationType="fade"
      onRequestClose={() => setJamModalOpen(false)}
    >
      <Pressable
        style={styles.backdrop}
        onPress={() => setJamModalOpen(false)}
      >
        <Pressable
          style={styles.card}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.topRow}>
            <Text style={styles.eyebrow}>LISTEN TOGETHER</Text>
            <Pressable
              onPress={() => setJamModalOpen(false)}
              style={styles.closeBtn}
              accessibilityLabel="Close Audio Jam"
            >
              <Ionicons name="close" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <Text style={styles.title}>Audio Jam</Text>

          {!jamSession ? (
            <>
              <Text style={styles.description}>
                Share a code so friends on other devices play the exact same song in sync.
              </Text>

              <Pressable
                onPress={startAudioJam}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && { opacity: 0.9 },
                ]}
              >
                <Ionicons name="people" size={18} color={COLORS.textInverse} />
                <Text style={styles.primaryBtnText}>Start a Jam</Text>
              </Pressable>

              <View style={styles.joinSection}>
                <Text style={styles.joinLabel}>Or join with a code</Text>
                <View style={styles.joinRow}>
                  <TextInput
                    value={codeInput}
                    onChangeText={setCodeInput}
                    placeholder="e.g. 482917"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={12}
                    autoCapitalize="characters"
                    onSubmitEditing={handleJoin}
                    style={[
                      styles.input,
                      Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
                    ]}
                  />
                  <Pressable
                    onPress={handleJoin}
                    disabled={normalizedLen < 8}
                    style={[
                      styles.secondaryBtn,
                      normalizedLen < 8 && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>Join</Text>
                  </Pressable>
                </View>
              </View>
            </>
          ) : (
            <>
              <Text style={styles.description}>
                {jamSession.role === 'host'
                  ? 'You’re hosting this Jam. Anyone with the code stays synced to your playback.'
                  : 'You’re listening in sync with the Jam host.'}
              </Text>

              <View style={styles.codeCard}>
                <View>
                  <Text style={styles.codeCaption}>JAM CODE</Text>
                  <Text style={styles.codeValue}>{jamSession.code}</Text>
                </View>
                <Pressable onPress={handleCopy} style={styles.secondaryBtn}>
                  <Ionicons
                    name={copied ? 'checkmark' : 'copy-outline'}
                    size={15}
                    color={COLORS.textPrimary}
                  />
                  <Text style={styles.secondaryBtnText}>
                    {copied ? 'Copied' : 'Copy'}
                  </Text>
                </Pressable>
              </View>

              <View style={styles.statusRow}>
                <View style={styles.liveDot} />
                <Text style={styles.statusText}>
                  {jamSession.peersCount}{' '}
                  {jamSession.peersCount === 1 ? 'device' : 'devices'} connected ·{' '}
                  {jamSession.role === 'host' ? 'Host' : 'Listener'}
                </Text>
              </View>

              <View style={styles.actionsRow}>
                <Pressable
                  onPress={() => setJamModalOpen(false)}
                  style={styles.cancelBtn}
                >
                  <Text style={styles.cancelBtnText}>Done</Text>
                </Pressable>
                <Pressable
                  onPress={leaveAudioJam}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Leave Jam</Text>
                </Pressable>
              </View>
            </>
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
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.md,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#181818',
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: SPACING.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.accent,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    ...TYPOGRAPHY.h1,
    fontSize: 24,
    color: COLORS.textPrimary,
    marginTop: -6,
  },
  description: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.accent,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    paddingHorizontal: SPACING.lg,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textInverse,
    fontWeight: '700',
  },
  joinSection: {
    gap: SPACING.xs,
    marginTop: 4,
  },
  joinLabel: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  joinRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.bgInput,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    height: 42,
    color: COLORS.textPrimary,
    ...TYPOGRAPHY.body,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgHover,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    height: 42,
  },
  secondaryBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.md,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  codeCaption: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textSecondary,
  },
  codeValue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 3,
    color: COLORS.textPrimary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  statusText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    marginTop: 4,
  },
  cancelBtn: {
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    height: 42,
  },
  cancelBtnText: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
});
