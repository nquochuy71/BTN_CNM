import React from 'react';
import ReportPostModal from './ReportPostModal';
import {
  Alert,
  Modal,
  Text,
  TouchableOpacity,
  View,
  StyleSheet,
  AlertButton,
} from 'react-native';
import { appAlert } from '@/src/utils/appAlertAdapter';

export type PostMenuAction = 'view-detail' | 'edit' | 'delete' | 'copy-link' | 'hide-post' | 'report';

interface PostMoreMenuProps {
  postId: string;
  isOwnPost: boolean;
  onAction?: (action: PostMenuAction) => void;
  onDelete?: (postId: string) => Promise<void>;
  onEdit?: (postId: string) => void;
  onCopyLink?: (postId: string) => void;
  onHidePost?: (postId: string) => void;
  postOwnerId?: string;
  isDeleting?: boolean;
}

export interface PostMoreMenuRef {
  show: () => void;
  hide: () => void;
}

export const PostMoreMenu = React.forwardRef(
  (
    {
      postId,
      isOwnPost,
      onAction,
      onDelete,
      onEdit,
      onCopyLink,
      onHidePost,
      postOwnerId,
      isDeleting = false,
    }: PostMoreMenuProps,
    ref: React.ForwardedRef<PostMoreMenuRef>
  ) => {
    const [visible, setVisible] = React.useState(false);
    const [reportVisible, setReportVisible] = React.useState(false);

    const closeMenu = () => setVisible(false);

    React.useImperativeHandle(ref, () => ({
      show: () => {
        setVisible(true);
      },
      hide: () => {
        closeMenu();
      },
    }));

    const handleDeletePress = async () => {
      closeMenu();
      appAlert(
        'Xoá bài viết',
        'Bạn có chắc muốn xoá bài viết này? Hành động này không thể được hoàn tác.',
        [
          {
            text: 'Huỷ',
            onPress: () => {},
            style: 'cancel',
          },
          {
            text: 'Xoá',
            onPress: async () => {
              try {
                await onDelete?.(postId);
                if (!onDelete) {
                  onAction?.('delete');
                }
              } catch {
                appAlert('Lỗi', 'Không thể xoá bài viết. Vui lòng thử lại.');
              }
            },
            style: 'destructive',
          },
        ] as AlertButton[]
      );
    };

    const handleAction = (action: PostMenuAction) => {
      if (action === 'delete') {
        handleDeletePress();
        return;
      }

      closeMenu();

      if (action === 'edit') {
        onEdit?.(postId);
        onAction?.('edit');
        return;
      }

      if (action === 'copy-link') {
        onCopyLink?.(postId);
        onAction?.('copy-link');
        return;
      }

      if (action === 'hide-post') {
        onHidePost?.(postId);
        onAction?.('hide-post');
        return;
      }

      if (action === 'view-detail') {
        onAction?.('view-detail');
      }

      if (action === 'report') {
        setReportVisible(true);
        onAction?.('report');
      }
    };

    const actionItems: Array<{ key: PostMenuAction; label: string; destructive?: boolean }> = [
      { key: 'view-detail', label: 'Xem chi tiết' },
      { key: 'copy-link', label: 'Sao chép liên kết' },
      ...(isOwnPost
        ? [
            { key: 'edit' as const, label: 'Chỉnh sửa' },
            { key: 'delete' as const, label: 'Xoá', destructive: true },
          ]
        : [
            { key: 'hide-post' as const, label: 'Ẩn bài viết' },
            { key: 'report' as const, label: 'Báo cáo bài viết', destructive: true },
          ]),
    ];

    return (
      <>
        <Modal
          visible={visible}
          transparent
          animationType="fade"
          onRequestClose={closeMenu}
        >
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={closeMenu}>
            <TouchableOpacity
              activeOpacity={1}
              onPress={(event) => event.stopPropagation()}
              style={styles.sheetContainer}
            >
              <Text style={styles.sheetTitle}>Tuỳ chọn bài viết</Text>
              {actionItems.map((item) => (
                <TouchableOpacity
                  key={item.key}
                  style={styles.optionButton}
                  onPress={() => handleAction(item.key)}
                  disabled={isDeleting && item.key === 'delete'}
                >
                  <Text style={[styles.optionText, item.destructive ? styles.optionTextDestructive : null]}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}

              <TouchableOpacity style={[styles.optionButton, styles.cancelButton]} onPress={closeMenu}>
                <Text style={styles.cancelText}>Huỷ</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
        <ReportPostModal
          visible={reportVisible}
          onClose={() => setReportVisible(false)}
          postId={postId}
          postOwnerId={postOwnerId}
        />
      </>
    );
  }
);

PostMoreMenu.displayName = 'PostMoreMenu';

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
    paddingHorizontal: 12,
    paddingBottom: 20,
  },
  sheetContainer: {
    backgroundColor: '#fff',
    borderRadius: 14,
    overflow: 'hidden',
  },
  sheetTitle: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#333',
  },
  optionButton: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#efefef',
  },
  optionText: {
    fontSize: 16,
    color: '#111',
    fontWeight: '500',
  },
  optionTextDestructive: {
    color: '#e53935',
  },
  cancelButton: {
    backgroundColor: '#f7f7f7',
  },
  cancelText: {
    fontSize: 16,
    color: '#444',
    fontWeight: '700',
    textAlign: 'center',
  },
});
