import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

interface Props {
  direction: 'up' | 'down' | 'match' | 'close' | 'idle';
}

export function PitchArrow({ direction }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (direction === 'up' || direction === 'down') {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 1, duration: 500, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 0, duration: 500, useNativeDriver: true }),
        ]),
      ).start();
    } else {
      pulse.setValue(0);
    }
  }, [direction]);

  if (direction === 'idle') return <View style={styles.empty} />;

  if (direction === 'match') {
    return (
      <View style={styles.matchContainer}>
        <Text style={styles.matchText}>✓ Точно!</Text>
      </View>
    );
  }

  if (direction === 'close') {
    return (
      <View style={styles.matchContainer}>
        <Text style={styles.closeText}>Почти!</Text>
      </View>
    );
  }

  const isUp = direction === 'up';
  const offset = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0, isUp ? -12 : 12],
  });
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  const color = isUp ? '#3498DB' : '#E74C3C';

  return (
    <View style={styles.container}>
      <Animated.Text
        style={[styles.arrow, { color, transform: [{ translateY: offset }, { scale }] }]}
      >
        {isUp ? '↑' : '↓'}
      </Animated.Text>
      <Text style={[styles.label, { color }]}>{isUp ? 'Выше!' : 'Ниже!'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    minHeight: 60,
    justifyContent: 'center',
  },
  empty: {
    minHeight: 60,
  },
  arrow: {
    fontSize: 36,
    fontWeight: 'bold',
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  matchContainer: {
    minHeight: 60,
    justifyContent: 'center',
    alignItems: 'center',
  },
  matchText: {
    color: '#2ECC71',
    fontSize: 22,
    fontWeight: 'bold',
  },
  closeText: {
    color: '#F1C40F',
    fontSize: 20,
    fontWeight: 'bold',
  },
});
