import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
  useColorScheme,
} from 'react-native';
import { createReport, REPORT_CATEGORIES, ReportCategory } from '@/src/services/reportService';
import { appAlert } from '@/src/utils/appAlertAdapter';

interface ReportPostModalProps {
  visible: boolean;
  onClose: () => void;
  postId: string;
  postOwnerId?: string;
}

export default function ReportPostModal({
  visible,
  onClose,
  postId,
  postOwnerId,
}: ReportPostModalProps) {
  const isDark = useColorScheme() === 'dark';
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!category) {
      appAlert('Thông báo', 'Vui lòng chọn loại vi phạm');
      return;
    }
    if (!reason.trim()) {
      appAlert('Thông báo', 'Vui lòng nhập lý do báo cáo');
      return;
    }

    try {
      setSubmitting(true);
      await createReport({
        targetType: 'POST',
        targetId: postId,
        category,
        reason: reason.trim(),
        targetOwnerId: postOwnerId,
      });
      appAlert('Thành công', 'Báo cáo đã được gửi. Chúng tôi sẽ xem xét trong thời gian sớm nhất.');
      handleClose();
    } catch (err: any) {
      appAlert('Lỗi', err?.response?.data?.message || 'Đã xảy ra lỗi khi gửi báo cáo');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setCategory(null);
    setReason('');
    onClose();
  };

  const bg = isDark ? '#1a1a1a' : '#fff';
  const text = isDark ? '#fff' : '#111';
  const sub = isDark ? '#aaa' : '#666';
  const border = isDark ? '#333' : '#e0e0e0';
  const chipBg = isDark ? '#2a2a2a' : '#f5f5f5';
  const chipBgActive = '#e53935';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={styles.dismiss} activeOpacity={1} onPress={handleClose} />
        <View style={[styles.container, { backgroundColor: bg }]}>
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: border }]}>
            <TouchableOpacity onPress={handleClose}>
              <Text style={{ color: sub, fontSize: 16 }}>Huỷ</Text>
            </TouchableOpacity>
            <Text style={[styles.title, { color: text }]}>Báo cáo bài viết</Text>
            <View style={{ width: 30 }} />
          </View>

          <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
            {/* Category selection */}
            <Text style={[styles.sectionLabel, { color: sub }]}>Chọn loại vi phạm</Text>
            {REPORT_CATEGORIES.map((item) => (
              <TouchableOpacity
                key={item.value}
                style={[
                  styles.chip,
                  { backgroundColor: category === item.value ? chipBgActive : chipBg },
                ]}
                onPress={() => setCategory(item.value)}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: category === item.value ? '700' : '500',
                    color: category === item.value ? '#fff' : text,
                  }}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}

            {/* Reason */}
            <Text style={[styles.sectionLabel, { color: sub, marginTop: 16 }]}>Mô tả chi tiết</Text>
            <TextInput
              style={[
                styles.textInput,
                {
                  color: text,
                  borderColor: border,
                  backgroundColor: chipBg,
                },
              ]}
              placeholder="Mô tả lý do bạn báo cáo bài viết này..."
              placeholderTextColor={sub}
              multiline
              numberOfLines={4}
              maxLength={500}
              value={reason}
              onChangeText={setReason}
              textAlignVertical="top"
            />
            <Text style={{ color: sub, fontSize: 12, textAlign: 'right', marginTop: 4 }}>
              {reason.length}/500
            </Text>
          </ScrollView>

          {/* Submit */}
          <View style={[styles.footer, { borderTopColor: border }]}>
            <TouchableOpacity
              style={[
                styles.submitBtn,
                { opacity: submitting || !category || !reason.trim() ? 0.5 : 1 },
              ]}
              onPress={handleSubmit}
              disabled={submitting || !category || !reason.trim()}
            >
              {submitting ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.submitText}>Gửi báo cáo</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  dismiss: {
    flex: 1,
  },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  body: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 15,
    minHeight: 100,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  submitBtn: {
    backgroundColor: '#e53935',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
  },
});
