import React from 'react';
import { Animated, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

export type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

interface HorizontalReactionPickerProps {
  visible: boolean;
  position: { x: number; y: number }; // Position to show picker
  onSelectReaction: (type: ReactionType) => void;
  userReactionType?: ReactionType | null;
}

const REACTIONS: Array<{ type: ReactionType; emoji: string; label: string; color: string }> = [
  { type: 'LIKE', emoji: '👍', label: 'Thích', color: '#0084ff' },
  { type: 'LOVE', emoji: '❤️', label: 'Yêu thích', color: '#ff4757' },
  { type: 'HAHA', emoji: '😂', label: 'Haha', color: '#ffa500' },
  { type: 'WOW', emoji: '😮', label: 'Wow', color: '#ffc107' },
  { type: 'SAD', emoji: '😢', label: 'Buồn', color: '#ffb84d' },
  { type: 'ANGRY', emoji: '😠', label: 'Phẫn nộ', color: '#e74c3c' },
];

export const HorizontalReactionPicker = React.forwardRef<any, HorizontalReactionPickerProps>(
  ({ visible, position, onSelectReaction, userReactionType }, ref) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';
    const scaleAnim = React.useRef(new Animated.Value(0)).current;
    const opacityAnim = React.useRef(new Animated.Value(0)).current;

    React.useEffect(() => {
      if (visible) {
        Animated.parallel([
          Animated.spring(scaleAnim, {
            toValue: 1,
            useNativeDriver: true,
            tension: 300,
            friction: 10,
          }),
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: 150,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        Animated.parallel([
          Animated.timing(scaleAnim, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }),
        ]).start();
      }
    }, [visible, scaleAnim, opacityAnim]);

    const handleSelectReaction = (type: ReactionType) => {
      onSelectReaction(type);
    };

    if (!visible) return null;

    return (
      <Animated.View
        style={[
          styles.container,
          {
            opacity: opacityAnim,
            transform: [{ scale: scaleAnim }],
            left: position.x || 0,
            top: position.y || 0,
          },
        ]}
      >
        <View style={[styles.pickerBox, { backgroundColor: isDark ? '#292929' : '#fff' }]}>
          {/* Reactions in horizontal row */}
          <View style={styles.reactionsRow}>
            {REACTIONS.map((reaction) => (
              <TouchableOpacity
                key={reaction.type}
                style={[
                  styles.reactionItem,
                  userReactionType === reaction.type && {
                    backgroundColor: isDark ? '#444' : '#f0f0f0',
                  },
                ]}
                onPress={() => handleSelectReaction(reaction.type)}
              >
                <Text style={styles.reactionEmoji}>{reaction.emoji}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Arrow pointer */}
        <View
          style={[
            styles.arrow,
            { borderTopColor: isDark ? '#292929' : '#fff' },
          ]}
        />
      </Animated.View>
    );
  }
);

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    zIndex: 1000,
  },
  pickerBox: {
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 4,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  reactionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  reactionItem: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  reactionEmoji: {
    fontSize: 24,
  },
  arrow: {
    width: 10,
    height: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopWidth: 10,
    alignSelf: 'center',
    marginTop: -6,
  },
});
