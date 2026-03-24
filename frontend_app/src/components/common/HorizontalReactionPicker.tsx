import React from 'react';
import { Animated, Dimensions, Modal, StyleSheet, Text, TouchableOpacity, useColorScheme, View } from 'react-native';

export type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

interface HorizontalReactionPickerProps {
  visible: boolean;
  position?: { x: number; y: number; anchorBottomY?: number }; // Anchor from reaction button
  onSelectReaction: (type: ReactionType) => void;
  userReactionType?: ReactionType | null;
  renderMode?: 'screen' | 'aboveLikeButton';
  onRequestClose?: () => void;
}

const REACTIONS: Array<{ type: ReactionType; emoji: string; label: string; color: string }> = [
  { type: 'LOVE', emoji: '❤️', label: 'Yêu thích', color: '#ff4757' },
  { type: 'LIKE', emoji: '👍', label: 'Thích', color: '#0084ff' },
  { type: 'HAHA', emoji: '😂', label: 'Haha', color: '#ffa500' },
  { type: 'WOW', emoji: '😮', label: 'Wow', color: '#ffc107' },
  { type: 'SAD', emoji: '😢', label: 'Buồn', color: '#ffb84d' },
  { type: 'ANGRY', emoji: '😠', label: 'Phẫn nộ', color: '#e74c3c' },
];

export const HorizontalReactionPicker = React.forwardRef<any, HorizontalReactionPickerProps>(
  ({ visible, position, onSelectReaction, userReactionType, renderMode = 'screen', onRequestClose }, ref) => {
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

    const PICKER_WIDTH = 300;
    const PICKER_HEIGHT = 64;
    const ARROW_HEIGHT = 10;
    const GAP_TO_ANCHOR = 6;
    const LOCAL_X_OFFSET = 12;
    const screenWidth = Dimensions.get('window').width;
    const screenHeight = Dimensions.get('window').height;
    const safeLeft = Math.min(
      Math.max((position?.x || 0) - PICKER_WIDTH / 2, 8),
      screenWidth - PICKER_WIDTH - 8
    );

    const anchorTop = position?.y || 0;
    const anchorBottom = position?.anchorBottomY || anchorTop;
    const topIfAbove = anchorTop - PICKER_HEIGHT - ARROW_HEIGHT - GAP_TO_ANCHOR;
    const topIfBelow = anchorBottom + ARROW_HEIGHT + GAP_TO_ANCHOR;
    const canShowAbove = topIfAbove >= 8;
    const canShowBelow = topIfBelow + PICKER_HEIGHT <= screenHeight - 8;

    const placeAbove = canShowAbove || !canShowBelow;
    const safeTop = placeAbove
      ? Math.max(topIfAbove, 8)
      : Math.min(topIfBelow, screenHeight - PICKER_HEIGHT - 8);

    if (!visible) return null;

    if (renderMode === 'aboveLikeButton') {
      return (
        <View style={styles.localLayer}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.localBackdrop}
            onPress={onRequestClose}
          />

          <Animated.View
            style={[
              styles.localContainer,
              {
                opacity: opacityAnim,
                transform: [{ translateX: -PICKER_WIDTH / 2 + LOCAL_X_OFFSET }, { scale: scaleAnim }],
              },
            ]}
          >
            <View
              style={[
                styles.pickerBox,
                { backgroundColor: isDark ? '#292929' : '#fff', width: PICKER_WIDTH },
              ]}
            >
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

            <View
              style={[
                styles.arrowDown,
                { borderTopColor: isDark ? '#292929' : '#fff' },
              ]}
            />
          </Animated.View>
        </View>
      );
    }

    return (
      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={onRequestClose}
      >
        <View style={styles.screenLayer}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.screenBackdrop}
            onPress={onRequestClose}
          />

          <Animated.View
            style={[
              styles.container,
              {
                opacity: opacityAnim,
                transform: [{ scale: scaleAnim }],
                left: safeLeft,
                top: safeTop,
              },
            ]}
          >
            {!placeAbove && (
              <View
                style={[
                  styles.arrowUp,
                  { borderBottomColor: isDark ? '#292929' : '#fff' },
                ]}
              />
            )}

            <View
              style={[
                styles.pickerBox,
                { backgroundColor: isDark ? '#292929' : '#fff', width: PICKER_WIDTH },
              ]}
            >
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

            {placeAbove && (
              <View
                style={[
                  styles.arrowDown,
                  { borderTopColor: isDark ? '#292929' : '#fff' },
                ]}
              />
            )}
          </Animated.View>
        </View>
      </Modal>
    );
  }
);

const styles = StyleSheet.create({
  screenLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    zIndex: 3000,
  },
  screenBackdrop: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
  },
  container: {
    position: 'absolute',
    zIndex: 3001,
  },
  localLayer: {
    position: 'absolute',
    left: 0,
    top: 0,
    zIndex: 1000,
  },
  localBackdrop: {
    position: 'absolute',
    left: -1200,
    right: -1200,
    top: -1200,
    bottom: -1200,
    zIndex: 1,
  },
  localContainer: {
    position: 'absolute',
    zIndex: 2,
    left: '50%',
    bottom: 52,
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
  arrowDown: {
    width: 10,
    height: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopWidth: 10,
    alignSelf: 'center',
    marginTop: -6,
  },
  arrowUp: {
    width: 10,
    height: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomWidth: 10,
    alignSelf: 'center',
    marginBottom: -6,
    marginTop: 2,
  },
});
