import React, { useEffect, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

interface InteractiveSliderProps {
  value: number; // 0..1
  onChange: (nextValue: number) => void;
  height?: number;
  accentOnHover?: boolean;
  trackColor?: string;
  fillColor?: string;
  step?: number;
  accessibilityLabel?: string;
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export const InteractiveSlider: React.FC<InteractiveSliderProps> = ({
  value,
  onChange,
  height = 4,
  accentOnHover = true,
  trackColor = 'rgba(255, 255, 255, 0.22)',
  fillColor = COLORS.textPrimary,
  step = 0.05,
  accessibilityLabel,
}) => {
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const widthRef = useRef(0);
  const hitAreaRef = useRef<React.ComponentRef<typeof View>>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const stepRef = useRef(step);

  const clamped = clamp01(value);
  valueRef.current = clamped;
  onChangeRef.current = onChange;
  stepRef.current = step;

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

  const handlePress = (evt: GestureResponderEvent) => {
    onChange(computeRatio(evt));
  };

  const active = hovered || dragging;
  const activeFill = active && accentOnHover ? COLORS.accent : fillColor;

  return (
    <Pressable
      ref={hitAreaRef}
      onLayout={onLayout}
      onPress={handlePress}
      onPressIn={(e) => {
        setDragging(true);
        onChange(computeRatio(e));
      }}
      onPressOut={() => setDragging(false)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      {...(Platform.OS === 'web'
        ? ({
            tabIndex: 0,
            role: 'slider',
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': Math.round(clamped * 100),
          } as object)
        : null)}
      style={[
        styles.hitArea,
        Platform.OS === 'web' ? ({ cursor: 'pointer', outlineStyle: 'none' } as object) : null,
      ]}
    >
      <View style={[styles.track, { height, backgroundColor: trackColor }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${clamped * 100}%`,
              backgroundColor: activeFill,
            },
          ]}
        />
        {active && (
          <View
            style={[
              styles.thumb,
              {
                left: `${clamped * 100}%`,
              },
            ]}
          />
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hitArea: {
    width: '100%',
    paddingVertical: 6,
    justifyContent: 'center',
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
    backgroundColor: COLORS.textPrimary,
    marginLeft: -6,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
});
