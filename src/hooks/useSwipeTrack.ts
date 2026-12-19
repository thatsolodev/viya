import { useEffect, useRef, useState } from 'react';
import { Animated, PanResponder, Platform } from 'react-native';

interface UseSwipeTrackOptions {
  onNext: () => void;
  onPrev: () => void;
  threshold?: number;
}

/**
 * Provides Spotify-style horizontal swipe gesture handlers + damped Animated translateX
 * for skipping to next (swipe left) or previous (swipe right) tracks.
 */
export function useSwipeTrack({ onNext, onPrev, threshold = 55 }: UseSwipeTrackOptions) {
  const [translateX] = useState(() => new Animated.Value(0));
  const onNextRef = useRef(onNext);
  const onPrevRef = useRef(onPrev);

  useEffect(() => {
    onNextRef.current = onNext;
    onPrevRef.current = onPrev;
  }, [onNext, onPrev]);

  // PanResponder.create stores gesture callbacks for touch events and does not invoke them during render.
  // eslint-disable-next-line react-hooks/refs
  const [panResponder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) =>
        Platform.OS !== 'web' &&
        Math.abs(g.dx) > 10 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onMoveShouldSetPanResponderCapture: (_evt, g) =>
        Platform.OS !== 'web' &&
        Math.abs(g.dx) > 10 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_evt, g) => {
        translateX.setValue(Math.max(-90, Math.min(90, g.dx * 0.45)));
      },
      onPanResponderRelease: (_evt, g) => {
        if (g.dx < -threshold || g.vx < -0.55) {
          onNextRef.current();
        } else if (g.dx > threshold || g.vx > 0.55) {
          onPrevRef.current();
        }
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
          tension: 120,
          friction: 14,
        }).start();
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
          tension: 120,
          friction: 14,
        }).start();
      },
    })
  );

  return {
    translateX,
    panHandlers: Platform.OS !== 'web' ? panResponder.panHandlers : {},
  };
}
