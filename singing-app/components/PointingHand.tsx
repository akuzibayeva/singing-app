import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';

interface Props {
  size?: number;
  direction?: 'left' | 'right' | 'down' | 'up';
}

const EMOJI = {
  left: '👈',
  right: '👉',
  down: '👇',
  up: '👆',
};

export function PointingHand({ size = 36, direction = 'down' }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]),
    ).start();
  }, []);

  const offset = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, 12] });
  const transform =
    direction === 'right'
      ? [{ translateX: offset }]
      : direction === 'left'
        ? [{ translateX: Animated.multiply(offset, -1) }]
        : direction === 'up'
          ? [{ translateY: Animated.multiply(offset, -1) }]
          : [{ translateY: offset }];

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });

  return (
    <Animated.Text
      style={[styles.hand, { fontSize: size, transform: [...transform, { scale }] }]}
    >
      {EMOJI[direction]}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  hand: {
    textAlign: 'center',
  },
});
