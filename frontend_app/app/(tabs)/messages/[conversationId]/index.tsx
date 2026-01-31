import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Message {
  id: string;
  text: string;
  sender: 'user' | 'other';
  timestamp: string;
}

const MOCK_MESSAGES: Message[] = [
  { id: '1', text: 'Nhớ anh quá ò!', sender: 'other', timestamp: '10:00' },
  { id: '2', text: 'Anh cũng nhé bé lắmmm', sender: 'user', timestamp: '10:02' },
  { id: '3', text: 'Ngiu anh đi đâu rùi', sender: 'other', timestamp: '10:03' },
  { id: '4', text: 'Đi pha sữa cho anh rùi', sender: 'user', timestamp: '20:55' },
  { id: '5', text: 'Đã quá dạaa', sender: 'other', timestamp: '20:56' },
  { id: '6', text: 'Bé cũng mún anh pha sữa', sender: 'other', timestamp: '20:56' },
  { id: '7', text: 'Nào anh pha cho nhe', sender: 'user', timestamp: '20:57' },
];

export default function ChatDetailScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState(MOCK_MESSAGES);

  const handleSendMessage = () => {
    if (messageText.trim()) {
      const newMessage: Message = {
        id: (messages.length + 1).toString(),
        text: messageText,
        sender: 'user',
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages([...messages, newMessage]);
      setMessageText('');
    }
  };

  const renderMessageItem = ({ item }: { item: Message }) => (
    <View
      style={[
        styles.messageContainer,
        item.sender === 'user' ? styles.userMessageContainer : styles.otherMessageContainer,
      ]}
    >
      <View
        style={[
          styles.messageBubble,
          {
            backgroundColor: item.sender === 'user' ? '#0084ff' : isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <Text
          style={[
            styles.messageText,
            { color: item.sender === 'user' ? '#fff' : isDark ? '#fff' : '#000' },
          ]}
        >
          {item.text}
        </Text>
      </View>
      <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
        {item.timestamp}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#fff',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
            Bé yêuuuu ❤️❤️❤️
          </Text>
          <Text style={[styles.headerSubtitle, { color: isDark ? '#999' : '#666' }]}>
            Đang hoạt động
          </Text>
        </View>
        <TouchableOpacity style={styles.headerButton}>
          <Ionicons name="call" size={20} color="#0084ff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerButton}>
          <Ionicons name="videocam" size={20} color="#0084ff" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.push(`/(tabs)/messages/${conversationId}/info`)}>
          <Ionicons name="information-circle" size={20} color="#0084ff" />
        </TouchableOpacity>
      </View>

      {/* Messages List */}
      <FlatList
        data={messages}
        renderItem={renderMessageItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.messagesList}
      />

      {/* Message Input */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
      >
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
              borderTopColor: isDark ? '#333' : '#e5e5e5',
            },
          ]}
        >
          <TouchableOpacity style={styles.actionButton}>
            <Ionicons name="add-circle" size={28} color="#0084ff" />
          </TouchableOpacity>

          <TextInput
            style={[
              styles.messageInput,
              {
                backgroundColor: isDark ? '#333' : '#fff',
                color: isDark ? '#fff' : '#000',
              },
            ]}
            placeholder="Nhập tin nhắn..."
            placeholderTextColor={isDark ? '#666' : '#999'}
            value={messageText}
            onChangeText={setMessageText}
            multiline
          />

          <TouchableOpacity onPress={handleSendMessage} style={styles.sendButton}>
            <Ionicons name="send" size={20} color="#0084ff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  backButton: { padding: 8 },
  headerInfo: { flex: 1, marginLeft: 8 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  headerButton: { padding: 8 },
  messagesList: { paddingHorizontal: 12, paddingVertical: 12 },
  messageContainer: { flexDirection: 'row', marginBottom: 8, alignItems: 'flex-end' },
  userMessageContainer: { justifyContent: 'flex-end' },
  otherMessageContainer: { justifyContent: 'flex-start' },
  messageBubble: { maxWidth: '80%', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  messageText: { fontSize: 14 },
  messageTime: { fontSize: 11, marginLeft: 4 },
  inputContainer: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 8, paddingVertical: 8, borderTopWidth: 1 },
  actionButton: { padding: 8 },
  messageInput: { flex: 1, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, fontSize: 14, marginHorizontal: 4 },
  sendButton: { padding: 8 },
});
