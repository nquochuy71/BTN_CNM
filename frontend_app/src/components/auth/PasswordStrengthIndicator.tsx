import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ViewStyle,
  TextStyle,
} from 'react-native';

interface Props {
  password: string;
}

interface StrengthLevel {
  level: number;
  label: string;
  color: string;
}

export default function PasswordStrengthIndicator({ password }: Props) {
  const colorAnim = useRef(new Animated.Value(0)).current;

  const getStrengthLevel = (pwd: string): number => {
    if (!pwd) return 0;
    if (pwd.length < 6) return 1;

    const hasLetter = /[a-zA-Z]/.test(pwd);
    const hasDigit = /\d/.test(pwd);
    const hasUpper = /[A-Z]/.test(pwd);
    const hasLower = /[a-z]/.test(pwd);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(pwd);

    if (pwd.length >= 10 && hasUpper && hasLower && hasDigit && hasSpecial) {
      return 4;
    }
    if (pwd.length >= 8 && hasLetter && hasDigit) {
      return 3;
    }
    if (hasLetter && hasDigit) {
      return 2;
    }

    return 2;
  };

  const getStrengthInfo = (level: number): StrengthLevel => {
    const strengthMap: Record<number, StrengthLevel> = {
      0: { level: 0, label: '', color: '' },
      1: { level: 1, label: 'Yếu', color: '#FF4444' },
      2: { level: 2, label: 'Trung bình', color: '#FF8C00' },
      3: { level: 3, label: 'Khá', color: '#FFD700' },
      4: { level: 4, label: 'Mạnh', color: '#00C851' },
    };
    return strengthMap[level];
  };

  const level = getStrengthLevel(password);
  const strengthInfo = getStrengthInfo(level);

  useEffect(() => {
    Animated.timing(colorAnim, {
      toValue: level,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [level, colorAnim]);

  if (level === 0) {
    return null;
  }

  // Interpolate color based on level
  const getBarColor = (barIndex: number): string => {
    if (barIndex < level) {
      return strengthInfo.color;
    }
    return '#E0E0E0';
  };

  return (
    <View style={styles.container}>
      <View style={styles.barsContainer}>
        {[0, 1, 2, 3].map((index) => (
          <View
            key={`bar-${index}`}
            style={[
              styles.bar,
              {
                backgroundColor: getBarColor(index),
              },
            ]}
          />
        ))}
      </View>
      <Text
        style={[
          styles.label,
          {
            color: strengthInfo.color,
          },
        ]}
      >
        {strengthInfo.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 12,
  },
  barsContainer: {
    flex: 1,
    flexDirection: 'row',
    gap: 4,
    alignItems: 'center',
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  label: {
    width: 80,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'right',
  },
} as const);
