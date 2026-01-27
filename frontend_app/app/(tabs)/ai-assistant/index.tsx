import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useColorScheme } from 'react-native';

interface Message {
  id: string;
  type: 'user' | 'ai';
  content: string;
  timestamp: string;
}

export default function AIAssistantScreen() {
  const router = useRouter();
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      type: 'ai',
      content: 'Xin chào! Tôi là trợ lý AI của bạn. Tôi có thể giúp bạn với các câu hỏi hoặc tác vụ. Bạn cần gì?',
      timestamp: 'Vừa xong',
    },
  ]);
  const [messageText, setMessageText] = useState('');

  const handleSendMessage = () => {
    if (messageText.trim()) {
      const userMessage: Message = {
        id: (messages.length + 1).toString(),
        type: 'user',
        content: messageText,
        timestamp: 'Vừa xong',
      };

      const aiResponse: Message = {
        id: (messages.length + 2).toString(),
        type: 'ai',
        content: 'Cảm ơn bạn đã hỏi! Tôi đang xử lý câu hỏi của bạn...',
        timestamp: '1 giây',
      };

      setMessages([...messages, userMessage, aiResponse]);
      setMessageText('');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: isDark ? '#000' : '#fff' }]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderBottomColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={28} color="#0084ff" />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={[styles.headerTitle, { color: isDark ? '#fff' : '#000' }]}>
            Trợ lý AI
          </Text>
          <Text style={[styles.headerStatus, { color: isDark ? '#999' : '#666' }]}>
            Luôn sẵn sàng
          </Text>
        </View>
        <Ionicons name="sparkles" size={24} color="#0084ff" />
      </View>

      {/* Messages */}
      <ScrollView contentContainerStyle={styles.messagesContainer}>
        {messages.map((message) => (
          <View
            key={message.id}
            style={[
              styles.messageRow,
              message.type === 'user' ? styles.userMessageRow : styles.aiMessageRow,
            ]}
          >
            <View
              style={[
                styles.messageBubble,
                {
                  backgroundColor:
                    message.type === 'user'
                      ? '#0084ff'
                      : isDark
                        ? '#333'
                        : '#e5e5e5',
                },
              ]}
            >
              <Text
                style={[
                  styles.messageContent,
                  {
                    color:
                      message.type === 'user' ? '#fff' : isDark ? '#fff' : '#000',
                  },
                ]}
              >
                {message.content}
              </Text>
            </View>
            <Text style={[styles.messageTime, { color: isDark ? '#999' : '#666' }]}>
              {message.timestamp}
            </Text>
          </View>
        ))}
      </ScrollView>

      {/* Input */}
      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: isDark ? '#1a1a1a' : '#f5f5f5',
            borderTopColor: isDark ? '#333' : '#e5e5e5',
          },
        ]}
      >
        <TextInput
          style={[
            styles.input,
            {
              backgroundColor: isDark ? '#333' : '#fff',
              color: isDark ? '#fff' : '#000',
            },
          ]}
          placeholder="Hỏi tôi cái gì đó..."
          placeholderTextColor={isDark ? '#666' : '#999'}
          value={messageText}
          onChangeText={setMessageText}
          multiline
        />
        <TouchableOpacity
          onPress={handleSendMessage}
          disabled={!messageText.trim()}
        >
          <Ionicons
            name="send"
            size={20}
            color={messageText.trim() ? '#0084ff' : isDark ? '#666' : '#ccc'}
          />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerInfo: { flex: 1, marginLeft: 12 },
  headerTitle: { fontSize: 16, fontWeight: '600' },
  headerStatus: { fontSize: 12, marginTop: 2 },
  messagesContainer: { paddingHorizontal: 12, paddingVertical: 12 },
  messageRow: { marginBottom: 12, flexDirection: 'row' },
  userMessageRow: { justifyContent: 'flex-end' },
  aiMessageRow: { justifyContent: 'flex-start' },
  messageBubble: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
  },
  messageContent: { fontSize: 14 },
  messageTime: { fontSize: 11, marginTop: 4 },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    fontSize: 14,
    marginRight: 8,
  },
});
