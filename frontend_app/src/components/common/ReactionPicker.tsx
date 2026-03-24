import React from 'react';
import { View, TouchableOpacity, Modal, StyleSheet, useColorScheme, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type ReactionType = 'LIKE' | 'LOVE' | 'HAHA' | 'WOW' | 'SAD' | 'ANGRY';

interface ReactionPickerProps {
  visible: boolean;
  onClose: () => void;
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

export const ReactionPicker = React.forwardRef<any, ReactionPickerProps>(
  ({ visible, onClose, onSelectReaction, userReactionType }, ref) => {
    const colorScheme = useColorScheme();
    const isDark = colorScheme === 'dark';

    const handleSelectReaction = (type: ReactionType) => {
      // If user already reacted with this type, toggle off
      if (userReactionType === type) {
        // Send same reaction to toggle off
        onSelectReaction(type);
      } else {
        onSelectReaction(type);
      }
      onClose();
    };

    return (
      <Modal
        visible={visible}
        transparent={true}
        animationType="fade"
        onRequestClose={onClose}
      >
        <TouchableOpacity 
          style={styles.overlay} 
          activeOpacity={1} 
          onPress={onClose}
        >
          <TouchableOpacity 
            activeOpacity={1} 
            onPress={(e) => e.stopPropagation()}
            style={[styles.container, { backgroundColor: isDark ? '#2a2a2a' : '#fff' }]}
          >
            <View style={styles.header}>
              <TouchableOpacity onPress={onClose}>
                <Ionicons name="close" size={24} color={isDark ? '#fff' : '#000'} />
              </TouchableOpacity>
            </View>

            <View style={styles.reactionsGrid}>
              {REACTIONS.map((reaction) => (
                <TouchableOpacity
                  key={reaction.type}
                  style={[
                    styles.reactionButton,
                    userReactionType === reaction.type && styles.reactionButtonActive,
                  ]}
                  onPress={() => handleSelectReaction(reaction.type)}
                >
                  <View style={styles.emojiContainer}>
                    <View
                      style={[
                        styles.emojiBg,
                        { backgroundColor: reaction.color + '20' },
                      ]}
                    >
                      <Text style={styles.emoji}>{reaction.emoji}</Text>
                    </View>
                  </View>
                  <Text
                    style={[
                      styles.reactionLabel,
                      {
                        color: isDark ? '#fff' : '#000',
                        fontWeight: userReactionType === reaction.type ? '600' : '400',
                      },
                    ]}
                  >
                    {reaction.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    );
  }
);

ReactionPicker.displayName = 'ReactionPicker';

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  header: {
    alignItems: 'flex-end',
    paddingVertical: 12,
  },
  reactionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-around',
    gap: 16,
  },
  reactionButton: {
    width: '30%',
    alignItems: 'center',
    paddingVertical: 16,
    borderRadius: 12,
  },
  reactionButtonActive: {
    backgroundColor: 'rgba(0, 132, 255, 0.1)',
  },
  emojiContainer: {
    marginBottom: 8,
  },
  emojiBg: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emoji: {
    fontSize: 24,
  },
  reactionLabel: {
    fontSize: 13,
    textAlign: 'center',
  },
});
