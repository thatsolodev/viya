import React, { useEffect, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { usePlayer } from '../context/PlayerContext';
import { RADII } from '../theme/tokens';

interface InteractiveSliderProps {
  value: number; // 0..1
  onChange: (nextValue: number) => void;
  height?: number;
  accentOnHover?: boolean;
  trackColor?: string;
  fillColor?: string;
  step?: number;
  accessibilityLabel?: string;
  liquidGlass?: boolean;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export const InteractiveSlider: React.FC<InteractiveSliderProps> = ({
  value,
  onChange,
  height = 4,
  accentOnHover = true,
  trackColor,
  fillColor,
  step = 0.05,
  accessibilityLabel,
  liquidGlass = false,
}) => {
  const { themeColors, resolvedColorMode } = usePlayer();
  const resolvedTrackColor =
    trackColor || (resolvedColorMode === 'light' ? 'rgba(0, 0, 0, 0.14)' : 'rgba(255, 255, 255, 0.22)');
  const resolvedFillColor = fillColor || themeColors.textPrimary;
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const widthRef = useRef(0);
  const hitAreaRef = useRef<React.ComponentRef<typeof View>>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const stepRef = useRef(step);
  const dragStartRatioRef = useRef(0);
  const dragRatioRef = useRef(0);

  const clamped = clamp01(value);
  const displayRatio = dragRatio !== null ? dragRatio : clamped;

  useEffect(() => {
    valueRef.current = clamped;
    onChangeRef.current = onChange;
    stepRef.current = step;
  }, [clamped, onChange, step]);

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
  };

  const computeRatio = (evt: GestureResponderEvent) => {
    if (Platform.OS === 'web') {
      const clientX = (evt.nativeEvent as unknown as { clientX?: number })?.clientX;
      const el = hitAreaRef.current as unknown as HTMLElement | null;
      if (
        typeof clientX === 'number' &&
        el &&
        typeof el.getBoundingClientRect === 'function'
      ) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0) {
          return clamp01((clientX - rect.left) / rect.width);
        }
      }
    }
    const w = widthRef.current;
    if (!w) return clamped;
    const x = evt.nativeEvent.locationX;
    return clamp01(x / w);
  };

  // Smooth mouse drag across window on web
  useEffect(() => {
    if (!dragging || Platform.OS !== 'web' || typeof window === 'undefined') return;

    const updateFromClientX = (clientX: number) => {
      const el = hitAreaRef.current as unknown as HTMLElement | null;
      if (!el || typeof el.getBoundingClientRect !== 'function') return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      onChangeRef.current(clamp01((clientX - rect.left) / rect.width));
    };

    const handlePointerMove = (e: PointerEvent) => {
      updateFromClientX(e.clientX);
    };

    const handlePointerUp = () => {
      setDragging(false);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [dragging]);

  // Mouse wheel & keyboard support on web
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = hitAreaRef.current as unknown as HTMLElement | null;
    if (!el || typeof el.addEventListener !== 'function') return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const s = stepRef.current;
      const delta = e.deltaY < 0 || e.deltaX > 0 ? s : -s;
      onChangeRef.current(clamp01(valueRef.current + delta));
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const s = stepRef.current;
      let next: number | null = null;
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowUp':
          next = clamp01(valueRef.current + s);
          break;
        case 'ArrowLeft':
        case 'ArrowDown':
          next = clamp01(valueRef.current - s);
          break;
        case 'PageUp':
          next = clamp01(valueRef.current + s * 2);
          break;
        case 'PageDown':
          next = clamp01(valueRef.current - s * 2);
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = 1;
          break;
        default:
          break;
      }
      if (next !== null) {
        e.preventDefault();
        e.stopPropagation();
        onChangeRef.current(next);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('keydown', handleKeyDown);
    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // PanResponder.create stores gesture callbacks for touch events and does not invoke them during render.
  // eslint-disable-next-line react-hooks/refs
  const [panResponder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => Platform.OS !== 'web',
      onStartShouldSetPanResponderCapture: () => Platform.OS !== 'web',
      onMoveShouldSetPanResponder: () => Platform.OS !== 'web',
      onMoveShouldSetPanResponderCapture: () => Platform.OS !== 'web',
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        const w = widthRef.current;
        const ratio = w > 0 ? clamp01(evt.nativeEvent.locationX / w) : clamp01(valueRef.current);
        dragStartRatioRef.current = ratio;
        dragRatioRef.current = ratio;
        setDragging(true);
        setDragRatio(ratio);
      },
      onPanResponderMove: (_evt, gestureState) => {
        const w = widthRef.current;
        if (!w) return;
        const next = clamp01(dragStartRatioRef.current + gestureState.dx / w);
        dragRatioRef.current = next;
        setDragRatio(next);
      },
      onPanResponderRelease: () => {
        setDragging(false);
        setDragRatio(null);
        onChangeRef.current(dragRatioRef.current);
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        setDragRatio(null);
        onChangeRef.current(dragRatioRef.current);
      },
    })
  );

  const handlePress = (evt: GestureResponderEvent) => {
    if (Platform.OS === 'web') {
      onChange(computeRatio(evt));
    }
  };

  const active = hovered || dragging;
  const activeFill = active && accentOnHover ? themeColors.accent : resolvedFillColor;
  const isLight = resolvedColorMode === 'light';

  const trackContent = (
    <View
      pointerEvents="none"
      style={[
        styles.track,
        {
          height: liquidGlass && dragging ? height + 2 : height,
          backgroundColor: resolvedTrackColor,
        },
        liquidGlass && [
          styles.glassTube,
          isLight && { borderColor: 'rgba(11, 11, 18, 0.14)' },
        ],
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${displayRatio * 100}%`,
            backgroundColor: activeFill,
          },
          liquidGlass && [
            styles.glassLiquidFill,
            isLight && { shadowColor: '#0B0B12', shadowOpacity: 0.18 },
          ],
        ]}
      />
      {(active || liquidGlass) && (
        <View
          style={[
            styles.thumb,
            { backgroundColor: themeColors.textPrimary },
            liquidGlass && [
              styles.dropletThumb,
              isLight && {
                backgroundColor: '#FFFFFF',
                borderColor: 'rgba(11, 11, 18, 0.24)',
                shadowColor: '#0B0B12',
                shadowOpacity: 0.24,
              },
            ],
            liquidGlass && dragging && styles.dropletThumbStretched,
            {
              left: `${displayRatio * 100}%`,
            },
          ]}
        />
      )}
    </View>
  );

  if (Platform.OS !== 'web') {
    return (
      <View
        ref={hitAreaRef}
        onLayout={onLayout}
        {...panResponder.panHandlers}
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        style={[styles.hitArea, styles.hitAreaNative]}
      >
        {trackContent}
      </View>
    );
  }

  return (
    <Pressable
      ref={hitAreaRef}
      onLayout={onLayout}
      onPress={handlePress}
      onPressIn={(e) => {
        setDragging(true);
        onChange(computeRatio(e));
      }}
      onPressOut={() => {
        setDragging(false);
      }}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      {...({
        tabIndex: 0,
        role: 'slider',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(displayRatio * 100),
      } as object)}
      style={[styles.hitArea, { cursor: 'pointer', outlineStyle: 'none' } as object]}
    >
      {trackContent}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hitArea: {
    width: '100%',
    paddingVertical: 6,
    justifyContent: 'center',
  },
  hitAreaNative: {
    paddingVertical: 12,
  },
  track: {
    width: '100%',
    borderRadius: RADII.pill,
    position: 'relative',
    justifyContent: 'center',
  },
  fill: {
    height: '100%',
    borderRadius: RADII.pill,
  },
  thumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  glassTube: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    overflow: 'visible',
  },
  glassLiquidFill: {
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.45,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  dropletThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.55,
    shadowRadius: 8,
  },
  dropletThumbStretched: {
    width: 24,
    height: 16,
    borderRadius: 8,
    marginLeft: -12,
    transform: [{ scaleX: 1.08 }],
  },
});
